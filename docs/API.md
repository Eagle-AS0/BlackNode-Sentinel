# API Reference

Verified against `backend/src/routes/*`, controllers, and services. Base URL:
`http://localhost:5004/api` (Docker: `http://localhost:3000/api` via nginx proxy).

**Auth:** `Authorization: Bearer <accessToken>` (15-min JWT). Sessions also set an
httpOnly `bn_refresh` cookie; `POST /auth/refresh` rotates it. Authorization always
loads the current user (incl. `role`/`isActive`) from MongoDB.

**Errors:** `{ "success": false, "message": "...", "code"?: "...", "details"?: "..." }`
— 400 validation/cast, 401 unauthenticated, 403 insufficient role, 404 not found
(including cross-tenant IDs), 409 conflict, 429 rate-limited/locked, 500 generic
(internal messages are never leaked).

**Rate limits:** general `/api/` 300 req / 15 min per IP (`RATE_LIMIT_*`),
auth endpoints 30 / 15 min per IP (`AUTH_RATE_LIMIT_*`) plus per-account login lockout
(5 failures → 15 min), agent ingest per-key quota (`AGENT_INGEST_MAX_PER_MIN`, default 6000/min).
Body limit 2 MB. Pagination `page`/`limit` are clamped (`limit` ≤ 100).

---

## Authentication

### POST /auth/register — public
Creates user + personal organization; sets refresh cookie.
```json
// request
{"username":"alice","email":"a@example.com","password":"CorrectHorse9x","firstName":"A","lastName":"L"}
// 201 response
{"success":true,"message":"User registered successfully","data":{"user":{"id":"…","username":"alice","email":"a@example.com","role":"user","organization":"…"},"token":"<accessToken>","accessToken":"<accessToken>"}}
```
Errors: 400 validation (password ≥12 chars, letters+numbers), 409 `USER_EXISTS`, 429 auth limiter.

### POST /auth/login — public, throttled
```json
{"email":"a@example.com","password":"CorrectHorse9x"}
// 200 → {success, message:"Login successful", data:{user, token, accessToken}} + Set-Cookie bn_refresh
```
Errors: 401 `Invalid credentials` (generic), 429 `LOGIN_LOCKED` after 5 failures for 15 min.

### POST /auth/refresh — refresh cookie (or `{refreshToken}` body)
Rotates the session; reuse of a rotated token revokes the family. → 200 `{user, accessToken}` + new cookie. Errors: 401.

### POST /auth/logout — refresh cookie
Revokes the session server-side, clears cookie. → `{success:true,message:"Logged out"}`

### GET /auth/profile — auth
→ `{id, username, email, firstName, lastName, role, organization:{id,name,settings}|id}`

### POST /auth/forgot-password — public
Always generic 200 (no account enumeration). Non-production responses include
`data.devResetToken` for local testing; production delivery requires SMTP (see TROUBLESHOOTING).

### POST /auth/reset-password — public
`{token,password}` → updates password (policy-checked) and revokes **all** sessions. Errors: 400 validation, 401 invalid/expired token.

---

## Organizations (auth, your organization only)

| Endpoint | Description |
|---|---|
| `GET /organizations/settings` | `{id,name,description,website,settings,hasApiKey}` |
| `PUT /organizations/settings` | Body (strict): `{name?,description?,website?,settings?{enableRealTimeAlerts?,enableMLDetection?,alertThreshold? 0–1,eventRetentionDays? 1–3650}}` |
| `POST /organizations/api-key/rotate` | → `{apiKey}` shown **once** (SHA-256 stored) |
| `GET /organizations/members` | Users in your org: `{username,email,role,isActive,lastLogin,createdAt}` |

---

## Applications (auth, org-scoped)

| Endpoint | AuthZ | Body / params | Response |
|---|---|---|---|
| `POST /applications` | any member | strict allowlist `{name*,url?(http/https),description?,language?(enum),framework?,environment?(enum),status?(enum),isMonitoring?}` | 201 app incl. `agentKey` **once** |
| `GET /applications?page&limit` | any | limit ≤100 | `{data:[…agentKeyMasked…], pagination}` |
| `GET /applications/:id` | owner org | — | app or 404 |
| `PUT /applications/:id` | owner org | allowlisted fields only (`organization`, `agentKeyHash` are **not** writable — sending them is a 400) | updated app |
| `DELETE /applications/:id` | owner org | — | `{message:"Application deleted successfully"}` |
| `POST /applications/:id/rotate-agent-key` | owner org | — | app incl. new `agentKey` once |
| `POST /applications/:id/revoke-agent-key` | owner org | — | app with unusable key, `status:inactive` |

Example create:
```bash
curl -X POST localhost:5004/api/applications -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Storefront","url":"https://shop.example.com","environment":"production","language":"javascript","framework":"express"}'
```

---

## Monitoring / agent ingest (agent-key auth)

Agent credentials are presented as a **string**; the backend looks up its SHA-256
against `agentKeyHash`. Non-string values (e.g. `{"$ne":null}`) are rejected with 400.

