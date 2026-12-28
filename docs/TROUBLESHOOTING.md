# Troubleshooting

- **Backend exits immediately with "Invalid environment configuration"** — production requires `JWT_SECRET` (≥32 chars, not a placeholder), `MONGODB_URI`, and `CORS_ORIGIN`. Set them in `.env` (see `.env.example`).
- **Compose fails on `${VAR:?}`** — copy `.env.example` to `.env` and replace both `CHANGE_ME_…` values. Changing the Mongo password later does not affect an existing volume; rotate inside mongosh or recreate the volume (`docker compose down -v`, data loss).
- **Agent gets 404 "Application not found" on ingest** — the key is wrong, rotated, or issued before the hashed-key upgrade. Rotate from the Applications page and redeploy the agent config. Keys are shown only once.
- **Agent detects nothing in POST bodies** — register `express.json()` *before* `agent.middleware()`.
- **Scan returns 400 "non-public address" / port not allowed** — by design: only public http(s) targets on ports 80/443/8080/8443 owned by your org can be scanned.
- **Dashboard shows no live updates** — check the browser console for socket auth errors; the dashboard polls every 30s as fallback, so data should still refresh. Confirm events exist on the Events page first.
- **Threat intel empty** — the poller runs every 60s and needs outbound HTTPS to NVD/OTX. Use “Refresh from upstream”; failures log server-side and cached data keeps serving.
- **ML scores missing** — ML is opt-in (`ENABLE_ML_DETECTION=true` + reachable `ML_ENGINE_URL`, profile `ml` in Compose). Rule-based detection works regardless.
- **Password reset email never arrives** — SMTP is not configured (documented blocker). In non-production the UI shows the dev token; in production tokens are stored hashed and logged as undelivered until SMTP env is wired.
- **401 loops in the UI** — clear cookies for the site; the client refreshes once and then sends you to login. Check `NODE_ENV`/`Secure` cookie settings if the refresh cookie is dropped under plain HTTP in production.
