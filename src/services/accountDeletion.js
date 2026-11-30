// Permanent account deletion. There are no transactions (a local database can't run them), so
// every step is safe to repeat and the user record is removed last. Only the leaving member's
// own records are deleted: other members' history, and so their streaks, is never touched.
const User = require('../models/User');
const Group = require('../models/Group');
const TodoItem = require('../models/TodoItem');
const Report = require('../models/Report');
const { deleteAvatar } = require('../utils/storage');

// Removes the user from one group. The admin role passes to the longest-standing member
// (memberIds is in joining order), and a group with no one left is deleted.
async function leaveGroup(userId, groupId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const group = await Group.findById(groupId, { memberIds: 1 });
    if (!group) return;
    const eligible = await User.find(
      { _id: { $in: group.memberIds, $ne: userId }, deletingAt: null }, { _id: 1 }
    );
    const eligibleIds = eligible.map(user => user._id);

    // One atomic update, so two deletions at once can't hand the role to each other
    await Group.updateOne({ _id: groupId }, [
      { $set: {
        memberIds: { $filter: { input: '$memberIds', cond: { $ne: ['$$this', userId] } } },
        prayerRequests: { $filter: { input: '$prayerRequests', cond: { $ne: ['$$this.userId', userId] } } },
      } },
      { $set: {
        adminId: { $cond: [
          { $eq: ['$adminId', userId] },
          { $ifNull: [
            { $arrayElemAt: [{ $filter: { input: '$memberIds', cond: { $in: ['$$this', eligibleIds] } } }, 0] },
            '$adminId',
          ] },
          '$adminId',
        ] },
      } },
    ]);

    const emptied = await Group.deleteOne({ _id: groupId, memberIds: { $size: 0 } });
    if (emptied.deletedCount) return;
    // Retried if the role didn't pass on, for example because someone joined meanwhile. If only
    // accounts that are also being deleted remain, their deletion removes the group.
    if (!(await Group.exists({ _id: groupId, adminId: userId }))) return;
  }
}

async function leaveAllGroups(userId) {
  const groups = await Group.find({ $or: [{ memberIds: userId }, { adminId: userId }] }, { _id: 1 });
  for (const group of groups) await leaveGroup(userId, group._id);
}

async function deleteAccount(user) {
  const userId = user._id;
  // From here on, the account's other requests are refused (see middleware/auth.js)
  await User.updateOne({ _id: userId }, { deletingAt: new Date() });

  await leaveAllGroups(userId);
  if (user.avatarURL) await deleteAvatar(userId);
  await User.updateMany({ blockedUserIds: userId }, { $pull: { blockedUserIds: userId } });
  await Report.updateMany({ reporterId: userId }, { reporterId: null });

  // Catches anything added by a request that was already running
  await leaveAllGroups(userId);
  await TodoItem.deleteMany({ userId });
  await User.deleteOne({ _id: userId });
}

module.exports = { deleteAccount };
