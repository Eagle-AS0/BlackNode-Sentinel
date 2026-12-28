# API Documentation

Base URL: `http://localhost:5004/api` (Docker: via frontend proxy `http://localhost:3000/api`).
Auth: `Authorization: Bearer <accessToken>` (15 min). Sessions use an httpOnly `bn_refresh`
cookie; `POST /auth/refresh` rotates it. Errors: `{ success:false, message, code?, details? }`
with 400 validation, 401 unauthenticated, 403 forbidden, 404 not found (includes cross-tenant
IDs), 409 conflict, 429 throttled, 500 generic.

## Auth
- `POST /auth/register` `{username,email,password(≥12, letters+numbers),firstName?,lastName?}` → 201 `{user, accessToken}` + refresh cookie. Creates a personal organization.
- `POST /auth/login` `{email,password}` → `{user, accessToken}` + cookie. Throttled + lockout after repeated failures.
- `POST /auth/refresh` (cookie) → rotated `{user, accessToken}`.
- `POST /auth/logout` (cookie) → revokes the session server-side.
- `GET /auth/profile` (auth) → current user + organization.
- `POST /auth/forgot-password` `{email}` → always generic 200. Non-production responses include `devResetToken` for local testing.
- `POST /auth/reset-password` `{token,password}` → revokes all sessions for the user.

## Applications (auth, org-scoped)
- `POST /applications` allowlisted fields `{name,url?,description?,language?,framework?,environment?,status?,isMonitoring?}` → includes `agentKey` **once**.
- `GET /applications?page&limit` (limit clamped ≤100), `GET /applications/:id`
- `PUT /applications/:id` allowlisted fields only (organization/agentKey are not writable)
- `DELETE /applications/:id`
- `POST /applications/:id/rotate-agent-key` → new `agentKey` once
- `POST /applications/:id/revoke-agent-key`

## Events (auth, org-scoped)
- `POST /events` `{applicationId,eventType,severity?,source?,payload?,description?,blocked?,tags?}` — application must belong to your org; client `mlScore` ignored.
- `GET /events?applicationId&severity&eventType&dateFrom&dateTo&page&limit`
- `GET /events/stats/overview`

## Monitor ingest (agent key, hashed at rest)
- `POST /monitor/ingest` `{agentKey, request}` · `POST /monitor/batch` `{agentKey, requests[≤100]}`
- `GET /monitor/health/:appKey` → app name + events last 24h + lastSeenAt

## Scan / Network (auth, org-owned applications only)
- `POST /scan/:appId` → active scan results + persisted events. Targets must be public http(s) on allowed ports; private/loopback/link-local/metadata addresses are rejected (400).
- `GET /network/scan/:appId`, `/network/dns/:appId`, `/network/ssl/:appId`, `/network/ports/:appId` (ports subset 80/443).

## Threat intelligence (auth)
- `GET /threat-intel/cves`, `/pulses`, `/feed`, `/geo/:ip`

## Organizations (auth)
- `GET /organizations/settings`, `PUT /organizations/settings`, `POST /organizations/api-key/rotate`, `GET /organizations/members`

## Reports (auth)
- `GET /reports/summary`, `GET /reports/export.csv?limit≤1000`

## Socket.IO
Connect with `auth: { token }`; joins `org:<organizationId>` automatically. Emits
`security-event` (`created`, `created-batch`, `scan-complete`) and `threat-intel-update`.
