# Security model (implementation summary)

See `docs/SECURITY_ASSESSMENT.md` for findings/residual risks and root `SECURITY.md` for vulnerability reporting.

- AuthN: bcrypt(12) + plaintext strength policy (≥12 chars); 15-min access JWTs; rotating opaque refresh tokens (SHA-256 at rest, httpOnly cookie, reuse = family revocation); logout revokes server-side; password reset via hashed single-use 30-min tokens (revokes all sessions).
- AuthZ: middleware loads the user from DB per request (role/isActive always current); `requireRole` available for admin-only routes.
- Tenancy: org-scoped queries + field allowlists + 404 for cross-tenant IDs (tested with two orgs).
- Validation: zod schemas on bodies; scalar enforcement blocks Mongo operator injection; query pagination clamped.
- Ingest: agent keys SHA-256-hashed at rest, shown once, rotatable/revocable; per-key quota; batch ≤100; server-side rate counters (client counts ignored).
- Scanning: authenticated, org-owned targets only, SSRF validation (public IPs, allowed ports/protocols, no credential URLs, no redirects followed), TLS verification on, response caps/timeouts. Residual DNS-rebinding TOCTOU documented.
- Transport/browser: strict CORS (no credentialed wildcard), Helmet headers, authenticated org-scoped Socket.IO rooms, access token in memory only.
- Secrets: production boot fails fast on missing/placeholder `JWT_SECRET`/`MONGODB_URI`; no committed env files; Compose requires operator-supplied secrets.
