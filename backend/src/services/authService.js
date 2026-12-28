const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const Organization = require('../models/Organization');
const RefreshSession = require('../models/RefreshSession');
const { generateToken } = require('../config/jwt');
const logger = require('../config/logger');
const { AppError, ValidationError, unauthorized } = require('../utils/errors');
const { generateOpaqueToken, hashToken } = require('./detectionService');

const BCRYPT_ROUNDS = 12;
let _dummyHash = null;
function dummyHash() { if (!_dummyHash) _dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), BCRYPT_ROUNDS); return _dummyHash; }

// Login throttling (in-process; documented: multi-replica deployments need Redis-backed store).
const loginAttempts = new Map();
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
function throttleKey(email, ip) { return `${String(email).toLowerCase()}|${ip || 'unknown'}`; }
function assertNotLocked(email, ip) {
  const e = loginAttempts.get(throttleKey(email, ip));
  if (e && e.lockedUntil && Date.now() < e.lockedUntil) throw new AppError('Too many failed login attempts. Try again later.', 429, 'LOGIN_LOCKED');
  if (loginAttempts.size > 10000) loginAttempts.clear();
}
function recordFailure(email, ip) {
  const k = throttleKey(email, ip);
  const e = loginAttempts.get(k) || { failures: 0, lockedUntil: 0 };
  e.failures += 1;
  if (e.failures >= LOGIN_MAX_FAILURES) { e.lockedUntil = Date.now() + LOGIN_LOCK_MS; e.failures = 0; }
  loginAttempts.set(k, e);
}
function recordSuccess(email, ip) { loginAttempts.delete(throttleKey(email, ip)); }

function validatePasswordStrength(password, { email, username } = {}) {
  if (typeof password !== 'string' || password.length < 12) throw new ValidationError('Password must be at least 12 characters');
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) throw new ValidationError('Password must contain letters and numbers');
  const lower = password.toLowerCase();
  if (email && lower.includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length >= 4) throw new ValidationError('Password must not contain your email name');
  if (username && lower.includes(username.toLowerCase()) && username.length >= 4) throw new ValidationError('Password must not contain your username');
  if (/^(password|letmein|qwerty|admin123)/i.test(password)) throw new ValidationError('Password is too common');
}

async function issueSession(user) {
  const accessToken = generateToken({ sub: user._id.toString(), id: user._id.toString(), email: user.email, role: user.role, organization: user.organization ? user.organization.toString() : null });
  const refreshToken = generateOpaqueToken(48);
  const days = parseInt(process.env.REFRESH_TOKEN_DAYS || '30', 10);
  await RefreshSession.create({
    user: user._id, tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
  });
  return { accessToken, refreshToken };
}
function publicUser(user) {
  return { id: user._id, username: user.username, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, organization: user.organization };
}

const authService = {
  validatePasswordStrength,
  async register(userData) {
    const { username, email, password, firstName, lastName } = userData;
    validatePasswordStrength(password, { email, username });
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) throw new AppError('User already exists', 409, 'USER_EXISTS');
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = new User({ username, email, password: hashedPassword, firstName, lastName });
    await user.save();
    try {
      const org = new Organization({ name: `${username}'s Organization`, owner: user._id });
      await org.save();
      user.organization = org._id;
      await user.save();
    } catch (err) {
      // Compensate: never leave an orphan user without an organization.
      try { await User.findByIdAndDelete(user._id); } catch (cleanupErr) { logger.error(`Register compensation failed: ${cleanupErr.message}`); }
      throw err;
    }
    const { accessToken, refreshToken } = await issueSession(user);
    logger.info(`User registered: ${email}`);
    return { user: publicUser(user), token: accessToken, accessToken, refreshToken };
  },

  async login(email, password, ip) {
    assertNotLocked(email, ip);
    const q = User.findOne({ email });
    const user = q && typeof q.select === 'function' ? await q.select('+password') : await q;
    const hashForCompare = user ? user.password : dummyHash();
    let ok = false;
    try { ok = typeof password === 'string' && await bcrypt.compare(password, hashForCompare); } catch { ok = false; }
    if (!user || !ok) { recordFailure(email, ip); throw unauthorized('Invalid credentials'); }
    if (!user.isActive) throw unauthorized('Account unavailable');
    recordSuccess(email, ip);
    user.lastLogin = new Date();
    await user.save();
    const { accessToken, refreshToken } = await issueSession(user);
    logger.info(`User logged in: ${email}`);
    return { user: publicUser(user), token: accessToken, accessToken, refreshToken };
  },

  async refresh(presentedToken) {
    if (!presentedToken) throw unauthorized('No refresh token');
    const session = await RefreshSession.findOne({ tokenHash: hashToken(presentedToken) });
    if (!session) throw unauthorized('Invalid refresh token');
    if (session.revokedAt) {
      await RefreshSession.updateMany({ user: session.user, revokedAt: null }, { revokedAt: new Date() });
      throw unauthorized('Refresh token reuse detected; session revoked');
    }
    if (session.expiresAt && session.expiresAt < new Date()) throw unauthorized('Refresh token expired');
    const user = await User.findById(session.user);
    if (!user || !user.isActive) throw unauthorized('Account unavailable');
    const { accessToken, refreshToken } = await issueSession(user);
    session.revokedAt = new Date();
    session.replacedByHash = hashToken(refreshToken);
    await session.save();
    return { user: publicUser(user), token: accessToken, accessToken, refreshToken };
  },

  async logout(presentedToken) {
    if (!presentedToken) return;
    const session = await RefreshSession.findOne({ tokenHash: hashToken(presentedToken) });
    if (session && !session.revokedAt) { session.revokedAt = new Date(); await session.save(); }
  },

  async forgotPassword(email) {
    const q = User.findOne({ email });
    const user = q && typeof q.select === 'function' ? await q.select('+passwordResetTokenHash +passwordResetExpires') : await q;
    if (!user) return { devToken: null };
    const token = generateOpaqueToken(32);
    user.passwordResetTokenHash = hashToken(token);
    user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    if (process.env.NODE_ENV === 'production') {
      logger.warn('Password reset requested but SMTP is not configured; token generated and stored hashed only.');
      return { devToken: null };
    }
    return { devToken: token };
  },

  async resetPassword(token, newPassword) {
    if (!token) throw new ValidationError('Reset token is required');
    validatePasswordStrength(newPassword, {});
    const q = User.findOne({ passwordResetTokenHash: hashToken(token) });
    const user = q && typeof q.select === 'function' ? await q.select('+passwordResetTokenHash +passwordResetExpires +password') : await q;
    if (!user || !user.passwordResetExpires || user.passwordResetExpires < new Date()) throw unauthorized('Invalid or expired reset token');
    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
    await RefreshSession.updateMany({ user: user._id, revokedAt: null }, { revokedAt: new Date() });
    return { user: publicUser(user) };
  },

  async getUser(userId) {
    const q = User.findById(userId);
    const user = q && typeof q.populate === 'function' ? await q.populate('organization') : await q;
    if (!user) throw new AppError('User not found', 404);
    return user;
  },
  _loginAttempts: loginAttempts,
  _resetLoginThrottle() { loginAttempts.clear(); },
  _issueSession: issueSession,
};
module.exports = authService;
