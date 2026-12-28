const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middleware/auth');
const { z, email, validateBody } = require('../utils/validation');

const registerSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9_.-]{3,50}$/, 'Username must be 3-50 chars (letters, numbers, _ . -)'),
  email,
  password: z.string().min(12).max(128),
  firstName: z.string().trim().max(50).optional(),
  lastName: z.string().trim().max(50).optional(),
}).strict();
const loginSchema = z.object({ email, password: z.string().min(1).max(128) }).strict();
const forgotSchema = z.object({ email }).strict();
const resetSchema = z.object({ token: z.string().min(10).max(200), password: z.string().min(12).max(128) }).strict();
const refreshSchema = z.object({ refreshToken: z.string().max(500).optional() }).strict().optional();
const emptyBody = z.object({}).strict().optional();

router.post('/register', validateBody(registerSchema), authController.register);
router.post('/login', validateBody(loginSchema), authController.login);
router.post('/refresh', validateBody(refreshSchema), authController.refresh);
router.post('/logout', validateBody(emptyBody), authController.logout);
router.post('/forgot-password', validateBody(forgotSchema), authController.forgotPassword);
router.post('/reset-password', validateBody(resetSchema), authController.resetPassword);
router.get('/profile', authMiddleware, authController.getProfile);
module.exports = router;
