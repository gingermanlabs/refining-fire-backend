// A "day" is a calendar label ("YYYY-MM-DD") in one user's time zone. It is never converted.

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function isValidDay(day) {
  if (typeof day !== 'string' || !DAY_PATTERN.test(day)) return false;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

function dayInZone(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const value = type => parts.find(p => p.type === type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function previousDay(day) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

// The earliest date it can currently be anywhere in the world
function earliestCurrentDay(now) {
  return dayInZone('Etc/GMT+12', now);
}

// "Today" for a user who is not making the request. fallbackDay covers users with no saved zone.
function memberDay(member, fallbackDay) {
  return member.timeZone ? dayInZone(member.timeZone) : fallbackDay;
}

module.exports = { isValidTimeZone, isValidDay, dayInZone, previousDay, earliestCurrentDay, memberDay };
