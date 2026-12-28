const { isProduction } = require('../config/env');
const REFRESH_COOKIE = 'bn_refresh';
function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: parseInt(process.env.REFRESH_TOKEN_DAYS || '30', 10) * 24 * 60 * 60 * 1000,
  };
}
function setRefreshCookie(res, token) { res.cookie(REFRESH_COOKIE, token, refreshCookieOptions()); }
function clearRefreshCookie(res) { res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined }); }
function readRefreshCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === REFRESH_COOKIE) return decodeURIComponent(v || '');
  }
  return null;
}
module.exports = { REFRESH_COOKIE, setRefreshCookie, clearRefreshCookie, readRefreshCookie, refreshCookieOptions };
