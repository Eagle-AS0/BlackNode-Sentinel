const express = require('express');
const router = express.Router();
const SecurityEvent = require('../models/SecurityEvent');
const Application = require('../models/Application');
const { analyzeRequest, RequestRateTracker, hashAgentKey } = require('../services/detectionService');
const { z, validateBody } = require('../utils/validation');
const { AppError } = require('../utils/errors');

const tracker = new RequestRateTracker();
const perKeyQuota = new Map(); // agentKeyHash -> {count, windowStart}
const QUOTA_PER_MIN = parseInt(process.env.AGENT_INGEST_MAX_PER_MIN || '6000', 10);
function assertQuota(keyHash, n = 1) {
  const now = Date.now();
  if (perKeyQuota.size > 5000) for (const [k, v] of perKeyQuota) if (now - v.windowStart > 60000) perKeyQuota.delete(k);
  let q = perKeyQuota.get(keyHash);
  if (!q || now - q.windowStart > 60000) { q = { count: 0, windowStart: now }; }
  q.count += n;
  perKeyQuota.set(keyHash, q);
  if (q.count > QUOTA_PER_MIN) throw new AppError('Agent ingestion quota exceeded', 429, 'INGEST_QUOTA');
}

const requestRecord = z.record(z.unknown());
const ingestSchema = z.object({ agentKey: z.string().min(10).max(200), request: requestRecord }).strict();
const batchSchema = z.object({ agentKey: z.string().min(10).max(200), requests: z.array(requestRecord).min(1).max(100) }).strict();

async function findApplicationByKey(agentKey) {
  return Application.findOne({ agentKeyHash: hashAgentKey(agentKey) });
}
function toEvent(application, request, threat) {
  return {
    organization: application.organization,
    application: application._id,
    eventType: threat.eventType,
    severity: threat.severity,
    source: {
      ip: String(request.ip || request.remoteAddress || 'unknown').substring(0, 100),
      method: String(request.method || 'GET').substring(0, 20),
      path: String(request.path || request.url || '/').substring(0, 1000),
      userAgent: String(request.userAgent || request.headers?.['user-agent'] || '').substring(0, 500),
    },
    payload: { parameter: threat.parameter, value: threat.value ? String(threat.value).substring(0, 500) : '' },
    blocked: threat.severity === 'critical' || threat.severity === 'high',
    tags: threat.tags || [],
    description: threat.description,
    mlScore: threat.mlScore || 0,
  };
}
async function persistThreats(req, application, requests) {
  const docs = [];
  for (const request of requests) {
    const rate = tracker.record(application._id.toString(), request.ip || request.remoteAddress || 'unknown', request.path || request.url || '/');
    for (const threat of analyzeRequest(request, { rate })) docs.push(toEvent(application, request, threat));
  }
  if (docs.length) await SecurityEvent.insertMany(docs);
  try { await Application.updateOne({ _id: application._id }, { lastSeenAt: new Date() }); } catch {}
  if (docs.length && req.app.get('io')) {
    req.app.get('io').to(`org:${application.organization}`).emit('security-event', { type: 'created-batch', count: docs.length, applicationId: application._id });
  }
  return docs;
}

router.post('/ingest', validateBody(ingestSchema), async (req, res, next) => {
  try {
    const { agentKey, request } = req.body;
    const application = await findApplicationByKey(agentKey);
    if (!application) return next(new AppError('Application not found with this key', 404));
    assertQuota(application.agentKeyHash || hashAgentKey(agentKey), 1);
    const events = await persistThreats(req, application, [request]);
    res.status(200).json({ success: true, message: `Analyzed request — ${events.length} events created`, data: { eventsCreated: events.length, threats: events.map(e => ({ type: e.eventType, severity: e.severity })) } });
  } catch (e) { next(e); }
});

router.post('/batch', validateBody(batchSchema), async (req, res, next) => {
  try {
    const { agentKey, requests } = req.body;
    const application = await findApplicationByKey(agentKey);
    if (!application) return next(new AppError('Application not found', 404));
    assertQuota(application.agentKeyHash || hashAgentKey(agentKey), requests.length);
    const events = await persistThreats(req, application, requests);
    res.status(200).json({ success: true, message: `Processed ${requests.length} requests — ${events.length} events` });
  } catch (e) { next(e); }
});

router.get('/health/:appKey', async (req, res, next) => {
  try {
    const application = await findApplicationByKey(req.params.appKey);
    if (!application) return res.status(404).json({ success: false, message: 'Not found' });
    const recentEvents = await SecurityEvent.countDocuments({ application: application._id, createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
    res.json({ success: true, data: { appName: application.name, eventsLast24h: recentEvents, lastSeenAt: application.lastSeenAt || null } });
  } catch (e) { next(e); }
});

router._tracker = tracker;
module.exports = router;
