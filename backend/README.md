# BlackNode Sentinel — Backend

Express 4 API (Node.js 20, port **5004**): authentication, multi-tenant application/event management, agent ingestion with deterministic detection, SSRF-guarded scanning, threat-intelligence caching, organization settings, reports, and org-scoped Socket.IO.

## Run locally
```bash
npm ci
# MongoDB 7 on localhost:27017 (or set MONGODB_URI). JWT_SECRET is required:
JWT_SECRET=dev-only-secret-at-least-32-characters-long NODE_ENV=development npm run dev
```
In production (`NODE_ENV=production`) boot **fails fast** unless `JWT_SECRET` (≥32 chars, not a placeholder), `MONGODB_URI`, and `CORS_ORIGIN` are set.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | nodemon dev server |
| `npm start` | production server (`src/index.js`; listening is skipped when imported) |
| `npm test` | Node built-in test runner: `tests/unit.test.js` + `tests/integration.test.js` (22 tests) |
| `npm run lint` | ESLint over `src/` (config: `.eslintrc.json`) |

## Layout
```
src/index.js        app factory + Socket.IO auth + rate limiters (listen only when run directly)
src/config/         env validation (fail-fast), database, jwt, winston logger
src/middleware/     authMiddleware (DB-loaded user), requireRole, errorHandler, requestLogger
src/routes/         auth · applications · events · monitor · scan · network · threatIntel · organizations · reports
src/controllers/    thin HTTP layer (errors flow to errorHandler)
src/services/       auth · application · event · organization · detection · scanner · networkMonitor · threatIntel
src/models/         Mongoose models (see ../docs/DATABASE.md)
src/utils/          zod validation + pagination, SSRF guard, cookies, AppError types
```

## Key behaviors
- **Auth:** registration creates a personal organization; access JWT 15 min + rotating refresh cookie (hashed at rest, reuse revokes the family); login lockout after 5 failures/15 min; middleware loads the user from DB every request.
- **Tenancy:** all tenant queries filter by `req.user.organization`; writes are allowlisted; cross-tenant IDs → 404.
- **Detection:** `services/detectionService.js` is authoritative; per-(app,IP) server-side counters; client-supplied counters ignored.
- **Scanning:** authenticated + org-owned targets only; public-IP SSRF validation; TLS verified.
- **Socket.IO:** handshake auth required; clients auto-join `org:<organizationId>`; emits `security-event`, `threat-intel-update`.

Env vars: see [`../.env.example`](../.env.example). API reference: [`../docs/API.md`](../docs/API.md). Architecture: [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
