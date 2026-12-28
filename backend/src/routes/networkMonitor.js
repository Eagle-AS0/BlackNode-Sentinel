const express = require('express');
const router = express.Router();
const networkMonitor = require('../services/networkMonitorService');
const Application = require('../models/Application');
const { authMiddleware } = require('../middleware/auth');
const { assertObjectId } = require('../utils/validation');
const { notFound, AppError } = require('../utils/errors');

router.use(authMiddleware);
async function ownedApp(req, appId) {
  assertObjectId(appId, 'application id');
  const app = await Application.findOne({ _id: appId, organization: req.user.organization });
  if (!app) throw notFound('Application');
  return app;
}
function domainOf(app) {
  const url = app.url || '';
  const domain = url.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  if (!domain) throw new AppError('No valid URL for this application', 400);
  return domain;
}
// All network checks are scoped to applications the caller's organization owns.
// Arbitrary-host scanning endpoints were removed (SSRF/abuse risk).
router.get('/scan/:appId', async (req, res, next) => {
  try { const app = await ownedApp(req, req.params.appId); res.json({ success: true, data: await networkMonitor.fullScan(domainOf(app)) }); } catch (e) { next(e); }
});
router.get('/dns/:appId', async (req, res, next) => {
  try { const app = await ownedApp(req, req.params.appId); res.json({ success: true, data: await networkMonitor.dnsLookup(domainOf(app)) }); } catch (e) { next(e); }
});
router.get('/ssl/:appId', async (req, res, next) => {
  try { const app = await ownedApp(req, req.params.appId); res.json({ success: true, data: await networkMonitor.sslCheck(domainOf(app)) }); } catch (e) { next(e); }
});
router.get('/ports/:appId', async (req, res, next) => {
  try { const app = await ownedApp(req, req.params.appId); res.json({ success: true, data: await networkMonitor.portScan(domainOf(app)) }); } catch (e) { next(e); }
});
module.exports = router;
