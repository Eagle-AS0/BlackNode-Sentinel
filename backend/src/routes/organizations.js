const express = require('express');
const router = express.Router();
const organizationController = require('../controllers/organizationController');
const { authMiddleware } = require('../middleware/auth');
const { z, validateBody } = require('../utils/validation');

router.use(authMiddleware);
const settingsSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  website: z.string().url().max(300).optional().or(z.literal('')),
  settings: z.object({
    enableRealTimeAlerts: z.boolean().optional(),
    enableMLDetection: z.boolean().optional(),
    alertThreshold: z.number().min(0).max(1).optional(),
    eventRetentionDays: z.number().int().min(1).max(3650).optional(),
  }).strict().optional(),
}).strict();
router.get('/settings', organizationController.getSettings);
router.put('/settings', validateBody(settingsSchema), organizationController.updateSettings);
router.post('/api-key/rotate', organizationController.rotateApiKey);
router.get('/members', organizationController.listMembers);
module.exports = router;
