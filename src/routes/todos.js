const express = require('express');
const { randomUUID } = require('crypto');
const TodoItem = require('../models/TodoItem');
const authMiddleware = require('../middleware/auth');
const { materializeDay, computeStreak } = require('../services/todoDays');

const router = express.Router();
router.use(authMiddleware);

// GET /api/todos/streak  (must be before /:id routes)
router.get('/streak', async (req, res) => {
  try {
    res.json(await computeStreak(req.user._id, req.today));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/todos/today
router.get('/today', async (req, res) => {
  try {
    await materializeDay(req.user._id, req.today);
    res.json(await TodoItem.find({ userId: req.user._id, date: req.today }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/todos
router.post('/', async (req, res) => {
  try {
    const { title, recurring } = req.body;
    if (!title) return res.status(400).json({ message: 'title is required.' });
    const item = await TodoItem.create({
      userId: req.user._id,
      title,
      date: req.today,
      source: 'personal',
      recurring: !!recurring,
      recurringId: recurring ? randomUUID() : null,
    });
    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PATCH /api/todos/:id/toggle
router.patch('/:id/toggle', async (req, res) => {
  try {
    const item = await TodoItem.findOne({ _id: req.params.id, userId: req.user._id });
    if (!item) return res.status(404).json({ message: 'Todo not found.' });
    item.isCompleted = req.body.isCompleted ?? !item.isCompleted;
    await item.save();

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/todos/:id
router.delete('/:id', async (req, res) => {
  try {
    const item = await TodoItem.findOne({ _id: req.params.id, userId: req.user._id, source: 'personal' });
    if (!item) return res.status(404).json({ message: 'Todo not found or cannot be deleted.' });

    if (item.recurringId) {
      // Remove every instance of this recurring task across all dates so it won't be re-materialized
      await TodoItem.deleteMany({ userId: req.user._id, recurringId: item.recurringId });
    } else {
      await item.deleteOne();
    }

    res.status(204).send();
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
