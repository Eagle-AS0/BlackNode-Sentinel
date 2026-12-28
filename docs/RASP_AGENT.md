# RASP Agent

`agent/index.js` (v1.1.0). Express middleware; peerDependency on Express ≥4 (optional).

## Order of operations (fixed design)
1. Build an inspection snapshot from the request as received (method, URL, query, headers, parsed body if a body parser ran earlier, cookie *names*).
2. Track server-measured… client-side per-IP window counts (advisory; the backend measures authoritatively).
3. Run local pattern checks synchronously. On a blocking verdict in `block` mode, respond 403 **without calling `next()`** — application code never runs, so there are no post-hoc side effects and no `res.end` recursion.
4. On `finish`, buffer redacted telemetry (status/duration added passively; the response is never altered).

## Reliability
- Bounded queue (`maxQueue`, default 1000): oldest dropped *and counted/logged* (`getStats().dropped`).
- Flush failures retry with exponential backoff + jitter up to `maxRetries`, then drop with an error log. Events are never silently discarded.
- Secret-looking keys (password/token/secret/authorization/cookie/api-key…) are replaced with `[REDACTED]` before buffering.
- `destroy()` clears timers and attempts a final flush. Call it on shutdown.

## Config
`serverUrl` (default `http://localhost:5004/api`; the agent posts to path `/api/monitor/batch` on that origin), `agentKey`, `appUrl`, `timeout`, `batchSize`, `flushInterval`, `blockThreshold` (0.7), `mode` (`block`|`monitor`), `maxQueue`, `maxRetries`, `enabled`. Env: `BLACKNODE_SERVER_URL`, `BLACKNODE_AGENT_KEY`.

## Limitations
- Body inspection requires a body parser registered *before* the agent (documented in README/agent README); streaming bodies are not inspected.
- Local patterns are a blocking subset; the backend `detectionService` is authoritative for stored events.
- Non-Express frameworks: use `agent.analyze(requestData)` manually before handling.
