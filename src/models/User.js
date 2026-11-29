const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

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
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.timeZone; // reveals location, so it is not shared with group members
  obj.id = obj._id;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
