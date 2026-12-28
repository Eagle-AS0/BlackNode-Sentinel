# Master Project Audit — BlackNode Sentinel

Verification date: this engineering pass. Method: read actual source (not README claims), `node --check` on all JS, `py_compile` on ML engine, dependency/config inspection. No test suite existed to run.

## Tracking table (owner's 20 findings re-verified)

| ID | Issue | Severity | Status after re-verification | Evidence |
|----|-------|----------|------------------------------|----------|
| 1 | Unauthenticated scanner | Critical | **Confirmed** | `backend/src/routes/scan.js`, `networkMonitor.js` — no `authMiddleware`; scan crashes on `req.user` |
| 2 | NoSQL injection surface | Critical | **Confirmed** | `backend/src/routes/monitor.js` `findOne({agentKey})`, `authService.js` `findOne({email})` — no validation layer |
| 3 | Multi-tenancy IDOR | Critical | **Confirmed** | `applicationService.js` get/update/delete by bare ID, no org filter |
| 4 | Mass assignment | Critical | **Confirmed** | `...appData` / `...eventData` / raw `req.body` into `findByIdAndUpdate` |
| 5 | JWT trust / no revocation / role never enforced | High | **Confirmed** | `middleware/auth.js` verifies signature only; `role`/`isActive` unused |
| 6 | CORS allow-all + unauth Socket.IO + CSP off | High | **Confirmed** | `backend/src/index.js` — origin callback always `true` |
| 7 | Default/committed secrets | Critical | **Confirmed** | `docker-compose.yml`, `.env.example`, `backend/docker.env`, `backend/host.env`, `docker/mongo-init.js` |
| 8 | Frontend mock-only | Critical | **Confirmed** | `frontend/src/data/realData.js` imported by 5 pages; Settings is local state |
| 9 | Agent blocks after handler / recursive `res.end` | High | **Confirmed** | `agent/index.js` lines ~70–115 |
| 10 | Threat-intel routes call nonexistent methods on a class | High (bug) | **Confirmed** | `routes/threatIntel.js` vs `services/threatIntelService.js` exports |
| 11 | Detection logic duplicated ×4, drifted | High | **Confirmed** | monitor.js, agent, scannerService, ml-engine/main.py |
| 12 | Client-trusted `_bruteForceCount`/`_requestRate` (`_requestRate` always 0 from agent) | High | **Confirmed** | `monitor.js` §5/§8, `agent/index.js` |
| 13 | Random 5% "normal traffic" fake events | Medium | **Confirmed** | `monitor.js` §10 `Math.random()` |
| 14 | Unbounded batch/body/response accumulation | High | **Confirmed** | `monitor.js` /batch loops, scanner `data += chunk`, intel `fetchJSON` |
| 15 | Scanner `metadata`/`responseSnippet` dropped by schema | Medium | **Confirmed** | `routes/scan.js` vs `models/SecurityEvent.js` (strict mode) |
| 16 | Scanner false positives (any HTTP 500 = critical) | Medium | **Confirmed** | `scannerService.js` SQLi/cmd phases |
| 17 | `rejectUnauthorized: false` in 3 services | High | **Confirmed** | scanner, networkMonitor SSL, threatIntel fetch |
| 18 | ML model loaded but never used; substring `or` false positives | Medium | **Confirmed** | `ml-engine/main.py` `Model.load_model` unused in classify |
| 19 | No tests/CI; fake test scripts; wrong-port e2e | High | **Confirmed** | `backend/package.json`, `agent/package.json`, `test_api.py` port 5002 |
| 20 | Docker/docs drift (no ml-engine service, dead nginx configs port 5000, contradictory seed scripts, docs port 5000, "Vite" vs CRA) | Medium | **Confirmed** | `docker-compose.yml`, `frontend/docker/nginx.conf`, `docker/default.conf`, `run.sh`, `deploy.sh`, `docs/API.md` |

Additional verified findings beyond the 20: refresh-token rotation absent; password policy applied to hash not plaintext; registration non-transactional; login timing enumeration; pagination `NaN`/unbounded + off-by-default mismatch; raw `error.message` leakage; `Alert`/`NetworkScan` models and `Organization.settings` orphaned; `antd`/`recharts` unused; Socket.IO emit exists but frontend has no client; no graceful shutdown.

## Baseline state

- JS/Python syntax valid; no node_modules installed; no MongoDB/docker in the audit sandbox.
- Working: auth register/login/profile, application/event CRUD (used by `demo-app/server.js` seeder, which itself logs into a never-created account), agent→monitor ingest happy path, ML classify endpoint.
- Broken on arrival: scan persistence, threat-intel HTTP routes, demo seeding, all frontend data pages (mock).
