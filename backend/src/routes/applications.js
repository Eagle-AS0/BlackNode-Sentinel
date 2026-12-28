const express = require('express');
const router = express.Router();
const applicationController = require('../controllers/applicationController');
const { authMiddleware } = require('../middleware/auth');
const { z, validateBody, assertObjectId } = require('../utils/validation');

router.use(authMiddleware);
router.param('id', (req, res, next) => { try { assertObjectId(req.params.id, 'application id'); next(); } catch (e) { next(e); } });
const urlField = z.string().url().max(500).refine(u => { try { return ['http:', 'https:'].includes(new URL(u).protocol); } catch { return false; } }, 'URL must be http(s)').optional();
const appFields = {
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
  url: urlField,
  language: z.enum(['javascript','python','java','php','go','other']).optional(),
  framework: z.string().trim().max(80).optional(),
  environment: z.enum(['development','staging','production']).optional(),
  status: z.enum(['active','inactive','archived']).optional(),
  isMonitoring: z.boolean().optional(),
};
const createSchema = z.object(appFields).strict();
const updateSchema = z.object({ ...appFields, name: appFields.name.optional(), threatLevel: z.enum(['critical','high','medium','low','none']).optional() }).strict().refine(o => Object.keys(o).length > 0, 'No updatable fields provided');

router.post('/', validateBody(createSchema), applicationController.create);
router.get('/', applicationController.getAll);
router.get('/:id', applicationController.getOne);
router.put('/:id', validateBody(updateSchema), applicationController.update);
router.delete('/:id', applicationController.delete);
router.post('/:id/rotate-agent-key', applicationController.rotateKey);
router.post('/:id/revoke-agent-key', applicationController.revokeKey);
module.exports = router;
