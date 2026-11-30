// Server-side rules for every user-supplied field. Limits come from common/ui-contract.json.
// Lengths are UTF-16 code units (String.length). These checks live here, not in the Mongoose
// schemas, so that older data over a limit can still be saved and deleted.
const { limits } = require('./uiContract.generated');
const { invalid } = require('./errors');
const { allowed } = require('./contentFilter');

const text = value => (typeof value === 'string' ? value : '');
const singleLine = value => text(value).replace(/\s*[\r\n]+\s*/g, ' ').trim();

function withinMax(value, rule, label, field) {
  if (value.length > rule.max) {
    throw invalid(`${label} must be ${rule.max} characters or fewer.`, field);
  }
  return value;
}

function required(value, label, field) {
  if (!value) throw invalid(`${label} is required.`, field);
  return value;
}

function newUsername(raw) {
  const rule = limits.usernameSignUp;
  const value = required(text(raw).trim().toLowerCase(), 'Username', 'username');
  if (value.length < rule.min) {
    throw invalid(`Username must be at least ${rule.min} characters.`, 'username');
  }
  withinMax(value, rule, 'Username', 'username');
  if (!new RegExp(rule.pattern).test(value)) {
    throw invalid('Use only letters, numbers, dot, underscore or hyphen.', 'username');
  }
  return allowed(value, 'username');
}

// Passwords are never trimmed or echoed back
function newPassword(raw) {
  const rule = limits.passwordSignUp;
  const value = required(text(raw), 'Password', 'password');
  if (value.length < rule.min) {
    throw invalid(`Password must be at least ${rule.min} characters.`, 'password');
  }
  if (Buffer.byteLength(value, 'utf8') > rule.max) {
    throw invalid('Password is too long.', 'password');
  }
  return value;
}

// Sign-in applies no format or length rules, so existing accounts are never locked out
function signInCredentials({ username, password }) {
  const name = text(username).trim().toLowerCase();
  if (!name || !text(password)) throw invalid('Username and password are required.');
  return { username: name, password };
}

// allowed() applies the content filter to everything other people can see
const displayName = raw => allowed(withinMax(
  required(singleLine(raw), 'Display name', 'displayName'), limits.displayName, 'Display name', 'displayName'
), 'displayName');
const groupName = raw => allowed(withinMax(
  required(singleLine(raw), 'Group name', 'name'), limits.groupName, 'Group name', 'name'
), 'name');
// Personal tasks are private, so only group tasks are filtered
const taskTitle = raw => withinMax(
  required(singleLine(raw), 'Task title', 'title'), limits.taskTitle, 'Task title', 'title'
);
const groupTaskTitle = raw => allowed(taskTitle(raw), 'title');
const prayerMessage = raw => allowed(withinMax(
  required(text(raw).trim(), 'Prayer request', 'message'), limits.prayerMessage, 'Prayer request', 'message'
), 'message');
// Not filtered: a report may need to quote the content it is about
const reportDetails = raw => withinMax(text(raw).trim(), limits.reportDetails, 'Details', 'details');
const inviteCode = raw => required(text(raw).replace(/\s+/g, '').toUpperCase(), 'Invite code', 'inviteCode');

function boolean(value, field) {
  if (typeof value !== 'boolean') throw invalid(`${field} must be true or false.`, field);
  return value;
}

module.exports = {
  newUsername, newPassword, signInCredentials, displayName, groupName, taskTitle, groupTaskTitle,
  prayerMessage, reportDetails, inviteCode, boolean,
};
