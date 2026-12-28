/**
 * Unified server-side detection service (single source of truth for ingestion analysis).
 * Deterministic. Never trusts client-supplied counters/severity (_bruteForceCount etc. are ignored).
 * Rate-based signals are measured server-side by RequestRateTracker.
 */
const crypto = require('crypto');

class RequestRateTracker {
  constructor({ windowMs = 60000, maxKeys = 10000 } = {}) {
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.buckets = new Map(); // key -> {times:[], paths:Set, windowStart}
  }
  _key(appId, ip) { return `${appId}|${ip || 'unknown'}`; }
  _prune(now) {
    for (const [k, b] of this.buckets) {
      if (now - b.windowStart > this.windowMs) this.buckets.delete(k);
    }
    if (this.buckets.size > this.maxKeys) {
      const excess = this.buckets.size - this.maxKeys;
      let i = 0; for (const k of this.buckets.keys()) { if (i++ >= excess) break; this.buckets.delete(k); }
    }
  }
  /** Record a request and return server-measured counters for this app+IP. */
  record(appId, ip, path, now = Date.now()) {
    this._prune(now);
    const key = this._key(appId, ip);
    let b = this.buckets.get(key);
    if (!b || now - b.windowStart > this.windowMs) { b = { times: [], paths: new Set(), windowStart: now }; }
    b.times.push(now);
    if (b.paths.size < 1000) b.paths.add(path || '/');
    this.buckets.set(key, b);
    const windowSeconds = Math.max(1, (now - b.windowStart) / 1000);
    return {
      requestsInWindow: b.times.length,
      uniquePaths: b.paths.size,
      requestsPerSecond: Math.round((b.times.length / windowSeconds) * 10) / 10,
    };
  }
  reset() { this.buckets.clear(); }
}

