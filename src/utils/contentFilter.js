// The filter for content that other people can see. Edit blockedWords.json to change it.
// It matches whole words only, so ordinary words that merely contain one are allowed.
const blockedWords = require('./blockedWords.json');
const { copy } = require('./uiContract.generated');
const { HttpError } = require('./errors');

const blocked = new Set(blockedWords);

// Accents and look-alike forms are folded away. Anything but letters and digits splits words.
const words = text => text
  .normalize('NFKD')
  .replace(/\p{M}/gu, '')
  .toLowerCase()
  .split(/[^\p{L}\p{N}]+/u);

const isBlocked = word => blocked.has(word)
  || (word.endsWith('s') && blocked.has(word.slice(0, -1)))
  || (word.endsWith('es') && blocked.has(word.slice(0, -2)));

function allowed(value, field) {
  if (words(value).some(isBlocked)) {
    throw new HttpError(400, 'CONTENT_NOT_ALLOWED', copy.contentNotAllowed, field);
  }
  return value;
}

module.exports = { allowed };
