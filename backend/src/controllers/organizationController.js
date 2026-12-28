const organizationService = require('../services/organizationService');
const organizationController = {
  async getSettings(req, res, next) { try { res.json({ success: true, data: await organizationService.getSettings(req.user.organization) }); } catch (e) { next(e); } },
  async updateSettings(req, res, next) { try { res.json({ success: true, data: await organizationService.updateSettings(req.user.organization, req.body) }); } catch (e) { next(e); } },
  async rotateApiKey(req, res, next) { try { res.json({ success: true, data: await organizationService.rotateApiKey(req.user.organization) }); } catch (e) { next(e); } },
  async listMembers(req, res, next) { try { res.json({ success: true, data: await organizationService.listMembers(req.user.organization) }); } catch (e) { next(e); } },
};
module.exports = organizationController;