const RULES = [
  { group: 'sql_injection', severity: 'critical', mlScore: 0.9, patterns: [
    [/('|\")\s*(or|and)\s+['\"]?\d+['\"]?\s*=\s*['\"]?\d+/i, 'SQL auth bypass attempt'],
    [/union\s+(all\s+)?select/i, 'UNION SELECT injection'],
    [/;\s*(drop|alter|create|delete|truncate)\s+/i, 'SQL statement injection'],
    [/\bsleep\s*\(\s*\d+\s*\)/i, 'Time-based blind SQLi'],
    [/waitfor\s+delay/i, 'MSSQL time-based injection'],
    [/information_schema|sysobjects|syscolumns/i, 'SQL schema enumeration'],
    [/load_file\s*\(|into\s+(outfile|dumpfile)/i, 'MySQL file operations'],
  ]},
  { group: 'xss', severity: 'high', mlScore: 0.8, patterns: [
    [/<script[\s>]/i, 'Script tag injection'],
    [/on(error|load|click|mouse\w*)\s*=/i, 'Event handler injection'],
    [/javascript\s*:/i, 'JavaScript URI injection'],
    [/document\.(cookie|location|write)/i, 'DOM manipulation attempt'],
    [/\beval\s*\(/i, 'eval() injection attempt'],
  ]},
  { group: 'path_traversal', severity: 'high', mlScore: 0.75, patterns: [
    [/(\.\.\/|\.\.\\)/, 'Directory traversal'],
    [/%2e%2e(%2f|%5c|\/|\\|\\)/i, 'URL-encoded traversal'],
    [/\/(etc\/(passwd|shadow|hosts)|proc\/self)/i, 'System file access'],
    [/(win|boot|system)\.ini/i, 'Windows system file access'],
  ]},
  { group: 'command_injection', severity: 'critical', mlScore: 0.85, patterns: [
    [/[;|&`]\s*(cat|ls|id|whoami|wget|curl|bash|sh|nc|ncat|python|perl)\b/i, 'Shell command injection'],
    [/\$\([^)]+\)/, 'Command substitution'],
    [/\|\s*(cat|ls|id|whoami)\b/i, 'Pipe command injection'],
  ]},
];

const SUSPICIOUS_UAS = ['nikto','sqlmap','nmap','masscan','dirbuster','gobuster','hydra','metasploit','havij','acunetix','nessus'];
const SECRET_PATTERNS = [
  /api[_-]?key\s*[:=]\s*["']?[a-zA-Z0-9_\-]{16,}/i,
  /password\s*[:=]\s*["']?[^\s"']{6,}/i,
  /token\s*[:=]\s*["']?[a-zA-Z0-9_\-]{16,}/i,
  /secret\s*[:=]\s*["']?[a-zA-Z0-9_\-]{16,}/i,
  /BEGIN\s+(RSA|DSA|EC|OPENSSH)?\s*PRIVATE\s+KEY/i,
];

function inputsOf(request) {
  const body = typeof request.body === 'string' ? request.body : JSON.stringify(request.body || '');
  const url = request.url || request.path || '';
  const query = typeof request.query === 'string' ? request.query : JSON.stringify(request.query || {});
  const cookies = typeof request.cookies === 'string' ? request.cookies : JSON.stringify(request.cookies || {});
  return [body, url, query, cookies];
}

function analyzeRequest(request = {}, { rate = null } = {}) {
  const threats = [];
  const inputs = inputsOf(request);
  for (const rule of RULES) {
    let done = false;
    for (const inputStr of inputs) {
      if (done) break;
      for (const [re, desc] of rule.patterns) {
        if (re.test(inputStr)) {
          threats.push({
            eventType: rule.group, severity: rule.severity, parameter: 'input',
            value: inputStr.substring(0, 200),
            description: `${rule.group.replace(/_/g, ' ')}: ${desc}`,
            tags: [rule.group.replace(/_/g, '-'), 'attack'], mlScore: rule.mlScore,
          });
          done = true; break;
        }
      }
    }
  }
  const ua = String(request.userAgent || request.headers?.['user-agent'] || '').toLowerCase();
  for (const tool of SUSPICIOUS_UAS) {
    if (ua.includes(tool)) {
      threats.push({ eventType: 'suspicious', severity: 'critical', parameter: 'user-agent',
        value: String(request.userAgent || request.headers?.['user-agent'] || '').substring(0, 200),
        description: `Scanner tool detected: ${tool.toUpperCase()}`, tags: ['scanner', 'reconnaissance'], mlScore: 0.95 });
      break;
    }
  }
  for (const inputStr of [inputs[0], inputs[2]]) {
    if (SECRET_PATTERNS.some(re => re.test(inputStr))) {
      threats.push({ eventType: 'suspicious', severity: 'high', parameter: 'request_body',
        value: '[REDACTED SECRET]', description: 'Potential secret/credential exposure in request',
        tags: ['data-leak', 'credentials'], mlScore: 0.6 });
      break;
    }
  }
  if (rate) {
    if (rate.requestsInWindow > 60) threats.push({ eventType: 'brute_force', severity: 'high', parameter: 'request_frequency',
      value: `${rate.requestsInWindow} requests in window`, description: `Brute force: ${rate.requestsInWindow} rapid requests from same IP to same application`,
      tags: ['brute-force'], mlScore: 0.7 });
    if (rate.requestsPerSecond > 100) threats.push({ eventType: 'ddos', severity: 'critical', parameter: 'request_rate',
      value: `${rate.requestsPerSecond} req/s`, description: `DDoS indicator: abnormally high request rate (${rate.requestsPerSecond} req/s) from one IP`,
      tags: ['ddos'], mlScore: 0.9 });
    if (rate.uniquePaths > 50) threats.push({ eventType: 'port_scan', severity: 'medium', parameter: 'path_diversity',
      value: `${rate.uniquePaths} unique paths`, description: `Path enumeration: ${rate.uniquePaths} unique paths from one IP in window`,
      tags: ['port-scan', 'reconnaissance'], mlScore: 0.5 });
  }
  return threats;
}

function hashAgentKey(plaintext) {
  return crypto.createHash('sha256').update(String(plaintext)).digest('hex');
}
function generateAgentKey() {
  return `bn_${crypto.randomBytes(32).toString('base64url')}`;
}
function generateOpaqueToken(bytes = 48) { return crypto.randomBytes(bytes).toString('base64url'); }
function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }

module.exports = { analyzeRequest, RequestRateTracker, hashAgentKey, generateAgentKey, generateOpaqueToken, hashToken, RULES };
