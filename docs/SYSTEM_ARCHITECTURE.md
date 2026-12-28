# System Architecture — BlackNode Sentinel

## Components

```
Protected app ──(agent middleware, block decision BEFORE handler)──► app handler
      │
      └─batched telemetry (retry/backoff)─► POST /api/monitor/batch
            │  agentKey (SHA-256 hashed at rest, bcrypt-style lookup by hash)
            ▼
Backend (Express, this repo backend/)
  ├─ /api/auth        access JWT (15m, memory-only on client) + rotating refresh token
  │                   (httpOnly cookie, SHA-256 hash at rest in RefreshSession)
  │                   authMiddleware loads the USER FROM DB every request
  ├─ /api/applications  org-scoped CRUD, agent-key generate/rotate/revoke
  ├─ /api/events      org-scoped, allowlisted create, filters, pagination, stats
  ├─ /api/monitor     ingest: detectionService (server-side counters), per-key quota
  ├─ /api/scan        authenticated, org-owned targets only, SSRF-guarded
  ├─ /api/network     app-scoped only (no arbitrary-host scanning)
  ├─ /api/threat-intel authenticated; singleton service; NVD/OTX/geo with cache + caps
  ├─ /api/organizations settings + org API key rotate + members
  └─ /api/reports     summary JSON + CSV export
  Detection: backend/src/services/detectionService.js (single source of truth for
  server-side analysis; agent keeps a smaller local blocking subset with the
  same event-type taxonomy — see docs/RASP_AGENT.md)
  Socket.IO: authenticated handshake, joins room `org:<organizationId>` only;
  security events emitted to that room, never broadcast across tenants.
ML engine (optional, ml-engine/): deterministic rule baseline v2 (weighted regex
patterns). No trained model is shipped; model_loaded=false is reported honestly.
MongoDB 7: tenants = Organization; every tenant query filters organization.
```

## Security invariants

1. Every tenant query is organization-scoped; ownership is verified before read/write/delete.
2. `req.user` always comes from the database (role + isActive current), never trusted JWT claims beyond the user id.
3. Agent keys and refresh tokens are stored only as SHA-256 hashes; plaintext shown once.
4. Active scanning only against org-owned applications whose URLs pass SSRF validation (public IPs only, re-resolved per request; residual DNS-rebinding TOCTOU documented in SECURITY_ASSESSMENT).
5. CORS denies non-allowlisted origins; production refuses to boot with missing/known secrets.

## Data model (existing Mongoose models, additive changes only)

Users, Organizations, Applications (+agentKeyHash, lastSeenAt), SecurityEvents
(+metadata, +payload.responseSnippet), ThreatIntel (cache), RefreshSession (new).
Alert and NetworkScan models remain but are flagged orphaned (not wired to routes);
see IMPLEMENTATION_ROADMAP. Existing plaintext agent keys become invalid on deploy
(hashes are not derivable) — owners rotate keys; documented in CHANGELOG.
