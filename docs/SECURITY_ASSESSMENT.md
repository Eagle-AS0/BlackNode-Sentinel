# Security Assessment — BlackNode Sentinel

Scope: backend API, agent, ML engine, frontend auth handling, Docker/compose, secrets.
Method: source audit against the 20 findings in MASTER_PROJECT_AUDIT.md, then fixes verified by automated tests (see TESTING_STRATEGY.md).

## Critical findings (fixed this pass)

1. **Unauthenticated active scanning / network probing** — closed by requiring auth, org-ownership of the target application, and SSRF validation (public-IP-only resolution, http/https only, restricted ports, per-request re-resolution, no redirect following, response-size caps, timeouts).
   *Residual risk:* DNS-rebinding TOCTOU between validation and connect is mitigated by resolving immediately before each request but not eliminated without connecting to the validated IP (which breaks TLS SNI/hostname verification). Documented, accepted for v1.
2. **NoSQL operator injection** — all bodies/params now pass zod schemas enforcing scalar types; objects/arrays where strings are expected are rejected with 400.
3. **Cross-tenant IDOR + mass assignment** — every application/event query is org-scoped; updates use explicit allowlists; creating events verifies the application belongs to the caller's org.
4. **Predictable/default secrets** — production boot fails fast unless `JWT_SECRET` (≥32 chars, not a known placeholder) and `MONGODB_URI` are set; committed `backend/*.env` files removed; compose no longer defaults passwords (deploy scripts generate them).
5. **Agent keys at rest in plaintext** — now stored as SHA-256 hashes, generated with `crypto.randomBytes`, shown once, rotatable/revocable.

## High findings (fixed)

- JWT role/isActive claims no longer trusted: `authMiddleware` loads the user from MongoDB on every request.
- Refresh tokens: opaque, rotating, hashed at rest (`RefreshSession`), reuse of a rotated token revokes the session family; logout revokes server-side.
- Login throttling per email+IP with lockout window; dummy bcrypt compare eliminates user-missing timing shortcut.
- Password policy validated on the *plaintext* (≥12 chars), bcrypt cost 12.
- CORS denies unknown origins (no credentialed wildcard); Socket.IO requires a valid access token and joins only the user's org room; Helmet CSP enabled on the API.
- TLS verification re-enabled in scanner/intel/network services; response bodies capped (1–2MB) in outbound fetchers.
- Password reset tokens hashed + 30-min expiry, generic responses (no account enumeration); delivery requires SMTP env in production (documented blocker).

## Medium findings (fixed or mitigated)

- Scanner false positives: HTTP 500 alone no longer yields a "critical vulnerability"; evidence strings required. `metadata`/`responseSnippet` fields added to schema.
- Detection: server-side counters (agent-supplied counts ignored), no random fake events, command-injection type corrected, ML heuristic word boundaries + weighted patterns, ML never overwrites severity without a valid enum value.
- Pagination clamped (max 100), consistent defaults; errors sanitized (500s generic), validation errors 400, duplicates 409, cast errors 400.
- Frontend: access token in memory only (no localStorage), refresh via httpOnly cookie, 401 triggers single-flight refresh + redirect.

## Remaining accepted risks / blockers

- In-process rate limiters/counters are per-instance; multi-replica deployments need Redis (roadmap P5).
- Scan job queue is synchronous-with-deadline in-process; a durable worker queue is the documented next step before scale-out.
- ML engine has no trained model; the shipped detector is a transparent rule baseline — see docs/ML_ENGINE.md.
- demo seeders and `deploy.sh` now require operator-supplied admin credentials via env; there is intentionally no default account.
