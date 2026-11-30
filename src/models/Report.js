const mongoose = require('mongoose');

// A report about a member, reviewed by the app owner in the database (see MODERATION.md).
// Reports are kept when either account is deleted.
const reportSchema = new mongoose.Schema({
  // null once the person who sent it has deleted their account
  reporterId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason:       { type: String, required: true },
  details:      { type: String, default: '' },
  status:       { type: String, default: 'open' },
  // What the reported person's shared content looked like each time this was sent
  snapshots:    { type: [mongoose.Schema.Types.Mixed], default: [] },
}, { timestamps: true, minimize: false });

reportSchema.index({ reporterId: 1, status: 1 });

module.exports = mongoose.model('Report', reportSchema);
