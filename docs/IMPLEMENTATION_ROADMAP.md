# Implementation Roadmap — priorities (Section 18 order)

| Priority | Work | Status |
|----------|------|--------|
| P0 | AuthN/Z hardening (DB-loaded user, refresh rotation/revocation, login throttling, password reset, password policy) | Implemented this pass |
| P0 | Tenant isolation (org-scoped queries, allowlists, 2-org tests) | Implemented this pass |
| P0 | Input validation layer (zod schemas, operator rejection) | Implemented this pass |
| P0 | SSRF guards + authenticated scan/network/threat routes | Implemented this pass |
| P0 | Secrets: fail-fast env validation, remove committed env files, hashed agent keys | Implemented this pass |
| P0 | CORS/Socket.IO/Helmet hardening | Implemented this pass |
| P1 | Agent rewrite (pre-handler blocking, retry/backoff, bounded queue, redaction, stats) + agent tests | Implemented this pass |
| P1 | Unified server detection service (server-side counters, no client-trusted counts, no random sampling) | Implemented this pass |
| P1 | Threat-intel singleton fix, TLS verification, response caps, bounded geo cache | Implemented this pass |
| P2 | ML baseline v2 (weighted patterns, honest model status, optional shared secret), ML tests | Implemented this pass |
| P3 | Frontend real-data wiring (dashboard/apps/events/threat/network/settings/profile/reports, socket refresh), mock data removed | Implemented this pass (see FINAL_ENGINEERING_REPORT for verification level) |
| P3 | Public pages (landing, privacy, terms, forgot/reset password) | Implemented this pass (static content) |
| P4 | Reports: JSON summary + CSV export. **PDF export not implemented** (no PDF dependency justified yet) | Partial |
| P4 | Admin pages (user/org management UI), notifications page | Not implemented — backend org settings/members endpoints exist; admin UI deferred |
| P5 | Docker fixes (no published Mongo port by default, ml profile, dead nginx configs removed), GitHub Actions CI | Implemented this pass |
| P5 | Redis/distributed rate limiting & scan job queue | Not implemented — in-process bounded implementations with documented limits; Redis requires infrastructure not present in sandbox |
| P6 | UI polish, docs (API/ARCHITECTURE/DEPLOYMENT/SECURITY/DATABASE/RASP_AGENT/ML_ENGINE/TESTING/TROUBLESHOOTING/CHANGELOG) | Implemented this pass |

## Known blockers / external dependencies

- Password-reset *delivery* needs SMTP credentials (not available): tokens are generated, hashed, expiring; in non-production the token is returned for local testing, in production it is only logged as "delivery not configured" until SMTP env vars are set.
- Full Docker/browser verification needs a Docker host; sandbox has no docker/mongod. CI workflow encodes the same steps for GitHub-hosted runners.
- A trained ML model requires a labeled dataset and evaluation pipeline; shipped baseline is explicitly rule-based.
