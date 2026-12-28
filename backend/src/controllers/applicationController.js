const applicationService = require('../services/applicationService');
const { parsePagination } = require('../utils/validation');
const applicationController = {
  async create(req, res, next) { try { const app = await applicationService.createApplication(req.user.organization, req.body); res.status(201).json({ success: true, message: 'Application created successfully', data: app }); } catch (e) { next(e); } },
  async getAll(req, res, next) { try { const p = parsePagination(req.query, { defaultLimit: 20 }); const r = await applicationService.getApplications(req.user.organization, p); res.json({ success: true, data: r.data, pagination: r.pagination }); } catch (e) { next(e); } },
  async getOne(req, res, next) { try { res.json({ success: true, data: await applicationService.getApplication(req.user.organization, req.params.id) }); } catch (e) { next(e); } },
  async update(req, res, next) { try { res.json({ success: true, message: 'Application updated successfully', data: await applicationService.updateApplication(req.user.organization, req.params.id, req.body) }); } catch (e) { next(e); } },
  async delete(req, res, next) { try { await applicationService.deleteApplication(req.user.organization, req.params.id); res.json({ success: true, message: 'Application deleted successfully' }); } catch (e) { next(e); } },
  async rotateKey(req, res, next) { try { const r = await applicationService.rotateAgentKey(req.user.organization, req.params.id); res.json({ success: true, message: 'Agent key rotated. Store it now; it will not be shown again.', data: r }); } catch (e) { next(e); } },
  async revokeKey(req, res, next) { try { const r = await applicationService.revokeAgentKey(req.user.organization, req.params.id); res.json({ success: true, message: 'Agent key revoked', data: r }); } catch (e) { next(e); } },
};
module.exports = applicationController;
