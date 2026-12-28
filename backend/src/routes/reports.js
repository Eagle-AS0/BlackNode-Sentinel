const express = require('express');
const router = express.Router();
const eventService = require('../services/eventService');
const SecurityEvent = require('../models/SecurityEvent');
const Application = require('../models/Application');
const { authMiddleware } = require('../middleware/auth');
const { parsePagination } = require('../utils/validation');

router.use(authMiddleware);
router.get('/summary', async (req, res, next) => {
  try {
    const [stats, appCount] = await Promise.all([
      eventService.getEventStats(req.user.organization),
      Application.countDocuments({ organization: req.user.organization }),
    ]);
    res.json({ success: true, data: { applications: appCount, ...stats, generatedAt: new Date().toISOString() } });
  } catch (e) { next(e); }
});
router.get('/export.csv', async (req, res, next) => {
  try {
    const { limit } = parsePagination(req.query, { defaultLimit: 1000, maxLimit: 1000 });
    const events = await SecurityEvent.find({ organization: req.user.organization }).sort({ createdAt: -1 }).limit(limit).lean();
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['id','createdAt','eventType','severity','blocked','ip','path','description'].join(',')];
    for (const e of events) rows.push([e._id, e.createdAt?.toISOString(), e.eventType, e.severity, e.blocked, e.source?.ip, e.source?.path, e.description].map(esc).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="blacknode-events.csv"');
    res.send(rows.join('\n'));
  } catch (e) { next(e); }
});
module.exports = router;
