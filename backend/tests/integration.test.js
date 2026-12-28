process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-32-characters-long-1234567890';
process.env.CORS_ORIGIN = 'http://localhost:3000';
const { test, before } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const request = require('supertest');

const User = require('../src/models/User');
const Application = require('../src/models/Application');
const RefreshSession = require('../src/models/RefreshSession');
const SecurityEvent = require('../src/models/SecurityEvent');
const authService = require('../src/services/authService');
const { hashAgentKey } = require('../src/services/detectionService');
const { app } = require('../src/index');

const ORG_A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const ORG_B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const USER_A = '111111111111111111111111';
const APP_A = '333333333333333333333333';
const APP_B = '444444444444444444444444';
const sessions = [];
let userA, appA, appB, agentKeyA = 'bn_test_agent_key_0123456789abcdef';
let insertedEvents = [];

before(async () => {
  userA = {
    _id: USER_A, username: 'alice', email: 'a@test.com',
    password: await bcrypt.hash('CorrectHorse9x', 12),
    role: 'user', organization: ORG_A, isActive: true, firstName: 'A', lastName: 'L',
    save: async function () { return this; },
  };
  appA = { _id: APP_A, organization: ORG_A, name: 'App A', agentKeyHash: hashAgentKey(agentKeyA), toObject() { const o = { ...this }; delete o.toObject; return o; } };
  appB = { _id: APP_B, organization: ORG_B, name: 'App B', toObject() { const o = { ...this }; delete o.toObject; return o; } };
  const apps = [appA, appB];
  User.findById = async (id) => (String(id) === USER_A ? userA : null);
  User.findOne = (q) => ({
    select: async () => (q.email === 'a@test.com' ? userA : null),
    then: (res, rej) => Promise.resolve(q.email === 'a@test.com' ? userA : null).then(res, rej),
  });
  RefreshSession.create = async (doc) => { const s = { ...doc, revokedAt: null, save: async function () { return this; } }; sessions.push(s); return s; };
  RefreshSession.findOne = async (q) => sessions.find(s => s.tokenHash === q.tokenHash) || null;
  RefreshSession.updateMany = async () => ({ modifiedCount: 0 });
  Application.findOne = async (q) => apps.find(a =>
    (q._id ? String(a._id) === String(q._id) : true) &&
    (q.organization ? String(a.organization) === String(q.organization) : true) &&
    (q.agentKeyHash ? a.agentKeyHash === q.agentKeyHash : true)) || null;
  Application.updateOne = async () => ({ modifiedCount: 1 });
  SecurityEvent.insertMany = async (docs) => { insertedEvents = docs; return docs; };
  authService._resetLoginThrottle();
});

let accessToken = null; let refreshCookie = null;
test('health endpoint', async () => {
  const r = await request(app).get('/health');
  assert.equal(r.status, 200);
});
test('unauthenticated application list is 401', async () => {
  const r = await request(app).get('/api/applications');
  assert.equal(r.status, 401);
});
test('unauthenticated scan is 401', async () => {
  const r = await request(app).post(`/api/scan/${APP_A}`);
  assert.equal(r.status, 401);
});
test('operator-object agentKey is rejected by validation (NoSQL injection)', async () => {
  const r = await request(app).post('/api/monitor/batch').send({ agentKey: { $ne: null }, requests: [{ url: '/' }] });
  assert.equal(r.status, 400);
});
test('login succeeds, refresh cookie is httpOnly, refresh token not in body', async () => {
  const r = await request(app).post('/api/auth/login').send({ email: 'a@test.com', password: 'CorrectHorse9x' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  accessToken = r.body.data.accessToken;
  assert.ok(accessToken);
  assert.equal(r.body.data.refreshToken, undefined);
  const cookie = (r.headers['set-cookie'] || []).join(';');
  assert.match(cookie, /bn_refresh=/);
  assert.match(cookie, /HttpOnly/i);
  refreshCookie = (r.headers['set-cookie'] || [])[0].split(';')[0];
});
test('refresh rotation issues a new access token', async () => {
  const r = await request(app).post('/api/auth/refresh').set('Cookie', refreshCookie).send({});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.data.accessToken);
});
test('tenant isolation: org A token cannot read org B application (404)', async () => {
  const r = await request(app).get(`/api/applications/${APP_B}`).set('Authorization', `Bearer ${accessToken}`);
  assert.equal(r.status, 404);
});
test('tenant isolation: org A token can read its own application', async () => {
  const r = await request(app).get(`/api/applications/${APP_A}`).set('Authorization', `Bearer ${accessToken}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.name, 'App A');
  assert.equal(r.body.data.agentKeyHash, undefined);
});
test('CORS denies non-allowlisted origin', async () => {
  const r = await request(app).get('/health').set('Origin', 'https://evil.example');
  assert.equal(r.headers['access-control-allow-origin'], undefined);
});

test('agent ingest: valid hashed key stores a detected SQLi event', async () => {
  const r = await request(app).post('/api/monitor/batch').send({
    agentKey: agentKeyA,
    requests: [{ ip: '203.0.113.7', method: 'GET', url: "/x?q=1' OR '1'='1", path: '/x', query: { q: "1' OR '1'='1" } }],
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(insertedEvents.length >= 1);
  assert.equal(insertedEvents[0].eventType, 'sql_injection');
  assert.equal(String(insertedEvents[0].organization), ORG_A);
});
test('login throttling: repeated failures lock the account (429)', async () => {
  for (let i = 0; i < 5; i++) {
    const r = await request(app).post('/api/auth/login').send({ email: 'locked@test.com', password: 'WrongPassword9' });
    assert.equal(r.status, 401);
  }
  const locked = await request(app).post('/api/auth/login').send({ email: 'locked@test.com', password: 'WrongPassword9' });
  assert.equal(locked.status, 429);
});
