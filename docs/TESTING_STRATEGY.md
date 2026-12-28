# Testing Strategy

## Layers implemented this pass

| Layer | Tool | Location | Covers |
|-------|------|----------|--------|
| Backend unit | Node built-in test runner (`node --test`) | `backend/tests/unit.test.js` | validation schemas (operator rejection), pagination clamping, detection service (SQLi/XSS/cmdi/traversal/secret redaction, server-side brute-force counter), SSRF guard (private/loopback/link-local/metadata literal IPs rejected without DNS), agent-key hashing |
| Backend integration | Node test runner + supertest, model methods stubbed at the module boundary (no MongoDB in sandbox) | `backend/tests/integration.test.js` | health, 401 without token, login success + httpOnly refresh cookie, operator-object `agentKey` rejected 400, cross-org application access 404 (two-org fixture), CORS denial |
| Agent | Node built-in test runner with a real local HTTP server | `agent/test/agent.test.js` | normal request passes, malicious blocked *before* next(), monitor-only mode, missing key performs local block without sending, batch flush, retry-after-500 with backoff, queue cap |
| ML engine | Python `unittest` on pure classification functions | `ml-engine/tests/test_main.py` | SQLi/XSS/command/traversal detection, benign false-positive cases ("color", "selection"), encoding handling |
| Frontend | production build (`react-scripts build`) via CI; component tests not added (no pre-existing harness) | — | compile-level verification; noted as a gap, not claimed otherwise |
| E2E (CI) | Docker compose smoke: boot stack, register, create app, ingest via agent-shaped payload, read back events | `.github/workflows/ci.yml` (manual/docker job) | full workflow against real MongoDB on GitHub runners |

## Running

```bash
cd backend && npm ci && npm test
cd agent && npm test
cd ml-engine && pip install -r requirements.txt && python -m unittest discover -s tests
```

## Rules

- Never test against third-party systems; scanner tests use literal IPs and local stubs only.
- Security regression tests must accompany every P0 fix (tenant isolation, operator injection, SSRF literals, unauthenticated routes).
- A failing test blocks the change; skipped tests must be documented with a reason in the PR/report.
