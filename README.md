# BlackNode Sentinel

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Runtime Application Self-Protection (RASP) platform: a Node.js agent that inspects
requests *before* your handler runs, a multi-tenant backend that stores and analyzes
detections, an optional ML/rule scoring service, and a real-time SOC dashboard.

> Security model first: organization-scoped data everywhere, DB-loaded authorization,
> hashed agent keys, rotating refresh sessions, SSRF-guarded scanning. See
> `docs/SECURITY_ASSESSMENT.md` for the full assessment and residual risks.

## Quick start (Docker)

```bash
git clone https://github.com/Eagle-AS0/BlackNode-Sentinel.git
cd BlackNode-Sentinel
cp .env.example .env
# Generate real secrets (required — Compose/backend refuse placeholder values):
#   MONGO_INITDB_ROOT_PASSWORD: openssl rand -base64 24
#   JWT_SECRET:                 openssl rand -base64 48
$EDITOR .env
docker compose up --build -d
```

Open http://localhost:3000 and **register the first account in the UI** — there is
intentionally no default account. (For scripted seeding set `ADMIN_PASSWORD` and run
`./deploy.sh`; see `docs/DEPLOYMENT.md`.)

Optional ML service: `docker compose --profile ml up --build -d`

## Architecture

```
Protected app ──agent (pre-handler block decision)──► app handler
     └─batched telemetry──► POST /api/monitor/batch ─► detection ─► MongoDB ─► Socket.IO (org-scoped) ─► Dashboard
Backend (Express, port 5004) ──► optional ML engine (port 8000, profile `ml`)
Frontend (React SPA via nginx :3000, proxies /api and /socket.io)
```

See `docs/SYSTEM_ARCHITECTURE.md`.

## Agent integration

```bash
npm install blacknode-agent   # local alternative: npm install ./agent
```

```javascript
const express = require('express');
const BlackNodeAgent = require('blacknode-agent');

const app = express();
app.use(express.json()); // register BEFORE the agent so bodies can be inspected

const agent = new BlackNodeAgent({
  serverUrl: 'https://sentinel.example.com/api', // backend base; agent posts to /api/monitor/batch
  agentKey: 'bn_...',                              // from Applications page (shown once) or rotate
  appUrl: 'https://your-app.com',
  mode: 'block',                                   // 'block' (default) or 'monitor' (log only)
});
app.use(agent.middleware());
```

Blocking happens before your routes run; telemetry is batched with bounded queue +
retry/backoff and secret-looking fields are redacted before sending. Details:
`agent/README.md`, `docs/RASP_AGENT.md`.

## Development

```bash
cd backend && npm ci && npm test        # node --test (unit + integration, stubbed DB)
cd agent && npm test
cd ml-engine && pip install -r requirements.txt && python -m unittest discover -s tests
cd frontend && npm ci && npm start      # CRA dev server; set REACT_APP_API_URL if needed
```

CI (`.github/workflows/ci.yml`) runs lint, backend/agent/ML tests, frontend build,
Docker builds, and a full-stack-smoke job on GitHub runners.

## Documentation

- `docs/MASTER_PROJECT_AUDIT.md` — verified findings tracker
- `docs/SYSTEM_ARCHITECTURE.md`, `docs/API.md`, `docs/DATABASE.md`
- `docs/SECURITY_ASSESSMENT.md`, `docs/RASP_AGENT.md`, `docs/ML_ENGINE.md`
- `docs/DEPLOYMENT.md`, `docs/TESTING_STRATEGY.md`, `docs/TROUBLESHOOTING.md`
- `docs/FINAL_ENGINEERING_REPORT.md`, `CHANGELOG.md`

## Known limitations

- No trained ML model is shipped; the inference service is a transparent weighted-rule baseline (see `docs/ML_ENGINE.md`).
- Password-reset *email delivery* needs SMTP env config in production (tokens are generated/hashed regardless).
- Rate limiters/counters are in-process (single-instance); multi-replica deployments need Redis.
- Scans run in-process with per-request timeouts; a durable job queue is the documented next step.
- PDF report export is not implemented; CSV export is.

## License

MIT
