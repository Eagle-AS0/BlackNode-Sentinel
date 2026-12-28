const { verifyToken } = require('../config/jwt');
const User = require('../models/User');
const logger = require('../config/logger');
const { AppError, unauthorized, forbidden } = require('../utils/errors');

/** Verifies the access token AND loads the current user from DB (role/isActive always fresh). */
const authMiddleware = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return next(unauthorized('No token provided'));
    let decoded;
    try { decoded = verifyToken(token); } catch { return next(unauthorized('Invalid or expired token')); }
    const userId = decoded.sub || decoded.id;
    if (!userId) return next(unauthorized('Invalid token'));
    const user = await User.findById(userId);
    if (!user || !user.isActive) return next(unauthorized('Account unavailable'));
    req.user = {
      id: user._id.toString(),
      email: user.email,
      username: user.username,
      role: user.role,
      organization: user.organization ? user.organization.toString() : null,
      isActive: user.isActive,
    };
    req.dbUser = user;
    next();
  } catch (error) {
    logger.error(`Auth middleware error: ${error.message}`);
    next(unauthorized('Invalid token'));
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden('Insufficient role'));
  next();
};

const errorHandler = (err, req, res, _next) => {
  let status = err.status || 500;
  let message = err.expose || status < 500 ? (err.message || 'Request failed') : 'Internal server error';
  if (err.name === 'ValidationError' && err.code === 'VALIDATION_ERROR') { status = 400; message = err.details ? `Validation failed: ${err.details}` : err.message; }
  else if (err.name === 'CastError') { status = 400; message = 'Invalid identifier'; }
  else if (err.code === 11000) { status = 409; message = 'Resource already exists'; }
  else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') { status = 401; message = 'Invalid or expired token'; }
  if (status >= 500) logger.error(`Unhandled error: ${err.stack || err.message}`);
  else logger.warn(`Request error ${status}: ${err.message}`);
  res.status(status).json({ success: false, message, ...(err.code && { code: err.code }), ...(err.details && status === 400 && { details: err.details }) });
};

const requestLogger = (req, res, next) => { logger.info(`${req.method} ${req.path} - ${req.ip}`); next(); };
module.exports = { authMiddleware, requireRole, errorHandler, requestLogger, AppError };
