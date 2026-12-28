# BlackNode Agent (`blacknode-agent`)

Drop-in Express middleware for runtime application protection. It inspects requests
**before your handlers run**, blocks high-confidence attacks in the same request, and
batches redacted telemetry to the BlackNode Sentinel backend with retry/backoff.
Zero runtime dependencies. Requires Node.js ≥18 and (optionally) Express ≥4 as a peer.

## Install
```bash
npm install blacknode-agent
# from this repository instead:
npm install ./agent
```

## Quick start
```javascript
const express = require('express');
const BlackNodeAgent = require('blacknode-agent');

const app = express();
app.use(express.json()); // BEFORE the agent — bodies can only be inspected if parsed first

const agent = new BlackNodeAgent({
  serverUrl: 'https://your-sentinel-server.com/api', // agent posts to /api/monitor/batch on this origin
  agentKey:  'bn_…',                                  // from Dashboard → Applications (shown once)
  appUrl:    'https://your-app.com',
  mode: 'block',                                     // 'block' (default) or 'monitor'
});
app.use(agent.middleware());
```

Verify: `curl 'http://localhost:3000/search?q=%27%20OR%20%271%27%3D%271'` returns
`403 {"error":"Blocked by BlackNode Sentinel",…}` in block mode and creates an event
on the dashboard. Every verdict is also observable via `agent.getStats()`.

## What it detects locally
| Threat | Local verdict type | Default score |
|---|---|---|
| SQL injection (tautology, UNION SELECT, stacked statements) | `sql_injection` | 0.90–0.95 |
| XSS (script tags, event handlers, `javascript:`) | `xss` | 0.85–0.90 |
| Path traversal (`../`, `%2e%2e`, backslash) | `path_traversal` | 0.80 |
| Command injection (`;cat`, pipes, substitutions) | `command_injection` | 0.90 |

The backend re-analyzes everything (plus scanner user-agents, secret exposure, and
server-measured brute-force/DDoS/path-enumeration windows) — see
[`../docs/RASP_AGENT.md`](../docs/RASP_AGENT.md).

## Configuration
| Option | Default | Description |
|---|---|---|
| `serverUrl` | `http://localhost:5004/api` | Backend base URL (must parse as a URL, else construction throws) |
| `agentKey` | — | Application agent key (`bn_…`); env `BLACKNODE_AGENT_KEY` |
| `appUrl` | `''` | Public URL of your app (informational) |
| `mode` | `'block'` | `'monitor'` observes/logs verdicts but never blocks |
| `blockThreshold` | `0.7` | Local score at/above which block mode responds 403 |
| `timeout` | `5000` | Per-flush HTTP timeout (ms) |
| `batchSize` / `flushInterval` | `20` / `10000` | Flush at N queued items or every N ms |
| `maxQueue` | `1000` | Bounded queue; oldest dropped **and counted** when full |
| `maxRetries` | `5` | Flush retries with exponential backoff before a loud drop |
| `enabled` | `true` | Set `false` to bypass entirely |

Env equivalents: `BLACKNODE_SERVER_URL`, `BLACKNODE_AGENT_KEY`.

## Non-Express usage
```javascript
const agent = new BlackNodeAgent({ serverUrl, agentKey });
const verdict = agent.analyze({ ip: req.ip, method: req.method, url: req.url, query: req.query, body: req.body, userAgent: req.headers['user-agent'] });
if (verdict && verdict.score >= 0.7) return res.status(403).send('Blocked');
```
`analyze()` buffers telemetry and returns the local verdict **without** blocking for you.

## Reliability & lifecycle
- Decisions happen before `next()` — blocked requests never reach your handler; legitimate responses are never intercepted (no `res.end` monkey-patching).
- Telemetry hooks the response `finish` event passively; secret-looking fields (`password`, `token`, `secret`, `authorization`, `cookie`, `api-key`, … — recursively) are replaced with `[REDACTED]` before buffering.
- Flush failures retry with exponential backoff + jitter; after `maxRetries` the batch is dropped with an error log. Counters: `agent.getStats()` → `{sent, dropped, blocked, retries, flushes, queued, trackedIps, mode, version}`.
- Call `agent.destroy()` on shutdown to clear timers and attempt a final flush.

## Tests
```bash
npm test   # node --test: pass-through, pre-handler block, monitor mode, redaction, retry, bounded queue
```

Main documentation: [`../README.md`](../README.md) · [`../docs/RASP_AGENT.md`](../docs/RASP_AGENT.md) · [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
