const KNOWN_PLACEHOLDERS = new Set([
  'change_me_to_a_random_64_char_string', 'change-me-in-production',
  'dev_secret_change_in_prod', 'your_secure_random_secret_here',
  'your_random_secret_key_min_32_chars', '***', '',
]);
const isProduction = () => process.env.NODE_ENV === 'production';

function validateEnv() {
  const problems = [];
  const secret = process.env.JWT_SECRET || '';
  if (isProduction()) {
    if (!secret || KNOWN_PLACEHOLDERS.has(secret)) problems.push('JWT_SECRET must be set to a strong secret in production');
    else if (secret.length < 32) problems.push('JWT_SECRET must be at least 32 characters in production');
    if (!process.env.MONGODB_URI) problems.push('MONGODB_URI must be set in production');
    const cors = process.env.CORS_ORIGIN || '';
    if (!cors) problems.push('CORS_ORIGIN must be set in production');
    else if (cors.split(',').map(s => s.trim()).includes('*')) problems.push('CORS_ORIGIN must not contain * in production');
  } else if (!secret) {
    problems.push('JWT_SECRET is not set (required to issue tokens; set a dev secret, e.g. in backend/.env.local)');
  }
  if (problems.length) {
    const err = new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
    err.code = 'INVALID_ENV';
    throw err;
  }
  return true;
}
function jwtSecret() {
  const s = process.env.JWT_SECRET || '';
  if (!s || KNOWN_PLACEHOLDERS.has(s)) {
    if (isProduction()) throw new Error('JWT_SECRET is missing or a known placeholder; aborting');
  }
  return s;
}
module.exports = { validateEnv, jwtSecret, isProduction, KNOWN_PLACEHOLDERS };
