# Database Documentation

MongoDB 7 accessed through Mongoose models in `backend/src/models/`. This document is
generated from the actual schemas — every collection below exists as a model file.

## Overview

- **Technology:** MongoDB 7 (`mongo:7` in Docker), Mongoose ^9.
- **Connection:** `backend/src/config/database.js` connects with `MONGODB_URI`
  (`serverSelectionTimeoutMS: 5000`). In production the URI is mandatory (boot fails
  fast); in development it defaults to `mongodb://localhost:27017/blacknode-sentinel`.
- **Docker wiring:** `docker-compose.yml` builds
  `mongodb://<root-user>:<root-pass>@mongodb:27017/<db>?authSource=admin` from the
  `MONGO_INITDB_*` env vars. MongoDB is **not** published to the host by default.
  `docker/mongo-init.js` pre-creates collections on first initialization of an empty
  volume only; changing the root password afterwards requires rotating it inside
  mongosh (or recreating the volume — data loss).
- **Tenant isolation:** `organization` (ObjectId → Organization) is required on
  `Application` and `SecurityEvent`; every read/write in services filters by the
  caller's organization loaded from the database. There is no database-level RLS —
  isolation is enforced in the service layer and covered by two-organization tests.
- **Timestamps:** all models except `RefreshSession` use Mongoose `timestamps`
  (`createdAt`/`updatedAt` auto-managed); `RefreshSession` manages its own `createdAt`.

## Relationship diagram

```mermaid
erDiagram
    Organization ||--o{ User : "has members (User.organization)"
    User ||--o{ Organization : "owns (Organization.owner)"
    Organization ||--o{ Application : "monitors (Application.organization)"
    Organization ||--o{ SecurityEvent : "scoped by (SecurityEvent.organization)"
    Application ||--o{ SecurityEvent : "generates (SecurityEvent.application)"
    User ||--o{ RefreshSession : "sessions (RefreshSession.user)"
    SecurityEvent ||--o{ Alert : "legacy, unwired (Alert.event)"
    Application ||--o{ Alert : "legacy, unwired (Alert.application)"
    Application ||--o{ NetworkScan : "legacy, unwired (NetworkScan.application)"
```

> **Legacy/unwired models:** `Alert` and `NetworkScan` are defined and documented
> below for completeness, but **no route, service, or controller writes to them**.
> Network checks are computed live per request; alerts are not generated as documents.
> There are **no** `Report`, `AuditLog`, or `Notification` collections — reports are
> computed on demand (`GET /reports/summary`, CSV export), and audit logging is
> application/winston logging, not a collection.

## Collections

### users (`User.js`)
| Field | Type | Required | Default / constraints | Description |
|---|---|---|---|---|
| `_id` | ObjectId | yes (auto) | — | Document identifier |
| `username` | String | yes | unique, trim, 3–50 chars | Login name |
| `email` | String | yes | unique, lowercase, email regex | Account email |
| `password` | String | yes | `select:false` (bcrypt hash, cost 12) | Stored hash only — never plaintext |
| `firstName` / `lastName` | String | no | trim | Display name parts |
| `organization` | ObjectId → Organization | no* | — | Tenant (*set at registration; users created any other way may lack one and get no tenant access) |
| `role` | String enum `admin\|user\|viewer` | no | `user` | Authorization role, loaded fresh per request |
| `isActive` | Boolean | no | `true` | Inactive accounts cannot log in or authenticate |
| `lastLogin` | Date | no | — | Updated on successful login |
| `passwordResetTokenHash` | String | no | `select:false` | SHA-256 of reset token |
| `passwordResetExpires` | Date | no | `select:false` | Reset token expiry (30 min tokens) |
| `createdAt`/`updatedAt` | Date | auto | timestamps | — |

Indexes: unique on `username`, unique on `email` (from `unique:true`).

### organizations (`Organization.js`)
| Field | Type | Required | Default / constraints | Description |
|---|---|---|---|---|
| `_id` | ObjectId | yes (auto) | — | Tenant identifier used everywhere |
| `name` | String | yes | unique, trim | Display name (`"<username>'s Organization"` at registration) |
| `owner` | ObjectId → User | yes | — | Owning user |
| `description` | String | no | — | Free text |
| `logo` | String | no | — | Logo URL/path (unused by UI) |
| `website` | String | no | — | Website URL |
| `apiKeyHash` | String | no | unique+sparse, `select:false` | SHA-256 of org API key; plaintext shown once on rotate |
| `settings.enableRealTimeAlerts` | Boolean | no | `true` | Stored preference (socket push is org-room scoped regardless) |
| `settings.enableMLDetection` | Boolean | no | `true` | Stored preference; runtime ML gating uses `ENABLE_ML_DETECTION` env |
| `settings.alertThreshold` | Number | no | `0.7` | Stored preference |
| `settings.eventRetentionDays` | Number | no | `30` | Stored preference; enforced cleanup uses `EVENT_RETENTION_DAYS` env job |
| `members[]` | subdocs | no | — | Legacy embedded list `{userId→User, role enum, joinedAt}` — membership source of truth is `User.organization`; `GET /organizations/members` reads users |

