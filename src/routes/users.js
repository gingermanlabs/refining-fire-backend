const express = require('express');
const multer = require('multer');
const { S3Client } = require('@aws-sdk/client-s3');
const multerS3 = require('multer-s3');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { memberDay } = require('../utils/day');
const { computeStreak } = require('../services/todoDays');
const { HttpError, invalid, notFound, route } = require('../utils/errors');
const { values } = require('../utils/uiContract.generated');

const router = express.Router();

// ── Avatar storage (R2 cloud bucket) ──────────────────────────────────────────

const s3 = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const storage = multerS3({
  s3,
  bucket: process.env.R2_BUCKET_NAME,
  contentType: multerS3.AUTO_CONTENT_TYPE,
  key: (req, _file, cb) => cb(null, `avatars/${req.user._id}.jpg`),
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

// ── Member streak (for any user — accessible to group members) ────────────────

// GET /api/users/:userId/streak
router.get('/:userId/streak', authMiddleware, route(async (req, res) => {
  const { userId } = req.params;
  const member = await User.findById(userId, { timeZone: 1 });
  if (!member) throw notFound('User not found.');

  const isSelf = String(member._id) === String(req.user._id);
  const today = isSelf ? req.today : memberDay(member, req.today);
  res.json(await computeStreak(member._id, today));
}));

module.exports = router;
