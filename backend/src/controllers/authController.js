const authService = require('../services/authService');
const logger = require('../config/logger');
const { setRefreshCookie, clearRefreshCookie, readRefreshCookie } = require('../utils/cookies');

function sessionResponse(res, status, result, message) {
  setRefreshCookie(res, result.refreshToken);
  const { refreshToken: _rt, ...data } = result;
  return res.status(status).json({ success: true, message, data });
}
const authController = {
  async register(req, res, next) {
    try { return sessionResponse(res, 201, await authService.register(req.body), 'User registered successfully'); }
    catch (e) { logger.error(`Register error: ${e.message}`); next(e); }
  },
  async login(req, res, next) {
    try { return sessionResponse(res, 200, await authService.login(req.body.email, req.body.password, req.ip), 'Login successful'); }
    catch (e) { logger.error(`Login error: ${e.message}`); next(e); }
  },
  async refresh(req, res, next) {
    try { return sessionResponse(res, 200, await authService.refresh(readRefreshCookie(req) || req.body?.refreshToken), 'Session refreshed'); }
    catch (e) { next(e); }
  },
  async logout(req, res, next) {
    try { await authService.logout(readRefreshCookie(req) || req.body?.refreshToken); clearRefreshCookie(res); res.json({ success: true, message: 'Logged out' }); }
    catch (e) { next(e); }
  },
  async forgotPassword(req, res, next) {
    try {
      const { devToken } = await authService.forgotPassword(req.body.email);
      const data = { message: 'If an account exists for that email, a reset link has been sent.' };
      if (devToken && process.env.NODE_ENV !== 'production') data.devResetToken = devToken;
      res.json({ success: true, data });
    } catch (e) { next(e); }
  },
  async resetPassword(req, res, next) {
    try { await authService.resetPassword(req.body.token, req.body.password); res.json({ success: true, message: 'Password updated. Please log in again.' }); }
    catch (e) { next(e); }
  },
  async getProfile(req, res, next) {
    try {
      const user = await authService.getUser(req.user.id);
      const org = user.organization && typeof user.organization === 'object' ? user.organization : null;
      res.json({ success: true, data: {
        id: user._id, username: user.username, email: user.email, firstName: user.firstName,
        lastName: user.lastName, role: user.role,
        organization: org ? { id: org._id, name: org.name, settings: org.settings } : req.user.organization,
      }});
    } catch (e) { next(e); }
  },
};
module.exports = authController;
