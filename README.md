<p align="center">
  <img src="docs/assets/banner.png" alt="BlackNode Sentinel — Runtime Protection. Intelligent Detection. Real-Time Security." width="100%">
</p>

<h1 align="center">BlackNode Sentinel</h1>

<p align="center"><strong>Runtime Protection. Intelligent Detection. Real-Time Security.</strong></p>

<p align="center">
  <em>Runtime Application Self-Protection (RASP) for Node.js applications — in-process agent,<br>
  deterministic backend detection, multi-tenant SOC dashboard.</em>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white" alt="Node.js 20">
  <img src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" alt="Express 4">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React 18">
  <img src="https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white" alt="MongoDB 7">
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" alt="Docker ready">
  <img src="https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white" alt="Python 3.11">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/API.md">API reference</a> ·
  <a href="docs/RASP_AGENT.md">Agent integration</a> ·
  <a href="docs/DATABASE.md">Database</a> ·
  <a href="docs/README.md">All documentation</a>
</p>

---

## What is BlackNode Sentinel?

BlackNode Sentinel is a Runtime Application Self-Protection platform. A lightweight
agent runs **inside** your Node.js application as Express middleware, inspecting every
request before your handlers execute their side effects. Suspicious requests are
blocked (or observed, in monitor mode) and every inspection is reported to a central
backend, which re-analyzes traffic with server-side counters, stores evidence in
MongoDB, enriches it with threat intelligence, and streams it to a multi-tenant
security dashboard in real time.

**RASP vs. traditional scanning.** A vulnerability scanner probes your app from the
outside, periodically, and reports *potential* weaknesses. A RASP agent lives inside
the running application: it sees the actual request data (parameters, bodies, headers,
caller IP, rate behavior), can **stop an attack in the same request that carries it**,
and creates a continuous, evidence-rich event stream instead of a point-in-time report.
BlackNode includes both — runtime protection through the agent, plus authenticated,
guard-railed active scanning and network checks for the applications your organization owns.

**Who is it for?** Teams running Node.js/Express services who want runtime detection
without a second WAF appliance, and security-minded developers who need multi-tenant
isolation, auditable agent credentials, and honest detection semantics (observed vs.
blocked vs. confirmed) rather than marketing claims.

## Key features

| Capability | Status |
|---|---|
| Runtime request monitoring (pre-handler inspection, block/monitor modes) | ✅ Implemented (`agent/`) |
| Threat detection: SQLi, XSS, command injection, path traversal, scanner UAs, secret exposure | ✅ Implemented (agent subset + authoritative backend) |
| Server-side rate signals: brute force, DDoS indicators, path enumeration | ✅ Implemented (per app+IP windows) |
| Security event collection, filtering, pagination, statistics | ✅ Implemented |
| Application registry with hashed agent keys (generate / rotate / revoke) | ✅ Implemented |
| Real-time dashboard over authenticated, org-scoped Socket.IO (+ polling fallback) | ✅ Implemented |
| Threat intelligence: NVD CVEs, OTX pulses, IP geolocation (cached, 60 s poller) | ✅ Implemented |
| Vulnerability scanning of org-owned, public targets (SSRF-guarded) | ✅ Implemented |
| Network monitoring: DNS / TLS / HTTP / authorized port subset per owned app | ✅ Implemented (live, not persisted) |
| ML-assisted classification service | 🧪 Experimental — transparent weighted-rule baseline v2; **no trained model is shipped** |
| Security reporting: summary + CSV export | ✅ Implemented · PDF export ⏳ Planned |
| Multi-tenant organizations, members, settings, rotating refresh sessions | ✅ Implemented |
| Redis-backed distributed rate limiting / durable scan job queue | ⏳ Planned (in-process bounded versions ship today) |
| Password-reset email delivery | ⏳ Needs operator SMTP env (tokens generated/hashed regardless) |

## Screenshots

Product walkthroughs run against a live deployment are captured during release QA.
Until the current release gallery is published, the fastest way to see the real UI is
the [quick start](#quick-start) below — every page (landing, login, dashboard,
applications, events, threat intel, network, reports, settings, profile) renders from
live API data; there are no mock datasets in the production build.

![System architecture](docs/assets/architecture-overview.png)

_Diagrams: [architecture](docs/assets/architecture-overview.png) ·
[agent lifecycle](docs/assets/rasp-workflow.png) ·
[detection pipeline](docs/assets/threat-detection.png) ·
[database](docs/assets/database-architecture.png) — editable Mermaid sources in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)._

The legacy `screenshots/` folder predates the security overhaul and shows the old
mock-data UI; it is retained for history and does **not** depict current behavior.

## Architecture overview

