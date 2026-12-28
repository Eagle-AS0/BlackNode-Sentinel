# Final Engineering Report — BlackNode Sentinel security & production-readiness pass

Status legend: **Verified** = automated/live test in this pass · **Implemented, not fully verified** = code complete, runtime verification blocked by sandbox (no Docker/MongoDB/browser) · **Partial** · **Blocked** · **Not implemented**.

## 1. Original condition
Syntax-valid monorepo (Express + Mongoose backend, CRA React frontend, agent package, FastAPI ML service, Docker Compose) with a mock-only frontend, unauthenticated scanner/network endpoints, broken threat-intel routes, plaintext agent keys, signature-only JWT authorization, duplicated detection logic, no tests/CI, committed secret files, and contradictory seed scripts. Full evidence: `docs/MASTER_PROJECT_AUDIT.md`.

## 2. Architecture improvements
App factory exports without auto-listening (`require.main` guard) for testability; singleton threat-intel service with `setIo`; unified `detectionService` (server-side counters) as ingestion source of truth; SSRF guard module reused by scanner + network monitor; org-scoped Socket.IO rooms; dedicated validation/error/env utilities. — **Verified** (backend tests import the app without a DB listener side effect).

## 3. Security issues resolved (per-fix: root cause → fix → evidence)
| Fix | Root cause | Files | Test |
|-----|-----------|-------|------|
| Auth + org-scope scan/network/threat routes | routers never mounted auth; scan used `req.user` → undefined | `routes/scan.js`, `networkMonitor.js`, `threatIntel.js` | integration: unauthenticated scan/list → 401 |
| SSRF guard | outbound fetch to arbitrary stored URLs/hosts, `rejectUnauthorized:false` | `utils/urlSafety.js`, `scannerService.js`, `networkMonitorService.js`, `threatIntelService.js` | unit: loopback/RFC1918/link-local/metadata literals + ftp/port rejects; TLS verify restored (grep: no `rejectUnauthorized`) |
| NoSQL operator injection | unvalidated JSON into Mongoose queries | `utils/validation.js` (zod) wired in auth/applications/events/monitor routes | integration: `{"$ne":null}` agentKey → 400 |
| IDOR/mass assignment | bare-ID lookups; raw-body updates | `applicationService.js`, `eventService.js`, controllers | integration: cross-org app → 404, own app → 200 (two-org fixture) |
| JWT trust | signature-only middleware; role/isActive ignored | `middleware/auth.js` (loads user per request), `config/jwt.js` (15m) | integration: login/refresh flow; code path reviewed |
| Refresh rotation | none existed; 7-day bearer in localStorage | `models/RefreshSession.js`, `authService.refresh/logout`, `utils/cookies.js`, frontend memory token | integration: httpOnly cookie issued, rotation returns new access token, refresh token absent from JSON body |
| Login hardening | no lockout, timing shortcut, weak policy on hash | `authService.js` (dummy compare, throttle, ≥12 plaintext policy), auth rate limiter in `index.js` | integration: 5 failures → 429 lockout on 6th; unit: strength checks |
| Secrets | committed env files, known compose defaults, contradictory seeders | `config/env.js` fail-fast, compose `${VAR:?}`, `.env.example`, `deploy.sh`/`run.sh` (env-only seeding), deleted `backend/*.env` | YAML parse OK; shell `bash -n`; grep sweep for default credentials |
| Hashed agent keys | plaintext `agentKey` in Mongo + API | `models/Application.js`, `detectionService.hashAgentKey`, monitor lookup by hash, rotate/revoke endpoints | unit: hash ≠ plaintext; integration: ingest with key stores event under correct org |
| CORS/Socket.IO/CSP | allow-all CORS callback, unauth sockets | `index.js` (strict origins, `io.use` auth + org room, helmet) | integration: evil origin gets no ACAO header |

## 4. Backend improvements
Strict zod schemas (bodies), pagination clamp + consistent page/limit, sanitized central error handler (400/401/403/404/409/429/500 mapping, no raw internals), org settings/members/API-key rotation, reports summary + CSV export, per-agent-key ingestion quota + ≤100 batch, `insertMany` ingest, last-seen tracking, retention cleanup job, graceful SIGTERM/SIGINT shutdown, threat-intel singleton + method aliases + OTX/NVD key support + 2MB response cap + bounded geo-cache. — **Verified** (22 backend tests, eslint clean); real-Mongo behavior **implemented, not fully verified** in this sandbox (CI e2e job encodes it).

