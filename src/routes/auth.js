const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { deleteAccount } = require('../services/accountDeletion');
const { copy } = require('../utils/uiContract.generated');
const { HttpError, route } = require('../utils/errors');
const validate = require('../utils/validate');

const router = express.Router();

function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '30d',
  });
}

// POST /api/auth/register
router.post('/register', route(async (req, res) => {
  if (!req.body.username || !req.body.password) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Username and password are required.');
  }
  const username = validate.newUsername(req.body.username);
  const password = validate.newPassword(req.body.password);

  // A race past this check hits the unique index, which maps to the same 409
  if (await User.exists({ username })) {
    throw new HttpError(409, 'USERNAME_TAKEN', 'Username is already taken.', 'username');
  }
  const user = await User.create({ username, password });
  res.status(201).json({ token: signToken(user._id), user: user.toSafeObject() });
}));

// POST /api/auth/login
router.post('/login', route(async (req, res) => {
  const { username, password } = validate.signInCredentials(req.body);
  const user = await User.findOne({ username }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
  }
  // Checked only after the password, so it tells strangers nothing
  if (user.suspendedAt && !user.deletingAt) throw authMiddleware.suspendedError();
  res.json({ token: signToken(user._id), user: user.toSafeObject() });
}));

// GET /api/auth/me — also renews the token, so people who keep using the app stay signed in
router.get('/me', authMiddleware, (req, res) => {
  res.set('X-Auth-Token', signToken(req.user._id));
  res.json(req.user.toSafeObject());
});

// PATCH /api/auth/me/display-name
router.patch('/me/display-name', authMiddleware, route(async (req, res) => {
  req.user.displayName = validate.displayName(req.body.displayName);
  await req.user.save();
  res.json(req.user.toSafeObject());
}));

// POST /api/auth/me/accept-terms — the community rules
router.post('/me/accept-terms', authMiddleware, route(async (req, res) => {
  if (!req.user.termsAcceptedAt) {
    req.user.termsAcceptedAt = new Date();
    await req.user.save();
  }
  res.json(req.user.toSafeObject());
}));

// DELETE /api/auth/me — permanently deletes the account. A wrong password is a 403, because
// a 401 would sign the app out.
router.delete('/me', authMiddleware.allowRestricted, route(async (req, res) => {
  const { password } = req.body ?? {};
  if (typeof password !== 'string' || !password) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Enter your password.', 'password');
  }
  const user = await User.findById(req.user._id).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw new HttpError(403, 'INVALID_PASSWORD', copy.incorrectPassword, 'password');
  }
  await deleteAccount(user);
  res.status(204).send();
}));

module.exports = router;
