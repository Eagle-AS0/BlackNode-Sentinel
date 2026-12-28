/**
 * BlackNode Sentinel — Runtime Application Protection Agent (v1.1.0)
 *
 * Drop-in Express middleware. Decisions are made BEFORE next() runs your handler:
 * a blocked request never reaches application code. Telemetry is buffered and sent
 * to the Sentinel backend in batches with retry/backoff. Legitimate responses are
 * never intercepted or altered after the fact.
 *
 * Usage:
 *   app.use(express.json());            // recommended FIRST so bodies can be inspected
 *   const agent = new BlackNodeAgent({ serverUrl, agentKey, appUrl });
 *   app.use(agent.middleware());
 */
const http = require('http');
const https = require('https');

const PATTERNS = [
  { re: /('|\")\s*(or|and)\s+['\"]?\d+['\"]?\s*=\s*['\"]?\d+/i, score: 0.95, desc: 'SQL Injection', type: 'sql_injection' },
  { re: /union\s+(all\s+)?select/i, score: 0.95, desc: 'SQL Injection (UNION)', type: 'sql_injection' },
  { re: /;\s*(drop|alter|create|delete|truncate)\s+/i, score: 0.9, desc: 'SQL Statement Injection', type: 'sql_injection' },
  { re: /<script[\s>]/i, score: 0.9, desc: 'XSS Script Tag', type: 'xss' },
  { re: /on(error|load|click|mouse\w*)\s*=/i, score: 0.85, desc: 'XSS Event Handler', type: 'xss' },
  { re: /javascript\s*:/i, score: 0.85, desc: 'XSS JavaScript URI', type: 'xss' },
  { re: /\.\.\/|\.\.\\|%2e%2e/i, score: 0.8, desc: 'Path Traversal', type: 'path_traversal' },
  { re: /[;|&`]\s*(cat|ls|id|whoami|wget|curl|bash|sh|nc)\b/i, score: 0.9, desc: 'Command Injection', type: 'command_injection' },
];
const SECRET_KEY = /(password|passwd|pwd|token|secret|authorization|cookie|api[_-]?key|auth)/i;

function redact(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === 'string') return value.substring(0, 2000);
  if (Array.isArray(value)) return value.slice(0, 50).map(v => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 100)) out[k] = SECRET_KEY.test(k) ? '[REDACTED]' : redact(v, depth + 1);
    return out;
  }
  return value;
}

class BlackNodeAgent {
  constructor(config = {}) {
    this.serverUrl = config.serverUrl || process.env.BLACKNODE_SERVER_URL || 'http://localhost:5004/api';
    try { new URL(this.serverUrl); } catch { throw new Error(`[BlackNode] Invalid serverUrl: ${this.serverUrl}`); }
    this.agentKey = config.agentKey || process.env.BLACKNODE_AGENT_KEY;
    this.appUrl = config.appUrl || '';
    this.timeout = config.timeout || 5000;
    this.batchSize = config.batchSize || 20;
    this.flushInterval = config.flushInterval || 10000;
    this.blockThreshold = config.blockThreshold ?? 0.7;
    this.mode = config.mode || (config.blocking === false ? 'monitor' : 'block'); // 'block' | 'monitor'
    this.maxQueue = config.maxQueue || 1000;
    this.maxRetries = config.maxRetries ?? 5;
    this.enabled = config.enabled !== false;

    this.buffer = [];
    this.stats = { sent: 0, dropped: 0, blocked: 0, retries: 0, flushes: 0 };
    this._flushTimer = null;
    this._retryTimer = null;
    this._retryAttempts = 0;
    this._flushing = false;
    this._ipWindows = new Map(); // ip -> {count, paths:Set, start}
    this._cleanupTimer = setInterval(() => this._cleanupWindows(), 60000);
    if (this._cleanupTimer.unref) this._cleanupTimer.unref();

    if (this.enabled && !this.agentKey) {
      console.warn('[BlackNode] WARNING: No agentKey configured. Local blocking still applies, but telemetry will NOT be sent.');
    }
  }

  _cleanupWindows() {
    const now = Date.now();
    for (const [ip, w] of this._ipWindows) if (now - w.start > 60000) this._ipWindows.delete(ip);
  }
  _track(ip, path) {
    const now = Date.now();
    let w = this._ipWindows.get(ip);
    if (!w || now - w.start > 60000) { w = { count: 0, paths: new Set(), start: now }; }
    w.count++;
    if (w.paths.size < 500) w.paths.add(path || '/');
    if (this._ipWindows.size > 10000) this._ipWindows.delete(this._ipWindows.keys().next().value);
    this._ipWindows.set(ip, w);
    return { requestsInWindow: w.count, uniquePaths: w.paths.size };
  }
  getStats() {
    return { ...this.stats, queued: this.buffer.length, trackedIps: this._ipWindows.size, mode: this.mode, version: require('./package.json').version };
  }

  analyzeLocally(req) {
    const parts = [req.method, req.url, req.path, typeof req.query === 'string' ? req.query : JSON.stringify(req.query || {}),
      typeof req.body === 'string' ? req.body : JSON.stringify(req.body || ''), req.userAgent].join(' ');
    for (const p of PATTERNS) if (p.re.test(parts)) return { score: p.score, description: p.desc, type: p.type };
    return null;
  }

  middleware() {
    return (req, res, next) => {
      if (!this.enabled) return next();
      const startTime = Date.now();
      const clientIp = req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || 'unknown';
      const rate = this._track(clientIp, req.path);
      const requestData = {
        ip: clientIp,
        method: req.method,
        url: req.originalUrl || req.url,
        path: req.path,
        headers: {
          'user-agent': req.headers?.['user-agent'] || '',
          'accept': req.headers?.['accept'] || '',
          'content-type': req.headers?.['content-type'] || '',
          'referer': req.headers?.['referer'] || '',
          'origin': req.headers?.['origin'] || '',
        },
        userAgent: req.headers?.['user-agent'] || '',
        query: redact(req.query || {}),
        body: req.body ? redact(typeof req.body === 'string' ? req.body : JSON.stringify(redact(req.body))) : '',
        cookies: Object.keys(req.cookies || {}),
        timestamp: new Date().toISOString(),
        _serverMeasuredRate: rate, // advisory only; server measures authoritatively
      };
      // Passive telemetry hook: never alters the response.
      if (typeof res.on === 'function') {
        res.on('finish', () => {
          this.bufferRequest({ ...requestData, statusCode: res.statusCode, duration: Date.now() - startTime });
        });
      }
      // Decision BEFORE the application handler runs.
      const threat = this.analyzeLocally({ ...requestData, body: typeof requestData.body === 'string' ? requestData.body : JSON.stringify(requestData.body) });
      if (threat && threat.score >= this.blockThreshold) {
        this.stats.blocked++;
        if (this.mode === 'block') {
          const body = { error: 'Blocked by BlackNode Sentinel', reason: threat.description };
          if (typeof res.status === 'function' && typeof res.json === 'function' && !res.headersSent) { res.status(403).json(body); return; }
          if (!res.headersSent) {
            res.statusCode = 403;
            if (typeof res.setHeader === 'function') res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(body));
            return;
          }
        } else {
          console.warn(`[BlackNode] Monitor mode: would block (${threat.description}) score=${threat.score}`);
        }
      }
      next();
    };
  }

  /** Manual analysis for non-Express frameworks. Returns local verdict; buffers telemetry. */
  analyze(requestData) {
    this.bufferRequest(requestData);
    return this.analyzeLocally(requestData);
  }

  bufferRequest(requestData) {
    if (!this.enabled) return;
    if (this.buffer.length >= this.maxQueue) {
      this.buffer.shift(); // bounded queue: drop oldest, but count it loudly
      this.stats.dropped++;
      console.warn('[BlackNode] Telemetry queue full; oldest event dropped.');
    }
    this.buffer.push(requestData);
    if (this.buffer.length >= this.batchSize) this.flush();
    else if (!this._flushTimer && !this._retryTimer) {
      this._flushTimer = setTimeout(() => { this._flushTimer = null; this.flush(); }, this.flushInterval);
      if (this._flushTimer.unref) this._flushTimer.unref();
    }
  }

  flush() {
    if (this._flushing || this.buffer.length === 0) return;
    if (!this.agentKey) { this.stats.dropped += this.buffer.length; console.warn('[BlackNode] No agentKey; discarding queued telemetry.'); this.buffer = []; return; }
    this._flushing = true;
    if (this._flushTimer) { clearTimeout(this._flushTimer); this._flushTimer = null; }
    const batch = this.buffer;
    this.buffer = [];
    const payload = JSON.stringify({ agentKey: this.agentKey, requests: batch });
    let url;
    try { url = new URL('/api/monitor/batch', this.serverUrl); } catch { url = null; }
    if (!url) { this.stats.dropped += batch.length; this._flushing = false; return; }
    const client = url.protocol === 'https:' ? https : http;
    let settled = false;
    const done = (ok) => {
      if (settled) return; settled = true;
      this._flushing = false;
      this.stats.flushes++;
      if (ok) {
        this.stats.sent += batch.length;
        this._retryAttempts = 0;
        if (this.buffer.length) this.flush();
      } else {
        // Requeue at the front for retry with exponential backoff; never silently lose.
        this.buffer = batch.concat(this.buffer).slice(0, this.maxQueue);
        this._retryAttempts++;
        this.stats.retries++;
        if (this._retryAttempts <= this.maxRetries) {
          const delay = Math.min(30000, 1000 * Math.pow(2, this._retryAttempts - 1)) + Math.floor(Math.random() * 250);
          console.warn(`[BlackNode] Flush failed; retry ${this._retryAttempts}/${this.maxRetries} in ${delay}ms`);
          this._retryTimer = setTimeout(() => { this._retryTimer = null; this.flush(); }, delay);
          if (this._retryTimer.unref) this._retryTimer.unref();
        } else {
          this.stats.dropped += batch.length;
          console.error(`[BlackNode] Flush failed after ${this.maxRetries} retries; ${batch.length} events dropped.`);
          this._retryAttempts = 0;
        }
      }
    };
    const req = client.request({
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), 'X-BlackNode-Agent': 'true' },
      timeout: this.timeout,
    }, (res) => { res.resume(); res.on('end', () => done(res.statusCode >= 200 && res.statusCode < 300)); });
    req.on('error', () => done(false));
    req.on('timeout', () => { req.destroy(); done(false); });
    req.write(payload);
    req.end();
  }

  destroy() {
    this.enabled = false;
    if (this._cleanupTimer) clearInterval(this._cleanupTimer);
    if (this._flushTimer) clearTimeout(this._flushTimer);
    if (this._retryTimer) clearTimeout(this._retryTimer);
    this.flush();
  }
}
module.exports = BlackNodeAgent;
module.exports.PATTERNS = PATTERNS;
module.exports.redact = redact;
