const mongoose = require('mongoose');
const SecurityEvent = require('../models/SecurityEvent');
const Application = require('../models/Application');
const logger = require('../config/logger');
const axios = require('axios');
const { notFound, ValidationError } = require('../utils/errors');

const EVENT_TYPES = ['sql_injection','xss','path_traversal','command_injection','brute_force','ddos','port_scan','malware','suspicious','anomaly'];
const CREATE_FIELDS = ['eventType','severity','source','payload','description','blocked','tags','mlScore'];
function pick(obj, allowed) { const out = {}; for (const k of allowed) if (obj && obj[k] !== undefined) out[k] = obj[k]; return out; }

const eventService = {
  async createEvent(organizationId, applicationId, eventData) {
    if (!applicationId) throw new ValidationError('applicationId is required');
    const app = await Application.findOne({ _id: applicationId, organization: organizationId });
    if (!app) throw notFound('Application');
    const fields = pick(eventData, CREATE_FIELDS);
    // Never trust client-supplied mlScore.
    delete fields.mlScore;
    const event = new SecurityEvent({ ...fields, organization: organizationId, application: app._id });
    await event.save();
    if (process.env.ENABLE_ML_DETECTION === 'true') {
      this.analyzeWithML(event).catch(err => logger.error(`ML analysis error: ${err.message}`));
    }
    logger.info(`Security event created: ${event._id}`);
    return event;
  },
  async analyzeWithML(event) {
    try {
      const mlEngineUrl = process.env.ML_ENGINE_URL || 'http://localhost:8000';
      const headers = {};
      if (process.env.ML_ENGINE_SHARED_SECRET) headers['X-Internal-Secret'] = process.env.ML_ENGINE_SHARED_SECRET;
      const response = await axios.post(`${mlEngineUrl.replace(/\/$/, '')}/api/classify`, {
        method: event.source?.method, path: event.source?.path,
        parameter: event.payload?.parameter, value: event.payload?.value, userAgent: event.source?.userAgent,
      }, { headers, timeout: 5000 });
      const d = response.data || {};
      if (typeof d.threat_score === 'number' && d.threat_score >= 0 && d.threat_score <= 1) {
        event.mlScore = d.threat_score;
        if (EVENT_TYPES.includes(d.attack_type)) event.eventType = d.attack_type;
        event.severity = this.calculateSeverity(d.threat_score);
        await event.save();
      }
      return event;
    } catch (error) {
      logger.error(`ML analysis error: ${error.message}`);
      return event;
    }
  },
  calculateSeverity(mlScore) {
    if (mlScore >= 0.9) return 'critical';
    if (mlScore >= 0.7) return 'high';
    if (mlScore >= 0.5) return 'medium';
    if (mlScore >= 0.3) return 'low';
    return 'info';
  },
  async getEvents(organizationId, filters = {}) {
    const orgId = new mongoose.Types.ObjectId(organizationId);
    const query = { organization: orgId };
    if (filters.applicationId) query.application = filters.applicationId;
    if (filters.severity) query.severity = filters.severity;
    if (filters.eventType) query.eventType = filters.eventType;
    if (filters.dateFrom || filters.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) query.createdAt.$gte = new Date(filters.dateFrom);
      if (filters.dateTo) query.createdAt.$lte = new Date(filters.dateTo);
    }
    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const skip = filters.skip !== undefined ? filters.skip : (page - 1) * limit;
    const events = await SecurityEvent.find(query).populate('application', 'name url').skip(skip).limit(limit).sort({ createdAt: -1 });
    const total = await SecurityEvent.countDocuments(query);
    return { data: events, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  },
  async getEventStats(organizationId) {
    const orgId = new mongoose.Types.ObjectId(organizationId);
    const stats = await SecurityEvent.aggregate([
      { $match: { organization: orgId } },
      { $facet: {
        bySeverity: [{ $group: { _id: '$severity', count: { $sum: 1 } } }],
        byType: [{ $group: { _id: '$eventType', count: { $sum: 1 } } }],
        total: [{ $count: 'count' }],
        blocked: [{ $match: { blocked: true } }, { $count: 'count' }],
      }},
    ]);
    const first = stats[0] || {};
    return { bySeverity: first.bySeverity || [], byType: first.byType || [], total: first.total?.[0]?.count || 0, blocked: first.blocked?.[0]?.count || 0 };
  },
};
module.exports = eventService;