```mermaid
flowchart LR
    APP["Protected Express app"] --> AGENT["blacknode-agent<br/>inspect + block/monitor"]
    AGENT -->|"batched telemetry<br/>POST /api/monitor/batch"| BE["Backend API :5004"]
    BE --> VAL["Validation (zod)"]
    VAL --> DET["Threat detection<br/>detectionService + rate tracker"]
    DET -.->|"optional scoring"| ML["ML engine :8000<br/>rule baseline v2"]
    DET --> DB[("MongoDB 7")]
    BE --> DB
    BE -->|"Socket.IO · org room"| FE["React dashboard :3000"]
    BE -.-> TI["Threat-intel poller<br/>NVD / OTX / geo"]
    TI --> DB
    BE --> SC["Scanner / network checks<br/>org-owned targets only"]
    SC --> DB
```

| Component | Path | Role |
|---|---|---|
| Agent | [`agent/`](agent/README.md) | Pre-handler inspection; blocking verdicts; redacted batched telemetry with retry/backoff |
| Backend | [`backend/`](backend/README.md) | AuthN/Z, validation, detection, storage, scanning, intel cache, Socket.IO |
| Frontend | [`frontend/`](frontend/README.md) | React SPA (CRA); memory-only access token + silent refresh; REST + socket dashboard |
| ML service | [`ml-engine/`](ml-engine/README.md) | Optional FastAPI classifier (rule baseline v2, honestly labeled) |
| Database | [docs/DATABASE.md](docs/DATABASE.md) | MongoDB collections, relations, indexes, retention |

Full diagrams (agent lifecycle, ingestion, auth flow, tenant authorization, deployment,
realtime): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, react-router-dom 6, axios, socket.io-client, Tailwind CSS 3 (Create React App build) |
| Backend | Node.js 20, Express 4, Mongoose 9, zod, jsonwebtoken, bcryptjs, helmet, express-rate-limit, Socket.IO 4, winston |
| Database | MongoDB 7 |
| Agent | Plain Node.js (zero runtime dependencies), Express peer dependency |
| ML service | Python 3.11, FastAPI, uvicorn, Pydantic 2 |
| Auth | JWT access (15 min) + rotating opaque refresh tokens (httpOnly cookie, SHA-256 at rest), bcrypt(12) |
| Realtime | Socket.IO with authenticated, organization-scoped rooms |
| Containers / CI | Docker Compose, multi-stage builds, GitHub Actions (lint · tests · frontend build · Docker builds · full-stack smoke) |
| External intel | NVD CVE API, AlienVault OTX, ip-api.com geolocation (all optional, cached, fail-graceful) |

## Quick start

### Prerequisites
Docker + Docker Compose **or** Node.js ≥18.14 (20 recommended), npm, Python 3.11 (ML only), MongoDB 7 (local dev).

### Docker (recommended)
```bash
git clone https://github.com/Eagle-AS0/BlackNode-Sentinel.git
cd BlackNode-Sentinel
cp .env.example .env
# Generate real secrets in .env (Compose and the backend refuse placeholders):
#   MONGO_INITDB_ROOT_PASSWORD: openssl rand -base64 24
#   JWT_SECRET:                 openssl rand -base64 48  (≥32 chars)
docker compose up --build -d
```
Open **http://localhost:3000** and register the first account in the UI — there is
intentionally **no default account**. Backend health: `curl localhost:5004/health`.
Optional ML engine: `docker compose --profile ml up --build -d`
(set `ML_ENGINE_SHARED_SECRET` on both services and `ENABLE_ML_DETECTION=true`).

### Local development
```bash
# MongoDB 7 must be reachable; default dev URI mongodb://localhost:27017/blacknode-sentinel
cd backend  && npm ci && JWT_SECRET=dev-only-secret-at-least-32-characters-long NODE_ENV=development npm run dev   # :5004
cd frontend && npm ci && npm start        # CRA dev server :3000 (REACT_APP_API_URL defaults to /api proxy)
cd ml-engine && pip install -r requirements.txt && uvicorn main:app --port 8000        # optional
```
Environment variables are documented in [.env.example](.env.example) and
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — never commit a real `.env`.

### Tests
```bash
cd backend && npm test        # 22 tests (unit + integration)
cd agent && npm test          # 6 tests
cd ml-engine && python -m unittest discover -s tests   # 7 tests
cd frontend && npm run build  # compile check
```

## Protecting your application with the agent

1. **Register the app** in the dashboard (Applications → Register). Copy the agent key — it is shown **once** (only its SHA-256 hash is stored; rotate it any time).
2. **Install:** `npm install blacknode-agent` (or `npm install ./agent` from a clone).
3. **Integrate** — body parser first, then the agent:

