const express = require('express');
const { randomUUID } = require('crypto');
const TodoItem = require('../models/TodoItem');
const Group = require('../models/Group');
const authMiddleware = require('../middleware/auth');
const { materializeDay, computeStreak } = require('../services/todoDays');
const { notFound, route } = require('../utils/errors');
const validate = require('../utils/validate');

const router = express.Router();
router.use(authMiddleware);

// GET /api/todos/streak  (must be before /:id routes)
router.get('/streak', route(async (req, res) => {
  res.json(await computeStreak(req.user._id, req.today));
}));

// GET /api/todos/today
router.get('/today', route(async (req, res) => {
  const liveTaskIds = new Set((await materializeDay(req.user._id, req.today)).map(String));
  const items = await TodoItem.find({ userId: req.user._id, date: req.today });
  // A deleted group task's completed record stays for the streak, but is no longer a task to show
  res.json(items.filter(item =>
    item.source !== 'group' || !item.groupTodoItemId || liveTaskIds.has(String(item.groupTodoItemId))));
}));

// POST /api/todos
router.post('/', route(async (req, res) => {
  const title = validate.taskTitle(req.body.title);
  const recurring = !!req.body.recurring;
  const item = await TodoItem.create({
    userId: req.user._id,
    title,
    date: req.today,
    source: 'personal',
    recurring,
    recurringId: recurring ? randomUUID() : null,
  });
  res.status(201).json(item);
}));

// PATCH /api/todos/:id/toggle
router.patch('/:id/toggle', route(async (req, res) => {
  const isCompleted = validate.boolean(req.body.isCompleted, 'isCompleted');
  const item = await TodoItem.findOne({ _id: req.params.id, userId: req.user._id });
  if (!item) throw notFound('This task no longer exists.');
  // The kept history of a deleted group task can't be changed
  if (item.source === 'group' && item.groupTodoItemId
      && !(await Group.exists({ 'todoItems._id': item.groupTodoItemId }))) {
    throw notFound('Task not found.');
  }
  item.isCompleted = isCompleted;
  await item.save();
  res.json(item);
}));

// DELETE /api/todos/:id — removes a personal task from today onward. History is kept, so past
// days and the streaks they earned do not change.
router.delete('/:id', route(async (req, res) => {
  const userId = req.user._id;
  const item = await TodoItem.findOne({ _id: req.params.id, userId, source: 'personal' });
  if (!item) throw notFound('Todo not found or cannot be deleted.');

  // Without the rest of today's tasks, deleting could leave a partial day that looks complete
  await materializeDay(userId, req.today);

  if (item.recurringId) {
    const series = { userId, recurringId: item.recurringId };
    // Stop repeating first, so a failure part way through can safely be retried
    await TodoItem.updateMany(series, { recurring: false });
    await TodoItem.deleteMany({ ...series, date: { $gte: req.today } });
  } else if (item.date >= req.today) {
    await item.deleteOne();
  }

  res.status(204).send();
}));

module.exports = router;
