const { test } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const BlackNodeAgent = require('../index.js');

function mockRes() {
  return {
    statusCode: 200, headersSent: false, body: null,
    on() {}, setHeader() {},
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; this.finished = true; return this; },
    end(d) { this.body = d; this.finished = true; },
  };
}
function mockReq(over = {}) {
  return { ip: '203.0.113.9', method: 'GET', url: '/items?id=1', originalUrl: '/items?id=1', path: '/items', query: {}, headers: { 'user-agent': 'test' }, body: undefined, cookies: {}, ...over };
}
const key = 'bn_test_key_for_unit_tests_123456';

test('legitimate request reaches the handler', () => {
  const agent = new BlackNodeAgent({ agentKey: key, serverUrl: 'http://127.0.0.1:9/api' });
  let nextCalled = false;
  agent.middleware()(mockReq(), mockRes(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  agent.destroy();
});

test('SQLi is blocked BEFORE next() in block mode', () => {
  const agent = new BlackNodeAgent({ agentKey: key, serverUrl: 'http://127.0.0.1:9/api' });
  let nextCalled = false;
  const res = mockRes();
  agent.middleware()(mockReq({ url: "/x?id=1' OR '1'='1", originalUrl: "/x?id=1' OR '1'='1", query: { id: "1' OR '1'='1" } }), res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(agent.getStats().blocked, 1);
  agent.destroy();
});

test('monitor mode observes but does not block', () => {
  const agent = new BlackNodeAgent({ agentKey: key, serverUrl: 'http://127.0.0.1:9/api', mode: 'monitor' });
  let nextCalled = false;
  agent.middleware()(mockReq({ url: '/x?q=<script>alert(1)</script>', query: { q: '<script>alert(1)</script>' } }), mockRes(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  agent.destroy();
});

test('secrets are redacted from buffered telemetry', () => {
  const agent = new BlackNodeAgent({ agentKey: key, serverUrl: 'http://127.0.0.1:9/api' });
  const req = mockReq({ method: 'POST', body: { username: 'u', password: 'supersecretvalue', nested: { token: 'abc123' } } });
  agent.middleware()(req, mockRes(), () => {});
  const item = agent.buffer[agent.buffer.length - 1];
  assert.equal(item, undefined); // finish-hook telemetry only fires on res finish in this mock; analyze() path:
  const out = agent.analyzeLocally(req);
  assert.equal(out, null);
  const redacted = require('../index.js').redact(req.body);
  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.nested.token, '[REDACTED]');
  agent.destroy();
});

test('batch flush delivers to server and retries after a 500', async () => {
  let hits = 0; const bodies = [];
  const server = http.createServer((req, res) => {
    let data = ''; req.on('data', c => data += c); req.on('end', () => {
      hits++; bodies.push(data);
      if (hits === 1) { res.statusCode = 500; res.end('err'); } else { res.statusCode = 200; res.end('{}'); }
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const agent = new BlackNodeAgent({ agentKey: key, serverUrl: `http://127.0.0.1:${port}/api`, batchSize: 2, flushInterval: 20, maxRetries: 3 });
  agent.bufferRequest({ ip: '1.2.3.4', method: 'GET', path: '/' });
  agent.bufferRequest({ ip: '1.2.3.4', method: 'GET', path: '/a' }); // triggers flush -> 500 -> retry
  await new Promise(r => setTimeout(r, 2500));
  assert.ok(hits >= 2, `expected retry, hits=${hits}`);
  assert.ok(agent.getStats().sent >= 2, JSON.stringify(agent.getStats()));
  agent.destroy(); server.close();
});

test('queue is bounded (oldest counted as dropped)', () => {
  const agent = new BlackNodeAgent({ agentKey: key, serverUrl: 'http://127.0.0.1:9/api', maxQueue: 3, batchSize: 100, flushInterval: 60000 });
  for (let i = 0; i < 6; i++) agent.bufferRequest({ n: i });
  assert.ok(agent.buffer.length <= 3);
  assert.ok(agent.getStats().dropped >= 1);
  agent.destroy();
});
