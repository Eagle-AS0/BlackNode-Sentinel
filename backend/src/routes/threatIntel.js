const express = require('express');
const router = express.Router();
const threatIntel = require('../services/threatIntelService');
const { authMiddleware } = require('../middleware/auth');
const { AppError } = require('../utils/errors');

router.use(authMiddleware);
router.get('/cves', async (req, res, next) => { try { res.json({ success: true, data: await threatIntel.fetchCVEs() }); } catch (e) { next(e); } });
router.get('/pulses', async (req, res, next) => { try { res.json({ success: true, data: await threatIntel.fetchPulses() }); } catch (e) { next(e); } });
router.get('/geo/:ip', async (req, res, next) => {
  try {
    const ip = req.params.ip;
    if (!/^[0-9a-fA-F.:]+$/.test(ip)) throw new AppError('Invalid IP address', 400);
    res.json({ success: true, data: await threatIntel.getGeoIP(ip) });
  } catch (e) { next(e); }
});
router.get('/feed', async (req, res, next) => { try { res.json({ success: true, data: await threatIntel.getCombinedFeed() }); } catch (e) { next(e); } });
module.exports = router;