Indexes: unique on `name`; unique sparse on `apiKeyHash`.

### applications (`Application.js`)
| Field | Type | Required | Default / constraints | Description |
|---|---|---|---|---|
| `_id` | ObjectId | yes (auto) | — | Document identifier |
| `name` | String | yes | trim | Display name |
| `organization` | ObjectId → Organization | yes | — | Owning tenant |
| `agentKeyHash` | String | yes | unique, `select:false` | SHA-256 of the agent key (`bn_…`); plaintext returned once at create/rotate |
| `lastSeenAt` | Date | no | `null` | Updated on every successful ingest from this app |
| `description` | String | no | — | Free text |
| `url` | String | no | — | Public base URL; scanner/network target (SSRF-validated at scan time) |
| `language` | String enum | no | — | `javascript\|python\|java\|php\|go\|other` |
| `framework` | String | no | — | Free text |
| `environment` | String enum | no | `development` | `development\|staging\|production` |
| `status` | String enum | no | `inactive` | `active\|inactive\|archived` |
| `isMonitoring` | Boolean | no | `false` | Monitoring flag (stored; ingest accepts any non-revoked key) |
| `threatLevel` | String enum | no | `none` | `critical\|high\|medium\|low\|none` |
| timestamps | Date | auto | — | — |

Indexes: unique on `agentKeyHash`. Tenant queries filter `{organization}` (no explicit
compound index — add `{organization:1, createdAt:-1}` if application volume grows).

### securityevents (`SecurityEvent.js`)
| Field | Type | Required | Default / constraints | Description |
|---|---|---|---|---|
| `_id` | ObjectId | yes (auto) | — | Document identifier |
| `application` | ObjectId → Application | yes | — | Source application |
| `organization` | ObjectId → Organization | yes | — | Tenant (denormalized for scoped queries) |
| `eventType` | String enum | yes | — | `sql_injection\|xss\|path_traversal\|command_injection\|brute_force\|ddos\|port_scan\|malware\|suspicious\|anomaly` |
| `severity` | String enum | no | `medium` | `critical\|high\|medium\|low\|info` |
| `source.ip/method/path/userAgent` | String | no | — | Request evidence (ip/path truncated at ingest) |
| `payload.parameter/value` | String | no | — | Attack parameter + evidence, truncated to 500 chars at ingest |
| `payload.responseSnippet` | String | no | maxlength 500 | Scanner response evidence |
| `metadata` | Mixed | no | — | Scanner metadata (`scannerVersion`, `threatScore`, `confidence`) |
| `mlScore` | Number | no | 0–1 | Rule/ML score when computed |
| `blocked` | Boolean | no | `false` | Whether the agent/backend verdict blocked it |
| `tags` | [String] | no | — | Labels |
| `description` | String | no | — | Human-readable explanation |
| `response.statusCode/message` | Number/String | no | — | Optional response info |
| timestamps | Date | auto | — | `createdAt` drives listing filters, stats, retention |

Indexes: `{application:1, createdAt:-1}`, `{organization:1, createdAt:-1}`,
`{severity:1, createdAt:-1}`.

### refreshsessions (`RefreshSession.js`)
| Field | Type | Required | Default / constraints | Description |
|---|---|---|---|---|
| `_id` | ObjectId | yes (auto) | — | — |
| `user` | ObjectId → User | yes | indexed | Session owner |
| `tokenHash` | String | yes | unique | SHA-256 of the opaque refresh token (plaintext only in the httpOnly cookie) |
| `expiresAt` | Date | yes | — | TTL index (`expireAfterSeconds: 0`) auto-deletes expired rows |
| `revokedAt` | Date | no | `null` | Set on rotation/logout/reuse-detection |
| `replacedByHash` | String | no | `null` | Hash of the replacement token (rotation chain) |
| `createdAt` | Date | no | `Date.now` | No auto `updatedAt` on this model |

Indexes: `user`, unique `tokenHash`, TTL on `expiresAt`.

### threatintels (`ThreatIntel.js`) — cache collection
| Field | Type | Required | Default / constraints | Description |
|---|---|---|---|---|
| `source` | String enum | yes | indexed | `nvd\|otx\|abuseipdb\|combined` |
| `type` | String enum | yes | — | `cve\|pulse\|abuse_report\|geo_ip` |
| `data` | Mixed | yes | — | Provider payload (normalized by the service) |
| `externalId` | String | no | sparse index | CVE id / pulse id / IP |
| `severity` | String enum | no | — | `critical\|high\|medium\|low\|info` |
| `tags` | [String] | no | — | Weakness ids / pulse tags |
| `fetchedAt` | Date | no | `Date.now` | Last fetch |
| `expiresAt` | Date | no | TTL index | CVEs 7d, pulses 3d, geo 24h (set by service) |

