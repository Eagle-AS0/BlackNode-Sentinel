const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const { authMiddleware } = require('../middleware/auth');
const { z, objectId, validateBody } = require('../utils/validation');

router.use(authMiddleware);
const createSchema = z.object({
  applicationId: objectId,
  eventType: z.enum(['sql_injection','xss','path_traversal','command_injection','brute_force','ddos','port_scan','malware','suspicious','anomaly']),
  severity: z.enum(['critical','high','medium','low','info']).optional(),
  source: z.object({
    ip: z.string().max(100).optional(), method: z.string().max(20).optional(),
    path: z.string().max(1000).optional(), userAgent: z.string().max(500).optional(),
  }).strict().optional(),
  payload: z.object({
    parameter: z.string().max(200).optional(), value: z.string().max(2000).optional(),
    responseSnippet: z.string().max(500).optional(),
  }).strict().optional(),
  description: z.string().max(2000).optional(),
  blocked: z.boolean().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
}).strict();

router.post('/', validateBody(createSchema), eventController.create);
router.get('/', eventController.getEvents);
router.get('/stats/overview', eventController.getStats);
module.exports = router;
