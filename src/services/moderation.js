const Group = require('../models/Group');
const Report = require('../models/Report');
const { copy } = require('../utils/uiContract.generated');
const { HttpError, invalid, notFound } = require('../utils/errors');
const { copyAvatarForReport } = require('../utils/storage');

const REASONS = ['namePhoto', 'prayerRequest', 'taskName', 'harassment', 'other'];
const MAX_OPEN_REPORTS = 20;
const MAX_SNAPSHOTS = 10;

const hasBlocked = (user, otherId) =>
  (user.blockedUserIds ?? []).some(id => String(id) === String(otherId));

const sharesGroup = (userId, otherId) => Group.exists({ memberIds: { $all: [userId, otherId] } });

// What the reported person has shared with others right now, kept as evidence
async function takeSnapshot(reporter, target, prayerRequestId) {
  const groups = await Group.find({ memberIds: target._id });
  const shared = groups.filter(group => group.memberIds.some(id => String(id) === String(reporter._id)));
  const prayerRequests = shared.flatMap(group => group.prayerRequests
    .filter(request => String(request.userId) === String(target._id))
    .map(request => ({
      _id: request._id, groupId: group._id, message: request.message, createdAt: request.createdAt,
    })));
  // Only ever one of the reported person's own requests, and only from a shared group
  const openedFrom = prayerRequests.find(request => String(request._id) === String(prayerRequestId));

  return {
    takenAt: new Date(),
    username: target.username,
    displayName: target.displayName,
    avatarURL: target.avatarURL,
    photoCopyKey: target.avatarURL ? await copyAvatarForReport(target._id) : null,
    openedFromPrayerRequestId: openedFrom?._id ?? null,
    prayerRequests,
    groupsTheyRun: shared
      .filter(group => String(group.adminId) === String(target._id))
      .map(group => ({ _id: group._id, name: group.name, tasks: group.todoItems.map(item => item.title) })),
  };
}

async function fileReport(reporter, target, { reason, details, prayerRequestId }) {
  if (!REASONS.includes(reason)) throw invalid('Choose a reason.', 'reason');
  if (!(await sharesGroup(reporter._id, target._id))) throw notFound('User not found.');

  const key = { reporterId: reporter._id, targetUserId: target._id, reason, status: 'open' };
  const existing = await Report.findOne(key);
  if (!existing && await Report.countDocuments({ reporterId: reporter._id, status: 'open' }) >= MAX_OPEN_REPORTS) {
    throw new HttpError(429, 'TOO_MANY_REPORTS', copy.tooManyReports.replace('{email}', copy.supportEmail));
  }

  const snapshot = await takeSnapshot(reporter, target, prayerRequestId);
  const report = existing ?? new Report(key);
  if (details) report.details = details;
  // The first snapshot is always kept; later ones replace the most recent when full
  if (report.snapshots.length >= MAX_SNAPSHOTS) report.snapshots.pop();
  report.snapshots.push(snapshot);
  await report.save();

  // Only the id is logged: reports contain private text
  console.log(`[report] ${report._id}`);
}

module.exports = { fileReport, hasBlocked, sharesGroup };