## 5. Frontend improvements
`realData.js` deleted; Dashboard (stats/apps/events + socket + 30s polling fallback), Applications (CRUD, key rotate/revoke, install snippet, scan), Events (filters/pagination), ThreatIntel (feed tabs + upstream refresh), Network (app-scoped checks), Settings (persisted org settings, key rotation, members), Profile, Reports (summary + CSV blob download), Forgot/Reset password, Landing/Privacy/Terms. Access token in memory only with single-flight refresh interceptor; accessible labels/switch roles; loading/empty/error states per page. — **Verified: production build compiles** (`react-scripts build`, 101.1 kB gzip main). Browser interaction **implemented, not fully verified** (no browser/Docker in sandbox).

## 6. RASP agent improvements
Pre-handler blocking (no `res.end` override/recursion/hang), monitor mode, passive finish-hook telemetry, secret redaction, bounded queue with counted drops, retry + exponential backoff (never silent), config validation, `getStats()`, graceful `destroy()`, v1.1.0. — **Verified**: 6 node tests incl. real local HTTP server proving batch delivery + retry after HTTP 500, and block-before-`next()` assertions.

## 7. ML improvements
Dead joblib loading removed; weighted word-boundary rule baseline v2; honest `trained_model_loaded:false` + version in health/status/classify responses; optional `X-Internal-Secret` service auth (backend sends it when configured); generic error responses; slim requirements (no sklearn/pandas). — **Verified**: 7 unittests + live uvicorn smoke (`/health` + `/api/classify` SQLi → `sql_injection`, 0.9).

## 8. Database changes
Additive only: `RefreshSession` collection (TTL), `Application.agentKeyHash`+`lastSeenAt`, `Organization.apiKeyHash`, `SecurityEvent.metadata`+`payload.responseSnippet`, user reset-token fields. **Breaking deploy note:** pre-upgrade agent/org keys (plaintext) no longer match — rotate after deploy (see CHANGELOG/DATABASE.md). `Alert`/`NetworkScan` models remain orphaned and documented as such. — **Implemented**; migration = documented key rotation (no data-destroying migration needed).

## 9. Deployment improvements
MongoDB no longer published to host; ML engine as opt-in `ml` profile with shared secret; dead nginx configs (port 5000/wrong host) deleted; mongo init no longer hardcodes credentials; slim single-stage backend Dockerfile + `npm ci` (lockfiles now committed), frontend Dockerfile no longer copies `.env*`; ML image drops build toolchain; GitHub Actions CI: backend lint+tests+audit, agent tests, ML tests, frontend build, Docker builds, full-stack smoke. — **Implemented**; Docker execution **not verified locally** (no Docker in sandbox) — encoded in CI, YAML validated locally.

## 10–12. Tests executed & results (this pass, actual outputs)
- Backend: `npm test` → **22 pass / 0 fail** (11 unit + 11 integration incl. ingest + lockout); `eslint src/` clean.
- Agent: `npm test` → **6 pass / 0 fail**.
- ML: `python -m unittest` → **7 OK**; live uvicorn classify smoke OK.
- Frontend: `CI=true npm run build` → **compiled successfully**.
- All JS `node --check` clean; shell scripts `bash -n` clean; compose + CI YAML parse OK.
- Not run (blocked by sandbox): Docker build/compose up, real MongoDB E2E, browser UI E2E, frontend component tests (no harness existed).

## 13–14. Remaining issues / known limitations
- **Blocked:** password-reset email delivery (needs SMTP env); trained ML model (needs labeled dataset + eval harness); Redis-backed distributed limiters/queues + durable scan job queue (needs infra decision; in-process bounded versions ship with documented limits); PDF export (**not implemented**); admin UI for user management (**not implemented** — backend members/settings endpoints exist); frontend component tests; `demo-app/server.js` remains an operator-run demo seeder (env-gated) that intentionally creates demo-named applications.
- DNS-rebinding TOCTOU residual on scanner (see SECURITY_ASSESSMENT).
- Legacy `PROJECT_SUMMARY.md`/`docs/ARCHITECTURE.md` contain historical claims; annotated/superseded by current docs.

## 15. Deployment verification
Not claimed: no Docker/MongoDB in this sandbox, so no live deployment was performed. The exact commands are in `.github/workflows/ci.yml` (build + boot + register→create-app→ingest→read-back smoke) for GitHub-hosted runners, and `docs/DEPLOYMENT.md`/`run.sh`/`deploy.sh` for operators.

## 16. Recommended next steps
1. Merge, then run CI (incl. e2e job) on GitHub; rotate all agent/org keys on first upgraded deploy.
2. Wire SMTP (`SMTP_URL` + nodemailer) so reset tokens are delivered in production.
3. Add Redis-backed rate limiting/counters + a durable scan queue before multi-replica scale-out.
4. Build the labeled detection dataset; evaluate rule-baseline precision/recall; train/calibrate a model behind the existing classify contract.
5. Frontend component/E2E tests (Playwright against the compose stack) and PDF report export if customers need it.
