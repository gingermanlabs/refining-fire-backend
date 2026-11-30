const TodoItem = require('../models/TodoItem');
const Group = require('../models/Group');
const User = require('../models/User');
const { previousDay, earliestCurrentDay, memberDay } = require('../utils/day');

// Upsert that creates a user's record for a group task on one day, if it is missing
function groupTodoUpsert(userId, group, item, day) {
  return {
    updateOne: {
      filter: { userId, groupTodoItemId: item._id, date: day },
      update: {
        $setOnInsert: { title: item.title, source: 'group', groupId: group._id, isCompleted: false },
      },
      upsert: true,
    },
  };
}

// Creates all of a user's missing records for a day. A day must be complete before any of it
// is checked off, otherwise the streak would see a partial day as fully done. It then drops that
// day's unfinished records of deleted group tasks, which could never be checked off.
// Returns the ids of the user's group tasks that still exist.
async function materializeDay(userId, day) {
  const groups = await Group.find({ memberIds: userId });
  const operations = groups.flatMap(group =>
    group.todoItems.map(item => groupTodoUpsert(userId, group, item, day))
  );

  const recurring = await TodoItem.find(
    { userId, source: 'personal', recurring: true, recurringId: { $ne: null } },
    { title: 1, recurringId: 1 }
  ).sort({ createdAt: -1 }); // most recent title wins per recurringId

  const seen = new Set();
  for (const todo of recurring) {
    if (seen.has(todo.recurringId)) continue;
    seen.add(todo.recurringId);
    operations.push({
      updateOne: {
        filter: { userId, recurringId: todo.recurringId, date: day },
        update: {
          $setOnInsert: { title: todo.title, source: 'personal', recurring: true, isCompleted: false },
        },
        upsert: true,
      },
    });
  }

  if (operations.length > 0) await TodoItem.bulkWrite(operations);

  // Only after the upserts, so the day never looks complete while records are still missing
  const liveTaskIds = groups.flatMap(group => group.todoItems.map(item => item._id));
  await TodoItem.deleteMany({
    userId,
    date: day,
    source: 'group',
    isCompleted: false,
    groupTodoItemId: { $ne: null, $nin: liveTaskIds },
  });
  return liveTaskIds;
}

// Call after a group task has been removed from its group. History is kept so that earned streaks
// are not lost: every check-off and every past day stays. Each member only loses the unfinished
// record from their own today onward.
async function settleDeletedGroupTask(group, itemId, requesterId, requesterDay) {
  // For a member whose zone is unknown, any day that may still be their today counts as unfinished
  const unknownZoneDay = [requesterDay, earliestCurrentDay()].sort()[0];
  const members = await User.find({ _id: { $in: group.memberIds } }, { timeZone: 1 });

  for (const member of members) {
    const from = String(member._id) === String(requesterId)
      ? requesterDay
      : memberDay(member, unknownZoneDay);
    const days = await TodoItem.distinct('date', {
      userId: member._id, groupTodoItemId: itemId, isCompleted: false, date: { $gte: from },
    });
    for (const day of days) await materializeDay(member._id, day);
  }
}

// Adds completedByUserIds to each group task. Every member is judged on their own "today".
async function withCompletions(groups, requesterId, requesterDay) {
  const plainGroups = groups.map(group => group.toObject());
  const memberIds = plainGroups.flatMap(group => group.memberIds);
  const itemIds = plainGroups.flatMap(group => group.todoItems.map(item => item._id));

  const members = await User.find({ _id: { $in: memberIds } }, { timeZone: 1 });
  const dayByMember = new Map(members.map(member => [
    String(member._id),
    String(member._id) === String(requesterId) ? requesterDay : memberDay(member, requesterDay),
  ]));

  const completed = itemIds.length === 0 ? [] : await TodoItem.find(
    {
      groupTodoItemId: { $in: itemIds },
      userId: { $in: memberIds },
      date: { $in: [...new Set(dayByMember.values())] },
      isCompleted: true,
    },
    { userId: 1, groupTodoItemId: 1, date: 1 }
  );
  const done = new Set(
    completed
      .filter(todo => dayByMember.get(String(todo.userId)) === todo.date)
      .map(todo => `${todo.groupTodoItemId}:${todo.userId}`)
  );

  // Prayer requests are left out: they have their own endpoint, which applies blocking
  return plainGroups.map(({ prayerRequests, ...group }) => ({
    ...group,
    todoItems: group.todoItems.map(({ completionDate, ...item }) => ({
      ...item,
      completedByUserIds: group.memberIds.filter(id => done.has(`${item._id}:${id}`)),
    })),
  }));
}

// Consecutive fully completed days ending today. An unfinished today does not break the streak.
async function computeStreak(userId, today) {
  const dates = (await TodoItem.distinct('date', { userId })).sort().reverse();
  // With nothing recorded today yet (a new day, or today's tasks deleted), count from yesterday
  let cursor = dates.includes(today) ? today : previousDay(today);
  let streak = 0;

  for (const date of dates) {
    if (date > cursor) continue;
    if (date !== cursor) break;

    const todos = await TodoItem.find({ userId, date });
    const allDone = todos.length > 0 && todos.every(t => t.isCompleted);

    if (allDone) streak++;
    else if (date !== today) break;
    cursor = previousDay(cursor);
  }

  // longestStreak mirrors the existing API behavior: it only covers the current run
  return { userId, currentStreak: streak, longestStreak: streak };
}

module.exports = {
  groupTodoUpsert, materializeDay, settleDeletedGroupTask, withCompletions, computeStreak,
};
