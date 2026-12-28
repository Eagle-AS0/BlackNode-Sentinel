class AppError extends Error {
  constructor(message, status = 500, code = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.expose = status < 500;
  }
}
class ValidationError extends AppError {
  constructor(message = 'Validation failed', details = undefined) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}
const notFound = (what = 'Resource') => new AppError(`${what} not found`, 404, 'NOT_FOUND');
const unauthorized = (m = 'Unauthorized') => new AppError(m, 401, 'UNAUTHORIZED');
const forbidden = (m = 'Forbidden') => new AppError(m, 403, 'FORBIDDEN');
module.exports = { AppError, ValidationError, notFound, unauthorized, forbidden };
