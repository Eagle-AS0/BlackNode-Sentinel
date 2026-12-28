const { z } = require('zod');
const { ValidationError } = require('./errors');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id format');
const email = z.string().trim().toLowerCase().email('Invalid email format').max(254);
// Strong scalar string: rejects objects/arrays/operators by construction.
const plainString = (max = 2000) => z.string().max(max);

function formatZodError(err) {
  return err.issues.map(i => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
}
function validate(schema) {
  return (req, res, next) => {
    try {
      const target = schema._target || 'body';
      const parsed = schema.parse(req[target]);
      req[target] = parsed;
      next();
    } catch (err) {
      if (err instanceof z.ZodError) return next(new ValidationError('Validation failed', formatZodError(err)));
      next(err);
    }
  };
}
function validateBody(schema) { schema._target = 'body'; return validate(schema); }
function validateQuery(schema) { schema._target = 'query'; return validate(schema); }

function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const pageRaw = parseInt(query.page, 10);
  const limitRaw = parseInt(query.limit, 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  let limit = Number.isFinite(limitRaw) && limitRaw >= 1 ? limitRaw : defaultLimit;
  if (limit > maxLimit) limit = maxLimit;
  return { page, limit, skip: (page - 1) * limit };
}
function paginationMeta(total, { page, limit }) {
  return { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}
function assertObjectId(value, field = 'id') {
  if (!objectId.safeParse(value).success) throw new ValidationError(`Invalid ${field}`);
  return value;
}
module.exports = { z, objectId, email, plainString, validate, validateBody, validateQuery, parsePagination, paginationMeta, assertObjectId };
