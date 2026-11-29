const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isValidTimeZone, isValidDay, dayInZone } = require('../utils/day');

module.exports = async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token provided.' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ message: 'User not found.' });
    req.user = user;
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token.' });
  }

  try {
    await resolveRequestDay(req, res, next);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Sets req.today, the requesting user's current day. The app's time zone wins. Older app
// versions send only a date, and anything else falls back to the saved zone, then UTC.
async function resolveRequestDay(req, res, next) {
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
    return res.status(400).json({ message: 'date must be a valid YYYY-MM-DD day.' });
  }
  req.today = clientDay ?? dayInZone(req.user.timeZone || 'UTC');
  next();
}
