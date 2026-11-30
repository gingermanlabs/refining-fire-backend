const express = require('express');
const Group = require('../models/Group');
const User = require('../models/User');
const TodoItem = require('../models/TodoItem');
const authMiddleware = require('../middleware/auth');
const { memberDay } = require('../utils/day');
const {
  groupTodoUpsert, materializeDay, settleDeletedGroupTask, withCompletions,
} = require('../services/todoDays');
const { HttpError, invalid, notFound, forbidden, route } = require('../utils/errors');
const validate = require('../utils/validate');
const { copy } = require('../utils/uiContract.generated');
const { hasBlocked } = require('../services/moderation');

const router = express.Router();
router.use(authMiddleware);

async function serializeGroup(group, req) {
  const [serialized] = await withCompletions([group], req.user._id, req.today);
  return serialized;
}

// The group, only if the requester belongs to it
async function memberGroup(groupId, req) {
  const group = await Group.findOne({ _id: groupId, memberIds: req.user._id });
  if (!group) throw notFound('Group not found.');
  return group;
}

// The prayer requests `viewer` may see: not those of people they blocked or of suspended accounts
async function serializePrayers(group, viewer) {
  await group.populate('prayerRequests.userId', '_id displayName username avatarURL suspendedAt');
  return group.prayerRequests
    .filter(r => r.userId && !hasBlocked(viewer, r.userId._id)
      && (!r.userId.suspendedAt || String(r.userId._id) === String(viewer._id)))
    .map(r => ({
      _id: r._id,
      userId: r.userId._id,
      message: r.message,
      createdAt: r.createdAt,
      user: User.publicUser(r.userId, viewer),
    }));
}

// GET /api/groups — get groups the current user belongs to
router.get('/', route(async (req, res) => {
  const groups = await Group.find({ memberIds: req.user._id });
  res.json(await withCompletions(groups, req.user._id, req.today));
}));

// GET /api/groups/:id
router.get('/:id', route(async (req, res) => {
  res.json(await serializeGroup(await memberGroup(req.params.id, req), req));
}));

// GET /api/groups/:id/members
router.get('/:id/members', route(async (req, res) => {
  const group = await memberGroup(req.params.id, req);
  const members = await User.find({ _id: { $in: group.memberIds } });
  res.json(members.map(member => User.publicUser(member, req.user)));
}));

// POST /api/groups — create group
router.post('/', route(async (req, res) => {
  const name = validate.groupName(req.body.name);
  const group = await Group.create({ name, adminId: req.user._id, memberIds: [req.user._id] });
  await User.findByIdAndUpdate(req.user._id, { $addToSet: { groupIds: group._id } });
  res.status(201).json(await serializeGroup(group, req));
}));

// POST /api/groups/join — joining a group you are already in succeeds and changes nothing
router.post('/join', route(async (req, res) => {
  const code = validate.inviteCode(req.body.inviteCode);
  const group = await Group.findOne({ inviteCode: code });
  if (!group) throw new HttpError(404, 'INVALID_INVITE_CODE', 'Invalid invite code.', 'inviteCode');

  let joined = group;
  const alreadyMember = group.memberIds.map(String).includes(req.user._id.toString());
  if (!alreadyMember) {
    // One atomic update, so a group being deleted with its last member can't be joined
    joined = await Group.findOneAndUpdate(
      { _id: group._id, 'memberIds.0': { $exists: true } },
      { $addToSet: { memberIds: req.user._id } },
      { new: true }
    );
    if (!joined) throw new HttpError(404, 'INVALID_INVITE_CODE', 'Invalid invite code.', 'inviteCode');
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { groupIds: group._id } });

    // Add today's group todos for this new member. Upserts, so rejoining cannot duplicate them
    if (joined.todoItems.length > 0) {
      await TodoItem.bulkWrite(
        joined.todoItems.map(item => groupTodoUpsert(req.user._id, joined, item, req.today))
      );
    }
  }

  res.json(await serializeGroup(joined, req));
}));

async function adminGroup(req, action) {
  const group = await Group.findOne({ _id: req.params.groupId, adminId: req.user._id });
  if (!group) throw forbidden(`Only the group admin can ${action} tasks.`);
  return group;
}

