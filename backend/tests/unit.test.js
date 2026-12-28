process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-32-characters-long-1234567890';
const { test } = require('node:test');
const assert = require('node:assert');
const { analyzeRequest, RequestRateTracker, hashAgentKey, generateAgentKey } = require('../src/services/detectionService');
const { isPrivateIp, assertPublicUrl } = require('../src/utils/urlSafety');
const { parsePagination } = require('../src/utils/validation');
const authService = require('../src/services/authService');

test('detection: SQLi classified', () => {
  const t = analyzeRequest({ url: "/login?u=1' OR '1'='1", query: { u: "1' OR '1'='1" } });
  assert.ok(t.some(x => x.eventType === 'sql_injection'));
});
test('detection: benign request has no threats', () => {
  assert.deepEqual(analyzeRequest({ url: '/products?color=selection', query: { color: 'selection' } }), []);
});
test('detection: command injection uses command_injection type (not suspicious)', () => {
  const t = analyzeRequest({ url: '/ping?host=x; whoami' });
  assert.ok(t.some(x => x.eventType === 'command_injection'));
});
test('detection: client-supplied counters are ignored', () => {
  const t = analyzeRequest({ url: '/', _bruteForceCount: 9999, _requestRate: 9999, _uniquePaths: 9999 });
  assert.deepEqual(t, []);
});
test('detection: server-side tracker raises brute force', () => {
  const tracker = new RequestRateTracker();
  let rate = null;
  for (let i = 0; i < 65; i++) rate = tracker.record('app1', '203.0.113.5', '/login');
  const t = analyzeRequest({ url: '/login' }, { rate });
  assert.ok(t.some(x => x.eventType === 'brute_force'));
});
test('detection: secret exposure is redacted', () => {
  const t = analyzeRequest({ url: '/', body: 'api_key=abcd1234efgh5678ijkl9012' });
  assert.ok(t.some(x => x.value === '[REDACTED SECRET]'));
});
test('urlSafety: private / loopback / link-local / metadata literals are private', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.3.4', '192.168.1.1', '169.254.169.254', '::1', 'fe80::1']) assert.equal(isPrivateIp(ip), true, ip);
  assert.equal(isPrivateIp('8.8.8.8'), false);
  assert.equal(isPrivateIp('203.0.113.10'), true); // TEST-NET-3 documentation range treated non-routable
});
test('urlSafety: assertPublicUrl rejects loopback, non-http and restricted ports', async () => {
  await assert.rejects(() => assertPublicUrl('http://127.0.0.1/admin'));
  await assert.rejects(() => assertPublicUrl('ftp://example.com/file'));
  await assert.rejects(() => assertPublicUrl('http://example.com:22/'));
  await assert.rejects(() => assertPublicUrl('http://169.254.169.254/latest/meta-data/'));
});
test('pagination: clamps limit and computes skip consistently', () => {
  assert.deepEqual(parsePagination({ page: '2', limit: '5000' }, { defaultLimit: 20, maxLimit: 100 }), { page: 2, limit: 100, skip: 100 });
  assert.deepEqual(parsePagination({ limit: 'abc' }, { defaultLimit: 50 }), { page: 1, limit: 50, skip: 0 });
});
test('password strength validated on plaintext', () => {
  assert.throws(() => authService.validatePasswordStrength('short1'));
  assert.throws(() => authService.validatePasswordStrength('onlyletterslongenough'));
  authService.validatePasswordStrength('CorrectHorse9Battery');
});
test('agent keys: hashed storage value never equals plaintext', () => {
  const k = generateAgentKey();
  assert.ok(k.startsWith('bn_'));
  assert.notEqual(hashAgentKey(k), k);
  assert.equal(hashAgentKey(k).length, 64);
});
