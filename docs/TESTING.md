# Testing

Summary in `docs/TESTING_STRATEGY.md`. Quick commands:

```bash
cd backend && npm ci && npm test      # 22 tests: unit (detection, SSRF, pagination, hashing) + integration (auth, refresh rotation, tenant isolation, operator injection, CORS)
cd agent && npm test                  # 6 tests: pass-through, pre-handler block, monitor mode, redaction, retry, bounded queue
cd ml-engine && python -m unittest discover -s tests   # 7 tests: classification incl. false-positive cases
cd frontend && npm ci && npm run build  # compile check (no component-test harness exists yet — gap documented, not hidden)
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of the above plus Docker builds and a full-stack smoke test (register → create app → ingest SQLi via agent-shaped payload → read back event) on every push/PR.
