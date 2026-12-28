# Database

MongoDB 7 via Mongoose. Tenant key: `organization` (ObjectId → Organization) on Application and SecurityEvent; every tenant query filters by it.

| Collection | Purpose | Notes |
|---|---|---|
| users | accounts | password = bcrypt hash (cost 12); `passwordResetTokenHash/Expires` select:false; role enum; isActive gates login + every authenticated request |
| organizations | tenants | owner, members[], settings (retention/thresholds); `apiKeyHash` only (rotated via API) |
| applications | monitored apps | `agentKeyHash` (SHA-256, unique, select:false), lastSeenAt updated on ingest |
| securityevents | detections | indexes: (application,createdAt), (organization,createdAt), (severity,createdAt); `metadata` Mixed, `payload.responseSnippet`; retention via `EVENT_RETENTION_DAYS` env cleanup job |
| refreshsessions | rotating refresh tokens | tokenHash stored, TTL index on expiresAt, revoked/replacedBy for reuse detection |
| threatintels | NVD/OTX/geo cache | TTL `expiresAt`, upserted by poller |
| alerts, networkscans | **legacy/orphaned** — models exist, no routes write them; network checks are computed live per request. Do not build on them without a migration plan. |

## Breaking change (deploy note)
Agent keys are now stored hashed. Keys issued before this change cannot be matched and must be rotated from the Applications page after upgrading (`POST /applications/:id/rotate-agent-key`). Organization API keys likewise (`POST /organizations/api-key/rotate`). No field removals affect user/org/event documents; new fields are additive.