Indexes: `{source:1,fetchedAt:-1}`, `{type:1,fetchedAt:-1}`, sparse `{externalId:1}`.

### alerts (`Alert.js`) — LEGACY, NOT WIRED
Fields: `application`→Application (required), `organization`→Organization (required),
`event`→SecurityEvent, `title` (required), `description`, `severity` enum
`critical|high|medium|low` (default `medium`), `status` enum
`open|acknowledged|resolved|false_positive` (default `open`), `assignedTo`→User,
`channels{email:true,slack:false,webhook:false}`, `notes[]{userId,text,createdAt}`,
`resolvedAt`, `resolvedBy`. Timestamps on. **No service or route reads or writes this
collection today** — documented so engineers don't build on a false assumption.

### networkscans (`NetworkScan.js`) — LEGACY, NOT WIRED
Fields: `application`→Application, `scanType` enum `dns|ssl|port_scan|full|http_response`
(required), `target` (required), `results{dns{resolution[],reverseDns,dnssec,nameservers[]},
ssl{valid,issuer,subject,validFrom,validTo,daysUntilExpiry,protocol,cipher,serialNumber,san[]},
ports[]{port,state,service,version}, http{statusCode,responseTime,serverHeader,headers(Mixed),
contentType,contentLength}, fingerprint{technology,framework,osHint}}`, `riskLevel` enum
(default `info`), `findings[]{severity,description,category}`, `scannedAt` (default now).
Indexes: `{application:1,scannedAt:-1}`, `{scanType:1,scannedAt:-1}`, `{target:1,scannedAt:-1}`.
**Not written by current code** — network checks return live results without persistence.

## Data flow

1. **Registration:** `POST /auth/register` creates User → Organization → links `User.organization` (compensating delete if org creation fails).
2. **Agent credential:** `POST /applications` generates a `bn_<48-byte base64url>` key, stores only its SHA-256 in `agentKeyHash`, returns plaintext once.
3. **Runtime collection:** agents batch requests to `POST /api/monitor/batch`; the key is hashed and matched against `agentKeyHash`.
4. **Validation:** zod schemas enforce scalar types (operator objects rejected), batch ≤100, per-key quota.
5. **Analysis:** `detectionService` patterns + server-side (application,IP) rate windows produce threats; client counters ignored.
6. **Persistence:** `SecurityEvent.insertMany` with truncated evidence; `Application.lastSeenAt` touched.
7. **Retrieval:** dashboard queries are always `{organization: <caller org>}` with pagination clamps; cross-tenant IDs produce 404.
8. **Reporting:** `/reports/summary` aggregates the caller's events; `/reports/export.csv` streams the latest ≤1000 as CSV. No report documents are stored.

## Security

- **Isolation:** service-layer org scoping on every tenant query (tested with two orgs).
- **Sensitive fields:** `password`, `agentKeyHash`, `apiKeyHash`, reset-token fields, and refresh hashes are `select:false` or response-stripped; plaintext secrets are shown exactly once (create/rotate responses).
- **Credentials/connection:** URI from env; production refuses boot without `MONGODB_URI`; credentials in Docker come from `.env` (never committed). TLS to MongoDB Atlas etc. is via the URI (`mongodb+srv://…` supported by Mongoose).
- **Retention:** `EVENT_RETENTION_DAYS` env drives a daily cleanup deleting older `SecurityEvent`s (disabled when unset/0). Threat-intel rows TTL-expire; refresh sessions TTL-expire.
- **Backup/recovery (operator responsibility):** MongoDB has no app-level backup logic. Recommended: `mongodump`/`mongorestore` against the `blacknode-mongodb-data` volume, or your cloud provider's managed-backup/snapshots. Test restores before relying on them.
- **Migration procedure:** schema changes in this codebase are additive (new fields/models). The one breaking change shipped with hashed agent keys: after deploy, rotate every application's agent key from the UI/API (old plaintext keys cannot be matched to hashes). No data migration script is required for the additive fields.

## Setup commands

```bash
# Docker (recommended)
cp .env.example .env   # set MONGO_INITDB_ROOT_PASSWORD + JWT_SECRET
docker compose up --build -d

# Local MongoDB 7 on localhost:27017, then:
cd backend && npm ci
MONGODB_URI='mongodb://localhost:27017/blacknode-sentinel' NODE_ENV=development npm run dev
```