```javascript
const express = require('express');
const BlackNodeAgent = require('blacknode-agent');

const app = express();
app.use(express.json()); // BEFORE the agent, so bodies can be inspected

const agent = new BlackNodeAgent({
  serverUrl: 'https://sentinel.example.com/api', // posts to /api/monitor/batch on this origin
  agentKey: 'bn_…',                               // from the Applications page
  appUrl: 'https://your-app.com',
  mode: 'block',                                  // or 'monitor' to observe only
});
app.use(agent.middleware());
```

4. **Verify:** send a probe such as `GET /?q=' OR '1'='1` — expect `403 Blocked by BlackNode Sentinel` in block mode, and a new event on the Events page within one flush interval. `agent.getStats()` exposes sent/dropped/blocked counters; `GET /api/monitor/health/:appKey` shows `lastSeenAt` server-side.
5. **Troubleshoot:** no body detection → parser ordering; 404 on ingest → wrong/rotated key; events dropped → check `getStats().dropped` and backend quota logs. Full guide: [docs/RASP_AGENT.md](docs/RASP_AGENT.md).

## Project structure

```
BlackNode-Sentinel/
├── agent/                  # npm package: RASP middleware (zero deps)
├── backend/                # Express API (routes · controllers · services · models · middleware)
├── frontend/               # React SPA (pages · context · components)
├── ml-engine/              # FastAPI detection service (rule baseline v2)
├── demo-app/               # Operator-run demo seeder (env-gated; not part of prod)
├── docker/                 # MongoDB init script
├── docker-compose.yml      # frontend · backend · mongodb (+ ml profile)
├── run.sh / deploy.sh      # operator scripts (no default credentials)
├── test_api.py / .sh       # manual API smoke scripts
└── docs/                   # architecture · API · database · security · assets · reports
```

## Security architecture

- **Authentication:** bcrypt(12) password hashing with a plaintext strength policy (≥12 chars, letters+numbers); 15-minute JWT access tokens; rotating opaque refresh tokens stored as SHA-256 hashes in httpOnly cookies with reuse detection; server-side logout/revocation; hashed, expiring password-reset tokens; per-account login lockout + IP throttling (dummy-hash compare prevents user-enumeration timing).
- **Authorization:** every request loads the user from MongoDB — `role`/`isActive` are always current, never trusted from token claims alone.
- **Tenant isolation:** every tenant query filters by the caller's `organization`; writes use field allowlists; cross-tenant IDs return 404. Covered by two-organization integration tests.
- **Agent credentials:** 48-byte random keys, SHA-256 at rest, shown once, rotatable/revocable; constant-shape lookup by hash; per-key ingest quotas; batch ≤100.
- **Event validation:** zod schemas enforce scalar types everywhere (Mongo operator objects are rejected); server-side detection ignores client-supplied counters/severity.
- **SSRF protection:** scanning/network checks require auth + org ownership, resolve to **public** IPs only (loopback/RFC1918/link-local/cloud-metadata blocked), restrict protocols/ports, verify TLS, cap responses/timeouts. Arbitrary-host endpoints were removed.
- **Rate limiting:** global + auth-specific IP limiters, login lockout, per-agent ingest quota, 2 MB body cap (limits are in-process per instance today).
- **Secret management:** production boots only with a strong `JWT_SECRET`, `MONGODB_URI`, and explicit `CORS_ORIGIN`; no committed env files; Compose requires operator-supplied secrets.
- **Transport/browser:** strict CORS (no credentialed wildcard), Helmet headers, authenticated Socket.IO joined only to `org:<id>` rooms, access token in memory only (never `localStorage`).

Details and residual risks: [docs/SECURITY_ASSESSMENT.md](docs/SECURITY_ASSESSMENT.md).

## Roadmap

- ✅ **Completed:** tenant authN/Z hardening, hashed credentials, unified detection, agent rewrite, real-data frontend, threat-intel fixes, SSRF-guarded scanning, reports (CSV), Docker/CI, automated test suites, this documentation set.
- 🚧 **In progress:** live-deployment screenshot gallery; SMTP password-reset delivery (env wiring).
- ⏳ **Planned:** trained ML model behind the existing classify contract (dataset + evaluation first), Redis-backed distributed limiters/counters, durable scan job queue, PDF export, admin UI, persisted network-check history using the legacy `NetworkScan` model.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: feature branches, focused commits,
tests for behavior changes (`backend`/`agent`/`ml-engine`), and never document a
feature as done unless it is implemented and verified.

## License

MIT — see [LICENSE](LICENSE) (Copyright © 2026 Eagle-AS0).

## Contact & acknowledgements

Repository: <https://github.com/Eagle-AS0/BlackNode-Sentinel> · Vulnerability reports:
[SECURITY.md](SECURITY.md) (GitHub Security Advisories; please no public issues for
vulnerabilities). Threat intel: NVD, AlienVault OTX, ip-api.com.

---

<p align="center"><sub>BlackNode Sentinel — Runtime Protection. Intelligent Detection. Real-Time Security.</sub></p>
