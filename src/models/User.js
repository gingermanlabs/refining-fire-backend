const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { copy } = require('../utils/uiContract.generated');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    minlength: 3,
    maxlength: 30,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
    select: false,
  },
  displayName: {
    type: String,
    default: '',
    trim: true,
    maxlength: 50,
  },
  avatarURL: {
    type: String,
    default: null,
  },
  groupIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group',
  }],
  timeZone: {
    type: String,
    default: null, // last IANA zone reported by the user's app
  },
  blockedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  termsAcceptedAt: { type: Date, default: null },
  suspendedAt: { type: Date, default: null }, // set by the app owner (see MODERATION.md)
  deletingAt: { type: Date, default: null },
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// For the user themselves. Anyone else gets publicUser() below.
userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  obj.acceptedTerms = Boolean(obj.termsAcceptedAt);
  delete obj.password;
  delete obj.timeZone; // reveals location
  delete obj.blockedUserIds;
  delete obj.termsAcceptedAt;
  delete obj.suspendedAt;
  delete obj.deletingAt;
  obj.id = obj._id;
  return obj;
};

// What `viewer` may see of a member. Names and photos of people the viewer blocked, and of
// suspended accounts, are hidden here so that every app version hides them too.
userSchema.statics.publicUser = function (user, viewer) {
  const isSelf = String(user._id) === String(viewer._id);
  const isBlocked = (viewer.blockedUserIds ?? []).some(id => String(id) === String(user._id));
  let { displayName, avatarURL } = user;
  if (!isSelf && user.suspendedAt) [displayName, avatarURL] = [copy.suspendedMemberName, null];
  else if (isBlocked) [displayName, avatarURL] = [copy.blockedMemberName, null];
  return {
    _id: user._id,
    id: user._id,
    username: user.username,
    displayName,
    avatarURL,
    isBlocked,
    groupIds: [], // apps expect the field; other people's groups are not shared
  };
};

module.exports = mongoose.model('User', userSchema);
