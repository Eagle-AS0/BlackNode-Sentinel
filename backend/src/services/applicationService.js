const Application = require('../models/Application');
const logger = require('../config/logger');
const { notFound } = require('../utils/errors');
const { generateAgentKey, hashAgentKey } = require('./detectionService');

const CREATE_FIELDS = ['name','description','url','language','framework','environment','status','isMonitoring'];
const UPDATE_FIELDS = ['name','description','url','language','framework','environment','status','isMonitoring','threatLevel'];
function pick(obj, allowed) { const out = {}; for (const k of allowed) if (obj && obj[k] !== undefined) out[k] = obj[k]; return out; }
function present(app, plaintextKey) {
  const o = typeof app.toObject === 'function' ? app.toObject() : { ...app };
  delete o.agentKeyHash; delete o.agentKey;
  if (plaintextKey) o.agentKey = plaintextKey;
  o.agentKeyMasked = 'bn_••••••••';
  return o;
}
async function findOwned(organizationId, appId) {
  const app = await Application.findOne({ _id: appId, organization: organizationId });
  if (!app) throw notFound('Application');
  return app;
}
const applicationService = {
  async createApplication(organizationId, appData) {
    const agentKey = generateAgentKey();
    const application = new Application({ ...pick(appData, CREATE_FIELDS), organization: organizationId, agentKeyHash: hashAgentKey(agentKey) });
    await application.save();
    logger.info(`Application created: ${application._id}`);
    return present(application, agentKey);
  },
  async getApplications(organizationId, { page = 1, limit = 20, skip = 0 } = {}) {
    const query = { organization: organizationId };
    const apps = await Application.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
    const total = await Application.countDocuments(query);
    return { data: apps.map(a => present(a)), pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  },
  async getApplication(organizationId, appId) { return present(await findOwned(organizationId, appId)); },
  async updateApplication(organizationId, appId, updateData) {
    const app = await findOwned(organizationId, appId);
    Object.assign(app, pick(updateData, UPDATE_FIELDS));
    await app.save();
    logger.info(`Application updated: ${appId}`);
    return present(app);
  },
  async deleteApplication(organizationId, appId) {
    const app = await findOwned(organizationId, appId);
    await app.deleteOne();
    logger.info(`Application deleted: ${appId}`);
    return app;
  },
  async rotateAgentKey(organizationId, appId) {
    const app = await findOwned(organizationId, appId);
    const agentKey = generateAgentKey();
    app.agentKeyHash = hashAgentKey(agentKey);
    await app.save();
    return { ...present(app, agentKey), agentKey };
  },
  async revokeAgentKey(organizationId, appId) {
    const app = await findOwned(organizationId, appId);
    app.agentKeyHash = hashAgentKey(`revoked:${Date.now()}:${app._id}`);
    app.status = 'inactive'; app.isMonitoring = false;
    await app.save();
    return present(app);
  },
  findOwned,
  present,
};
module.exports = applicationService;
