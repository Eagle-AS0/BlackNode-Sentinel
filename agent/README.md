# BlackNode Agent

Drop-in Express middleware for **Runtime Application Protection**. Inspects every HTTP request for threats and sends data to BlackNode Sentinel for real-time monitoring.

## What It Detects

| Threat | Detection Method | Auto-Block |
|--------|-----------------|------------|
| SQL Injection | Pattern matching on params, body, URL | ✅ |
| XSS | Script tags, event handlers, JavaScript URIs | ✅ |
| Path Traversal | `../`, `%2e%2e`, `/etc/passwd` | ✅ |
| Command Injection | Shell commands, pipe operators | ✅ |
| Brute Force | IP request frequency tracking | ✅ |
| Port Scan | Unique path tracking per IP | ✅ |
| DDoS | Request rate monitoring | ✅ |
| Suspicious User-Agents | Known scanner tools | ✅ |

## Quick Start

```bash
npm install blacknode-agent
```

```javascript
const express = require('express');
const BlackNodeAgent = require('blacknode-agent');

const app = express();
app.use(express.json()); // BEFORE the agent, so request bodies can be inspected

const agent = new BlackNodeAgent({
  serverUrl: 'https://your-sentinel-server.com/api',
  agentKey:  'your-agent-key-from-dashboard',
  appUrl:    'https://your-app.com',
});

app.use(agent.middleware());

app.get('/', (req, res) => {
  res.send('Hello World!');
});

app.listen(3000);
```

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `serverUrl` | `http://localhost:5004/api` | BlackNode Sentinel API URL |
| `agentKey` | — | Your app's monitoring key (from dashboard) |
| `appUrl` | `''` | Your app's public URL |
| `timeout` | `5000` | Timeout for sending events (ms) |
| `batchSize` | `20` | Batch size before flushing to server |
| `flushInterval` | `10000` | Max time between flushes (ms) |
| `blockThreshold` | `0.7` | Local score threshold for auto-blocking |
| `mode` | `'block'` | `'monitor'` = log/observe only, never block |
| `maxQueue` | `1000` | Bounded telemetry queue (oldest dropped + counted) |
| `maxRetries` | `5` | Flush retries with exponential backoff before dropping (logged) |
| `enabled` | `true` | Enable/disable monitoring |

## Environment Variables

```bash
BLACKNODE_SERVER_URL=https://your-sentinel-server.com/api
BLACKNODE_AGENT_KEY=your-agent-key
```

## Non-Express Usage

```javascript
const agent = new BlackNodeAgent({ serverUrl, agentKey });

// For any framework — manually send requests for analysis
const result = agent.analyze({
  ip: req.ip,
  method: req.method,
  url: req.url,
  userAgent: req.headers['user-agent'],
  body: req.body,
  query: req.query,
});

if (result && result.score > 0.7) {
  return res.status(403).send('Blocked');
}
```

## How It Works

1. Every HTTP request passes through the middleware
2. Request data is analyzed locally BEFORE your handler runs (your routes are not invoked for blocked requests)
3. High-scoring threats (≥0.7) are auto-blocked (403) in `block` mode, or only logged in `monitor` mode
4. Request data (with secret-looking fields redacted) is batched and sent with retry/backoff; failures are logged and counted via `agent.getStats()`
5. BlackNode stores events and pushes them to org-scoped dashboards over authenticated Socket.IO

## License

MIT
