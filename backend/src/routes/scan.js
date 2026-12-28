const express = require('express');
const router = express.Router();
const scannerService = require('../services/scannerService');
const Application = require('../models/Application');
const SecurityEvent = require('../models/SecurityEvent');
const logger = require('../config/logger');
const { authMiddleware } = require('../middleware/auth');
const { assertObjectId } = require('../utils/validation');
const { notFound } = require('../utils/errors');

router.use(authMiddleware);
router.post('/:appId', async (req, res, next) => {
  try {
    assertObjectId(req.params.appId, 'application id');
    const app = await Application.findOne({ _id: req.params.appId, organization: req.user.organization });
    if (!app) throw notFound('Application');
    if (!app.url) return res.status(400).json({ success: false, message: 'Application has no URL to scan' });
    logger.info(`Scan started for ${app.name} (${app.url}) by user ${req.user.id}`);
    const scanResults = await scannerService.scanApplication(app);
    const savedEvents = [];
    for (const finding of scanResults.findings) {
      try {
        const event = await SecurityEvent.create({
          application: app._id, organization: req.user.organization,
          eventType: finding.eventType, severity: finding.severity,
          source: finding.source, payload: finding.payload,
          description: finding.description, blocked: finding.blocked,
          metadata: { scannerVersion: '1.0', threatScore: finding.threatScore, confidence: finding.confidence },
        });
        savedEvents.push(event);
      } catch (err) { logger.error(`Failed to save scan event: ${err.message}`); }
    }
    if (req.app.get('io')) req.app.get('io').to(`org:${req.user.organization}`).emit('security-event', { type: 'scan-complete', applicationId: app._id, threatsFound: scanResults.threatsFound });
    logger.info(`Scan complete: ${scanResults.threatsFound} threats, ${savedEvents.length} events saved`);
    res.json({ success: true, message: `Scan complete — ${scanResults.threatsFound} threats found`, data: scanResults });
  } catch (e) { next(e); }
});
module.exports = router;