| Endpoint | Body | Response |
|---|---|---|
| `POST /monitor/ingest` | `{agentKey, request:{ip,method,url,path,query,headers,userAgent,body…}}` | `{data:{eventsCreated, threats:[{type,severity}]}}` |
| `POST /monitor/batch` | `{agentKey, requests:[…]}` (1–100) | `{message:"Processed N requests — M events"}` |
| `GET /monitor/health/:appKey` | — (key in path) | `{data:{appName, eventsLast24h, lastSeenAt}}` or 404 |

Errors: 400 validation, 404 unknown key, 429 per-key quota.

---

## Security events (auth, org-scoped)

| Endpoint | Description |
|---|---|
| `POST /events` | Create event. Strict body: `{applicationId*(ObjectId, must belong to your org), eventType*(enum), severity?, source?{ip,method,path,userAgent}, payload?{parameter,value,responseSnippet}, description?, blocked?, tags?}` — client `mlScore` is ignored (rejected as unknown field). Emits `security-event` to your org room. |
| `GET /events?applicationId&severity&eventType&dateFrom&dateTo&page&limit` | Paginated list (newest first), `application` populated with `name url` |
| `GET /events/stats/overview` | `{bySeverity:[{_id,count}], byType:[{_id,count}], total, blocked}` |

Enums: `eventType ∈ sql_injection|xss|path_traversal|command_injection|brute_force|ddos|port_scan|malware|suspicious|anomaly`;
`severity ∈ critical|high|medium|low|info`.

---

## Scanner (auth, owner org only)

### POST /scan/:appId
Runs technology/header/SSL/path/SQLi/XSS/command-injection/info-disclosure phases against
the application's stored URL and persists findings as security events.
Guards: target must be **public** http(s) on ports 80/443/8080/8443 (private, loopback,
link-local and cloud-metadata addresses are rejected with 400 `SSRF_BLOCKED`); credentials
in URLs rejected; TLS certificates verified; per-request timeouts; response bodies capped.
```json
// 200
{"success":true,"message":"Scan complete — 2 threats found","data":{"url":"…","technology":"…","totalTests":12,"threatsFound":2,"blocked":1,"riskLevel":"high","findings":[…]}}
```
Errors: 400 no URL / SSRF-blocked target, 404 application (incl. cross-tenant).

## Network monitoring (auth, owner org only)

All take `:appId` of an application **your organization owns** (arbitrary-host variants were removed).

| Endpoint | Returns |
|---|---|
| `GET /network/scan/:appId` | `{domain, dns, ssl, http, ports, timestamp}` (parallel checks) |
| `GET /network/dns/:appId` | A/AAAA/MX/NS/TXT (TXT ≤5, joined) |
| `GET /network/ssl/:appId` | subject/issuer/validity/days-to-expiry/protocol — certificate verified |
| `GET /network/ports/:appId` | Authorized subset: 80/443 `open|closed|filtered` mapping |

## Threat intelligence (auth)

| Endpoint | Description |
|---|---|
| `GET /threat-intel/cves` | Fetch live NVD CVEs (last 24h, ≤20), upsert cache; falls back to last fetched list on upstream failure |
| `GET /threat-intel/pulses` | Fetch live OTX pulses (≤20, optional `OTX_API_KEY` header), upsert cache |
| `GET /threat-intel/feed` | Cached `{cves, pulses, recentIntel, stats}` from MongoDB |
| `GET /threat-intel/geo/:ip` | ip-api.com geolocation (1h in-memory cache + Mongo); `:ip` must match `[0-9a-fA-F.:]+` |

A background poller refreshes CVEs/pulses every 60s and emits `threat-intel-update`
only to authenticated socket clients. Optional keys: `NVD_API_KEY`, `OTX_API_KEY`.

## Reports (auth)

| Endpoint | Description |
|---|---|
| `GET /reports/summary` | `{applications, total, blocked, bySeverity, byType, generatedAt}` |
| `GET /reports/export.csv?limit=` | CSV download of latest events (limit ≤1000, default 1000 by pagination clamp: pass an explicit smaller limit to reduce) |

PDF export is **not implemented** (documented limitation).

## Settings & administration

There is no separate admin API surface: organization settings live under
`/organizations/*` (above), per-user settings are the profile fields, and detection
configuration is deployment env (`ENABLE_ML_DETECTION`, thresholds in code). System
health: `GET /health` → `{status: OK|DEGRADED, timestamp, wsClients}` (DB-backed status).

## Socket.IO events

Connect: `io(origin, { auth: { token } })`. The server verifies the access token,
loads the user, and joins room `org:<organizationId>`. Unauthenticated handshakes are rejected.

| Event | Direction | Payload |
|---|---|---|
| `security-event` | server → org room | `{type:"created",event}` · `{type:"created-batch",count,applicationId}` · `{type:"scan-complete",applicationId,threatsFound}` |
| `threat-intel-update` | server → all authenticated | `{type:"feed_update",data:{cves,pulses,timestamp},timestamp}` |

Clients send no application events; the dashboard refetches REST data on receipt and
polls every 30s as a realtime fallback.