// POST /api/groups/:groupId/todos — admin adds a group todo
router.post('/:groupId/todos', route(async (req, res) => {
  const title = validate.groupTaskTitle(req.body.title);
  const group = await adminGroup(req, 'add');

  group.todoItems.push({ title });
  await group.save();
  const newItem = group.todoItems[group.todoItems.length - 1];

  // Fan out: create a TodoItem for each member on that member's own today
  const members = await User.find({ _id: { $in: group.memberIds } }, { timeZone: 1 });
  await TodoItem.bulkWrite(members.map(member => {
    const isRequester = String(member._id) === String(req.user._id);
    const day = isRequester ? req.today : memberDay(member, req.today);
    return groupTodoUpsert(member._id, group, newItem, day);
  }));

  res.status(201).json({ ...newItem.toObject(), completedByUserIds: [] });
}));

// DELETE /api/groups/:groupId/todos/:todoId — admin removes a group todo for everyone from today
// onward. Past days and completed check-offs are kept.
router.delete('/:groupId/todos/:todoId', route(async (req, res) => {
  const group = await adminGroup(req, 'remove');
  const item = group.todoItems.id(req.params.todoId);
  if (!item) throw notFound('Task not found.');

  item.deleteOne();
  await group.save();
  await settleDeletedGroupTask(group, item._id, req.user._id, req.today);

  res.status(204).send();
}));

// PATCH /api/groups/:groupId/todos/:todoId/toggle
router.patch('/:groupId/todos/:todoId/toggle', route(async (req, res) => {
  const isCompleted = validate.boolean(req.body.isCompleted, 'isCompleted');
  const group = await memberGroup(req.params.groupId, req);
  const item = group.todoItems.id(req.params.todoId);
  if (!item) throw notFound('Task not found.');

  await materializeDay(req.user._id, req.today);
  await TodoItem.updateMany(
    { userId: req.user._id, groupTodoItemId: item._id, date: req.today },
    { isCompleted }
  );

  const serialized = await serializeGroup(group, req);
  res.json(serialized.todoItems.find(t => String(t._id) === String(item._id)));
}));

// GET /api/groups/:groupId/prayer-requests
router.get('/:groupId/prayer-requests', route(async (req, res) => {
  res.json(await serializePrayers(await memberGroup(req.params.groupId, req), req.user));
}));

// POST /api/groups/:groupId/prayer-requests
router.post('/:groupId/prayer-requests', route(async (req, res) => {
  // Checked here because $push below does not run schema validators
  const message = validate.prayerMessage(req.body.message);
  await memberGroup(req.params.groupId, req);

  const updatedGroup = await Group.findByIdAndUpdate(
    req.params.groupId,
    { $push: { prayerRequests: { userId: req.user._id, message } } },
    { new: true }
  );
  res.status(201).json(await serializePrayers(updatedGroup, req.user));
}));

// DELETE /api/groups/:groupId/prayer-requests/:requestId
router.delete('/:groupId/prayer-requests/:requestId', route(async (req, res) => {
  const group = await memberGroup(req.params.groupId, req);
  const request = group.prayerRequests.id(req.params.requestId);
  if (!request) throw notFound('Prayer request not found.');
  if (request.userId.toString() !== req.user._id.toString()) {
    throw forbidden('You can only delete your own prayer requests.');
  }

  request.deleteOne();
  await group.save();
  res.json(await serializePrayers(group, req.user));
}));

// POST /api/groups/:groupId/poke
router.post('/:groupId/poke', route(async (req, res) => {
  const { targetUserId, todoId } = req.body;
  if (typeof targetUserId !== 'string' || !targetUserId) {
    throw invalid('targetUserId is required.', 'targetUserId');
  }
  if (targetUserId === String(req.user._id)) throw invalid('You cannot poke yourself.', 'targetUserId');

  const group = await memberGroup(req.params.groupId, req);
  if (!group.memberIds.map(String).includes(targetUserId)) {
    throw invalid('Target user is not a member of this group.', 'targetUserId');
  }
  // The same answer whoever blocked whom, so a block isn't revealed
  const target = await User.findById(targetUserId, { blockedUserIds: 1, suspendedAt: 1 });
  if (!target || target.suspendedAt || hasBlocked(req.user, targetUserId) || hasBlocked(target, req.user._id)) {
    throw forbidden(copy.cantPokeMember);
  }

  // No push notification is delivered yet: a poke is only recorded in the server log
  const task = group.todoItems.id(typeof todoId === 'string' ? todoId : null);
  console.log(`[POKE] ${req.user.username} poked user ${targetUserId} for task ${task ? task._id : '(general)'}`);

  res.json({ success: true, message: 'Poke sent.' });
}));

module.exports = router;
