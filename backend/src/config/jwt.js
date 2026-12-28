const jwt = require('jsonwebtoken');
const { jwtSecret } = require('./env');

const accessExpiresIn = () => process.env.ACCESS_TOKEN_EXPIRE || process.env.JWT_EXPIRE_SHORT || '15m';
function generateToken(payload, expiresIn = accessExpiresIn()) {
  return jwt.sign(payload, jwtSecret(), { expiresIn });
}
function verifyToken(token) {
  return jwt.verify(token, jwtSecret());
}
function decodeToken(token) {
  try { return jwt.decode(token); } catch { return null; }
}
module.exports = { generateToken, verifyToken, decodeToken };
