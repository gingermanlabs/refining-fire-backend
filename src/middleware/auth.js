const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isValidTimeZone, isValidDay, dayInZone } = require('../utils/day');
const { HttpError, invalid } = require('../utils/errors');
const { copy } = require('../utils/uiContract.generated');

// The apps delete the saved sign-in on a 401, so it must mean the token is really unusable.
// A database failure is a 500.
const unauthenticated = message => new HttpError(401, 'UNAUTHENTICATED', message);

// A suspended account, or one whose deletion didn't finish, can do nothing but delete itself.
// These are 403s: a 401 would make the apps discard the sign-in they need for that.
function restriction(user) {
  if (user.deletingAt) {
    return new HttpError(403, 'ACCOUNT_DELETING', copy.accountDeletionUnfinished);
  }
  if (user.suspendedAt) return suspendedError();
  return null;
}

const suspendedError = () => new HttpError(
  403, 'ACCOUNT_SUSPENDED', copy.accountSuspended.replace('{email}', copy.supportEmail)
);

const authenticate = ({ allowRestricted }) => async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(unauthenticated('No token provided.'));
  }

  let userId;
  try {
    userId = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET).id;
  } catch {
    return next(unauthenticated('Invalid or expired token.'));
  }

  try {
    const user = await User.findById(userId);
    if (!user) return next(unauthenticated('User not found.'));
    const restricted = !allowRestricted && restriction(user);
    if (restricted) return next(restricted);
    req.user = user;
    await resolveRequestDay(req, next);
  } catch (err) {
    next(err.name === 'CastError' ? unauthenticated('Invalid or expired token.') : err);
  }
};

module.exports = authenticate({ allowRestricted: false });
// Only for deleting the account
module.exports.allowRestricted = authenticate({ allowRestricted: true });
module.exports.suspendedError = suspendedError;

// Sets req.today, the requesting user's current day. The app's time zone wins. Older app
// versions send only a date, and anything else falls back to the saved zone, then UTC.
async function resolveRequestDay(req, next) {
  const timeZone = req.get('X-Time-Zone');

  if (isValidTimeZone(timeZone)) {
    if (req.user.timeZone !== timeZone) {
      await User.updateOne({ _id: req.user._id }, { timeZone });
      req.user.timeZone = timeZone;
    }
    req.today = dayInZone(timeZone);
    return next();
  }

  const clientDay = req.query.date ?? req.body?.date;
  if (clientDay !== undefined && !isValidDay(clientDay)) {
    return next(invalid('date must be a valid YYYY-MM-DD day.', 'date'));
  }
  req.today = clientDay ?? dayInZone(req.user.timeZone || 'UTC');
  next();
}
