const express = require('express');
const multer = require('multer');
const multerS3 = require('multer-s3');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const validate = require('../utils/validate');
const { fileReport, sharesGroup } = require('../services/moderation');
const { s3, avatarKey } = require('../utils/storage');
const { memberDay } = require('../utils/day');
const { computeStreak } = require('../services/todoDays');
const { HttpError, invalid, notFound, route } = require('../utils/errors');
const { values } = require('../utils/uiContract.generated');

const router = express.Router();

// ── Avatar storage (R2 cloud bucket) ──────────────────────────────────────────

const storage = multerS3({
  s3,
  bucket: process.env.R2_BUCKET_NAME,
  contentType: multerS3.AUTO_CONTENT_TYPE,
  key: (req, _file, cb) => cb(null, avatarKey(req.user._id)),
});

const upload = multer({
  storage,
  limits: { fileSize: values.avatarMaxBytes },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new HttpError(415, 'UNSUPPORTED_FILE_TYPE', 'Only image files are allowed.'));
  },
});

// PUT /api/users/me/avatar
router.put('/me/avatar', authMiddleware, upload.single('avatar'), route(async (req, res) => {
  if (!req.file) throw invalid('No file uploaded.', 'avatar');
  req.user.avatarURL = `${process.env.R2_PUBLIC_URL}/avatars/${req.user._id}.jpg`;
  await req.user.save();
  res.json(req.user.toSafeObject());
}));

// ── Blocking and reporting ────────────────────────────────────────────────────

// Someone other than the requester, or a 404
async function otherUser(req) {
  if (req.params.userId === String(req.user._id)) throw invalid("You can't do that to yourself.", 'userId');
  const user = await User.findById(req.params.userId);
  if (!user) throw notFound('User not found.');
  return user;
}

// GET /api/users/me/blocks — usernames only, so a blocked person's name and photo stay hidden
router.get('/me/blocks', authMiddleware, route(async (req, res) => {
  const blocked = await User.find({ _id: { $in: req.user.blockedUserIds } }, { username: 1 })
    .sort({ username: 1 });
  res.json(blocked.map(user => ({ _id: user._id, username: user.username })));
}));

// POST /api/users/:userId/block
router.post('/:userId/block', authMiddleware, route(async (req, res) => {
  const target = await otherUser(req);
  if (!(await sharesGroup(req.user._id, target._id))) throw notFound('User not found.');
  await User.updateOne({ _id: req.user._id }, { $addToSet: { blockedUserIds: target._id } });
  res.status(204).send();
}));

// DELETE /api/users/:userId/block — works even if they no longer share a group
router.delete('/:userId/block', authMiddleware, route(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { blockedUserIds: req.params.userId } });
  res.status(204).send();
}));

// POST /api/users/:userId/report
router.post('/:userId/report', authMiddleware, route(async (req, res) => {
  const details = validate.reportDetails(req.body.details);
  const target = await otherUser(req);
  const { reason, prayerRequestId } = req.body;
  await fileReport(req.user, target, { reason, details, prayerRequestId });
  res.status(204).send();
}));

// ── Member streak (for yourself and people who share a group with you) ────────

// GET /api/users/:userId/streak
router.get('/:userId/streak', authMiddleware, route(async (req, res) => {
  const { userId } = req.params;
  const member = await User.findById(userId, { timeZone: 1 });
  if (!member) throw notFound('User not found.');

  const isSelf = String(member._id) === String(req.user._id);
  if (!isSelf && !(await sharesGroup(req.user._id, member._id))) throw notFound('User not found.');
  const today = isSelf ? req.today : memberDay(member, req.today);
  res.json(await computeStreak(member._id, today));
}));

module.exports = router;
