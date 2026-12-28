# System Architecture

BlackNode Sentinel is a multi-tenant Runtime Application Self-Protection (RASP)
platform: an in-process agent inspects HTTP requests before application handlers
run, batches telemetry to a central backend for deterministic analysis and storage,
and streams results to an operations dashboard over authenticated, organization-scoped
Socket.IO rooms.

![System architecture overview](assets/architecture-overview.png)

## 1. High-level system architecture

```mermaid
flowchart LR
    subgraph ClientApps["Protected applications"]
        APP["Your Express app"]
        AGENT["blacknode-agent<br/>pre-handler inspection"]
        APP --> AGENT
    end
    subgraph Platform["BlackNode Sentinel platform"]
        NGINX["nginx<br/>SPA + /api + /socket.io proxy :3000"]
        BE["Backend API :5004<br/>validation · detection · authZ"]
        DET["detectionService"]
        POLLER["Threat-intel poller<br/>NVD · OTX · geo, 60s"]
        SCAN["Scanner / network checks<br/>SSRF-guarded"]
        ML["ML engine :8000<br/>rule baseline v2 (optional)"]
        DB[("MongoDB 7")]
        BE --> DET
        BE --> DB
        DET --> DB
        POLLER --> DB
        BE -. "when ENABLE_ML_DETECTION=true" .-> ML
        BE --> SCAN
        SCAN --> DB
    end
    AGENT -->|"POST /api/monitor/batch"| BE
    NGINX --> BE
    BE -->|"Socket.IO org-scoped"| NGINX
```

| Component | Responsibility |
|---|---|
| RASP agent (`agent/`) | Synchronous local pattern checks **before** `next()`; block/monitor verdicts; redacted, batched, retried telemetry |
| Backend (`backend/`) | Tenant auth (DB-loaded user), zod validation, deterministic detection (`detectionService`), quotas, storage, scans, threat-intel cache, Socket.IO |
| ML engine (`ml-engine/`) | Optional weighted-rule classifier behind a shared secret; never blocks traffic by itself |
| Frontend (`frontend/`) | React SPA; access token in memory only; silent refresh via httpOnly cookie; realtime via org-scoped socket with polling fallback |
| MongoDB | Tenants (`Organization`), users/sessions, applications, security events, intel cache (see [DATABASE.md](DATABASE.md)) |

**Decision:** detection runs server-side as the source of truth because client-supplied
severity/counters cannot be trusted; the agent keeps only a small blocking subset.
**Limitation:** rate counters and limiters are in-process (single instance).

## 2. RASP agent request lifecycle

![RASP workflow](assets/rasp-workflow.png)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Agent middleware
    participant H as App handler
    participant B as Backend
    C->>A: HTTP request
    A->>A: snapshot (method, URL, query, headers, parsed body)
    A->>A: local patterns + score
    alt score >= threshold (block mode)
        A-->>C: 403 Blocked (handler never runs)
        A->>B: telemetry batch (finish hook)
    else allowed / monitor mode
        A->>H: next()
        H-->>C: normal response
        A->>B: telemetry batch (redacted, retried)
    end
```

Key properties: no `res.end` interception (the previous design blocked *after* side
effects and could recurse/hang); legitimate responses are never altered; secrets are
redacted before buffering; the queue is bounded and drops are counted/logged.

## 3. Security-event ingestion

```mermaid
flowchart LR
    A["Agent batch<br/>≤100 requests"] --> V["zod validation<br/>agentKey must be string"]
    V --> L["SHA-256 lookup<br/>agentKeyHash"]
    L --> Q["Per-key quota<br/>AGENT_INGEST_MAX_PER_MIN"]
    Q --> D["detectionService<br/>+ server-side rate tracker"]
    D --> S["SecurityEvent.insertMany<br/>evidence truncated 500 chars"]
    S --> T["Application.lastSeenAt"]
    S --> W["Socket.IO org room<br/>security-event"]
