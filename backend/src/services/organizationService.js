const Organization = require('../models/Organization');
const User = require('../models/User');
const { notFound } = require('../utils/errors');
const { generateOpaqueToken, hashToken } = require('./detectionService');
const logger = require('../config/logger');

const organizationService = {
  async getOrganization(orgId) {
    const q = Organization.findById(orgId);
    const org = q && typeof q.select === 'function' ? await q.select('+apiKeyHash') : await q;
    if (!org) throw notFound('Organization');
    return org;
  },
  async getSettings(orgId) {
    const org = await this.getOrganization(orgId);
    return { id: org._id, name: org.name, description: org.description, website: org.website, settings: org.settings, hasApiKey: !!org.apiKeyHash };
  },
  async updateSettings(orgId, updates = {}) {
    const org = await this.getOrganization(orgId);
    const allowedTop = ['name','description','website'];
    for (const k of allowedTop) if (updates[k] !== undefined) org[k] = updates[k];
    if (updates.settings && typeof updates.settings === 'object') {
      const allowed = ['enableRealTimeAlerts','enableMLDetection','alertThreshold','eventRetentionDays'];
      for (const k of allowed) if (updates.settings[k] !== undefined) org.settings[k] = updates.settings[k];
    }
    await org.save();
    logger.info(`Organization settings updated: ${orgId}`);
    return this.getSettings(orgId);
  },
  async rotateApiKey(orgId) {
    const org = await this.getOrganization(orgId);
    const apiKey = `bn_org_${generateOpaqueToken(32)}`;
    org.apiKeyHash = hashToken(apiKey);
    await org.save();
    return { apiKey, message: 'Store this key now; it will not be shown again.' };
  },
  async listMembers(orgId) {
    const users = await User.find({ organization: orgId }).select('username email role isActive lastLogin createdAt');
    return users;
  },
};
module.exports = organizationService;
