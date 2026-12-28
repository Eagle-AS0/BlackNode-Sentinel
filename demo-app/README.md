# Demo-data seeder (operator tool — not part of the product)

`server.js` registers demo applications and injects attack-shaped security events
through the real API, so a freshly deployed instance can be explored end-to-end.
It is **not** used by the production frontend (which contains no mock data) and must
never be pointed at systems you do not own.

## Usage
```bash
# 1) Register a real account in the UI first (there is no default account).
# 2) Seed as that user:
DEMO_ADMIN_EMAIL=you@example.com DEMO_ADMIN_PASSWORD='…' node server.js
```
The backend URL defaults to `http://localhost:5004` (`DASHBOARD_URL` overrides).

Notes: the script needs the backend's permission model as-is (events are created via
`POST /api/events`, so payloads follow the strict API schema). Delete the seeded
applications afterwards from the dashboard if you don't want demo data retained.