```

## 4. Threat detection pipeline

![Threat detection](assets/threat-detection.png)

| Signal | Where | Types produced |
|---|---|---|
| Pattern rules (SQLi/XSS/command injection/path traversal) | agent (blocking subset) + backend (authoritative) | `sql_injection`, `xss`, `command_injection`, `path_traversal` |
| Scanner user-agents, secret-exposure patterns | backend | `suspicious` |
| Server-measured windows per (application, IP) | backend `RequestRateTracker` | `brute_force` (>60/min), `ddos` (>100 req/s), `port_scan` (>50 unique paths/min) |
| Active probe responses (scanner) | scanner phases with evidence strings required | `sql_injection`, `xss`, `suspicious`, … |
| Optional ML/rule scoring | ML engine → backend `mlScore` (enum-validated) | annotates, never blocks alone |

Client-sent `_bruteForceCount`/`_requestRate` fields are ignored. No random/sampling
events are generated; clean traffic produces no stored event.

## 5. Authentication flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as API /auth
    participant DB as MongoDB
    U->>A: POST /login {email,password}
    A->>DB: user + bcrypt compare (dummy hash if missing)
    A-->>U: accessToken (15m, body) + bn_refresh cookie (httpOnly)
    U->>A: Authorization: Bearer accessToken
    A->>DB: load user by token sub — role/isActive checked NOW
    U->>A: POST /refresh (cookie)
    A->>DB: hash lookup; revoke old, issue new (rotation)
    A-->>U: new access token + rotated cookie
    Note over A,DB: rotated-token reuse ⇒ whole session family revoked
```

## 6. Multi-tenant authorization

```mermaid
flowchart TD
    R["Request + access token"] --> V["verify signature"]
    V --> L["load user from DB<br/>inactive ⇒ 401"]
    L --> O{"user.organization"}
    O --> Q["every query filters<br/>organization = user.organization"]
    Q --> C{"resource.organization<br/>matches?"}
    C -- no --> X["404 (no existence leak)"]
    C -- yes --> OK["serve"]
    W["Writes: allowlisted fields only"] --> Q
```

Roles (`admin|user|viewer`) are stored on the user and loaded fresh per request;
`requireRole` middleware enforces them where applied. Cross-tenant IDs return 404,
covered by two-organization integration tests.

## 7. Database relationships

![Database architecture](assets/database-architecture.png)

See [DATABASE.md](DATABASE.md) for the full ER diagram and per-collection reference.
In short: `Organization 1—N User`, `Organization 1—N Application`,
`Application 1—N SecurityEvent`, `User 1—N RefreshSession`;
`ThreatIntel` is a standalone TTL cache; `Alert`/`NetworkScan` are legacy, unwired models.

## 8. Deployment architecture

```mermaid
flowchart TD
    subgraph Host["Docker host"]
        FE["frontend :3000<br/>nginx SPA"]
        BE["backend :5004"]
        ML["ml-engine :8000<br/>(profile: ml)"]
        MG[("mongodb<br/>internal only")]
        FE -->|"proxies /api + /socket.io"| BE
        BE --> MG
        BE -.-> ML
    end
    DEV["Developer apps"] -->|"agent telemetry :5004/api/monitor/batch"| BE
    GH["GitHub Actions CI"] -->|"build + smoke"| Host
```

MongoDB is not published to the host in `docker-compose.yml`. Backend refuses to boot
in production without a strong `JWT_SECRET`, `MONGODB_URI`, and explicit `CORS_ORIGIN`.

## 9. Real-time communication

```mermaid
sequenceDiagram
    participant D as Dashboard
    participant S as Socket.IO server
    participant B as Backend routes
    D->>S: connect {auth:{token}}
    S->>S: verify token + load user
    S-->>D: joined room org:organizationId
    B->>S: emit security-event (created | created-batch | scan-complete)
    S-->>D: room-scoped push (never broadcast across tenants)
    D->>D: refetch via REST (30s polling fallback)
```

Emitted events: `security-event` (event create, ingest batches, scan completion) and
`threat-intel-update` (poller results, broadcast to authenticated clients only via the
same handshake). The dashboard works without sockets via REST polling.

## Architectural decisions & known limitations

- **Hash-at-rest credentials:** agent keys, org API keys, refresh tokens, reset tokens
  are SHA-256 hashes; plaintext is shown once. Pre-upgrade agent keys must be rotated.
- **In-process limits:** login throttling, per-key ingest quota, and rate tracker are
  per-instance Maps — move to Redis before multi-replica scale-out.
- **Scanning is synchronous in-process** with per-request timeouts and public-target
  SSRF validation (re-resolved per scan; DNS-rebinding TOCTOU residual documented in
  [SECURITY_ASSESSMENT.md](SECURITY_ASSESSMENT.md)). A durable job queue is planned.
- **ML is a rule baseline, not a trained model** — `trained_model_loaded: false` is
  reported by the service; see [ML_ENGINE.md](ML_ENGINE.md).
