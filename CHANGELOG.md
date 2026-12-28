# Changelog

## Unreleased — security & correctness overhaul

### Breaking changes (action required on upgrade)
- Agent keys are stored as SHA-256 hashes: rotate existing keys from the Applications page.
- Organization API keys are stored hashed: rotate via Settings.
- Default accounts/secrets removed: register the first user in the UI (or seed with `ADMIN_PASSWORD` via `deploy.sh`/`run.sh`).
- Network endpoints are application-scoped (`/network/dns/:appId` etc.); arbitrary-host variants removed.
- Event creation rejects unknown fields (strict schemas) — clients sending `mlScore` must stop.

### Security
- Authenticated, org-scoped scan/network/threat-intel routes; SSRF validation for all outbound targets; TLS verification restored.
- Zod validation layer (operator-object injection closed); org-scoped queries + update allowlists (IDOR/mass-assignment closed).
- DB-loaded authorization per request; rotating refresh tokens with reuse detection; login throttling/lockout; password-reset flow; plaintext password policy ≥12.
- Strict CORS, authenticated Socket.IO org rooms, Helmet CSP, fail-fast production env validation, committed secrets removed.

### Fixed
- Threat-intel routes (wrong method names/class-vs-instance), scan event persistence (`req.user` crash + schema fields), agent blocking (pre-handler, no `res.end` recursion) with retry/backoff and bounded queue, command-injection event type, pagination clamp/consistency, ML false-positive substring bug (now an honestly-labeled rule baseline v2).

### Added
- Organization settings/members + API-key rotation endpoints; reports summary + CSV export; profile page; landing/privacy/terms/password-recovery pages; backend (20), agent (6) and ML (7) automated tests; GitHub Actions CI incl. Docker builds and full-stack smoke test; engineering docs (`docs/MASTER_PROJECT_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `SECURITY_ASSESSMENT.md`, `IMPLEMENTATION_ROADMAP.md`, `TESTING_STRATEGY.md`, `DATABASE.md`, `RASP_AGENT.md`, `ML_ENGINE.md`, `TESTING.md`, `TROUBLESHOOTING.md`).
