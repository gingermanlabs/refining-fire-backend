// Every error response is { message, code, field? } with string values only: released iOS apps
// decode it as [String: String]. `message` is always safe to show to a user.
const multer = require('multer');

const SERVER_MESSAGE = 'Something went wrong on our end. Please try again.';

class HttpError extends Error {
  constructor(status, code, message, field) {
    super(message);
    this.name = 'HttpError';
    Object.assign(this, { status, code, field });
  }
}

const invalid = (message, field) => new HttpError(400, 'VALIDATION_ERROR', message, field);
const notFound = message => new HttpError(404, 'NOT_FOUND', message);
const forbidden = message => new HttpError(403, 'FORBIDDEN', message);

// Express 4 does not catch rejected promises, so async routes are wrapped
const route = handler => (req, res, next) => handler(req, res, next).catch(next);

// Turns anything thrown into a safe HttpError. Raw library and database text is never passed on.
function toHttpError(err) {
  if (err instanceof HttpError) return err;

  if (err.type === 'entity.parse.failed') {
    return new HttpError(400, 'MALFORMED_REQUEST', "The request couldn't be read.");
  }
  if (err.type === 'entity.too.large') {
    return new HttpError(413, 'PAYLOAD_TOO_LARGE', "That's too much to send at once.");
  }
  if (err instanceof multer.MulterError) {
    return err.code === 'LIMIT_FILE_SIZE'
      ? new HttpError(413, 'FILE_TOO_LARGE', 'Photo must be 5 MB or smaller.')
      : new HttpError(400, 'MALFORMED_REQUEST', "That upload couldn't be read.");
  }
  if (err.name === 'ValidationError') return invalid("Some of that information isn't valid.");
  if (err.name === 'CastError') {
    return err.path === '_id'
      ? notFound('This item no longer exists.')
      : invalid("Some of that information isn't valid.");
  }
  if (err.code === 11000 && err.keyPattern?.username) {
    return new HttpError(409, 'USERNAME_TAKEN', 'Username is already taken.', 'username');
  }
  const status = err.status || err.statusCode;
  if (status >= 400 && status < 500) {
    return new HttpError(status, 'MALFORMED_REQUEST', "The request couldn't be processed.");
  }
  return new HttpError(500, 'SERVER_ERROR', SERVER_MESSAGE);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  const error = toHttpError(err);

  // Never log the error object or its message: they can contain passwords or other submitted text
  const path = req.originalUrl.split('?')[0];
  console.error(`[error] ${req.method} ${path} ${error.status} ${err.name}${err.code ? ` ${err.code}` : ''}`);
  if (error.status === 500 && err.stack) {
    console.error(err.stack.split('\n').filter(line => /^\s+at /.test(line)).join('\n'));
  }

  if (res.headersSent) return res.end();
  const body = { message: error.message, code: error.code };
  if (error.field) body.field = error.field;
  res.status(error.status).json(body);
}

module.exports = { HttpError, invalid, notFound, forbidden, route, errorHandler };
