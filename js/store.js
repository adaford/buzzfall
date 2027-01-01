// What the phone remembers: settings, records, how far you are on the map and
// the games in progress. Storage can be missing or full (private browsing, for
// one), so every call is allowed to fail and the game simply carries on.

const RECORD = 'buzzfall.record';
const MAP = 'buzzfall.map';
const GAMES = { endless: 'buzzfall.game', level: 'buzzfall.level' };

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** Returns whether it worked. */
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// ---------------------------------------------------- settings and records

/** best and games are of the endless game. taught: what has been explained. */
const DEFAULTS = { sound: true, best: 0, games: 0, taught: [] };

function readRecord() {
  const saved = read(RECORD);
  const all = { ...DEFAULTS, ...(isObject(saved) ? saved : {}) };
  if (!Number.isFinite(all.best)) all.best = 0;
  if (!Array.isArray(all.taught)) all.taught = [];
  return all;
}
export const record = readRecord();

export function remember(changes) {
  // The game may be open twice, and the other one may have saved since.
  catchUp();
  const now = read(RECORD);
  const best = Math.max(record.best, now?.best || 0, changes.best || 0);
  Object.assign(record, isObject(now) ? now : {}, changes, { best });
  write(RECORD, record);
}

// ----------------------------------------------------------------- the map

/**
 * stars   1 to 3 for each finished level, level 1 first
 * done    what they were for: 1 for the goal, 2 and 4 for the challenges, added
 *         up. Levels finished before this was kept have 0 or nothing
 * seen    ids of the perks met so far
 * losses  { [level]: times in a row }
 * since   when the player last reset all this, or 0
 */
export const progress = { v: 1, since: 0, stars: [], done: [], seen: [], losses: {} };

const BITS = [1, 2, 4];
const isWhole = (n) => Number.isInteger(n) && n > 0;

function readMap() {
  const map = read(MAP);
  if (!isObject(map)) return null;
  const stars = Array.isArray(map.stars) ? map.stars.map((n) => Math.min(3, Math.max(1, Math.round(n) || 1))) : [];
  const done = Array.isArray(map.done) ? map.done.map((n) => (isWhole(n) ? n & 7 : 0)) : [];
  const seen = Array.isArray(map.seen) ? map.seen.filter((id) => typeof id === 'string') : [];
  return { stars, done, seen, losses: isObject(map.losses) ? map.losses : {}, since: Number(map.since) || 0 };
}
Object.assign(progress, readMap());

/** The game may be open twice: take in what the other window has stored since. */
export function catchUp() {
  const now = readMap();
  if (!now || now.since < progress.since) return;
  if (now.since > progress.since) { // it was reset there, so what is here is no more
    Object.assign(progress, now);
    Object.assign(record, readRecord());
    return;
  }
  const join = (ours, theirs, how) => Array.from({ length: Math.max(ours.length, theirs.length) }, (_, i) => how(ours[i] ?? 0, theirs[i] ?? 0));
  progress.stars = join(progress.stars, now.stars, Math.max);
  progress.done = join(progress.done, now.done, (a, b) => a | b);
  progress.seen = [...new Set([...progress.seen, ...now.seen])];
}

function saveMap() {
  catchUp();
  write(MAP, progress);
}

/** The first level that has not been finished yet. */
export const nextLevel = () => progress.stars.length + 1;
export const starsOf = (level) => progress.stars[level - 1] ?? 0;
export const allStars = () => progress.stars.reduce((sum, n) => sum + n, 0);
export const lossesOn = (level) => Number(progress.losses[level]) || 0;

/** Which of its three stars a level has given: [goal, first challenge, second]. */
export function starsFor(level) {
  const known = BITS.map((bit) => Boolean((progress.done[level - 1] ?? 0) & bit));
  const n = starsOf(level);
  // Of a level finished long ago only the number is known: say it was the first ones.
  return known.filter(Boolean).length < n ? known.map((is, i) => is || i < n) : known;
}

/** Has the player done a challenge of a level yet? */
export const knowsStars = () => progress.done.some((mask) => mask & 6);

/**
 * @param {boolean[]} stars which ones were earned this time: a star that was
 *   missing can be added later
 * @returns {boolean} whether it was the first time
 */
export function finished(level, stars) {
  catchUp();
  const next = nextLevel();
  if (level > next) return false;
  const all = starsFor(level).map((had, i) => had || stars[i]);
  while (progress.done.length < level) progress.done.push(0);
  progress.done[level - 1] = all.reduce((mask, is, i) => mask | (is ? BITS[i] : 0), 0);
  progress.stars[level - 1] = all.filter(Boolean).length;
  delete progress.losses[level];
  saveMap();
  return level === next;
}

export function failed(level) {
  progress.losses[level] = lossesOn(level) + 1;
  saveMap();
}

/** Perks that were on a level the player has opened. */
export function met(ids) {
  if (ids.every((id) => progress.seen.includes(id))) return;
  progress.seen = [...new Set([...progress.seen, ...ids])];
  saveMap();
}

// ------------------------------------------------------- games in progress

const unsaved = {}; // those that could not be stored

/** @param {'endless' | 'level'} kind */
export const loadGame = (kind) => (kind in unsaved ? unsaved[kind] : read(GAMES[kind]));

export function saveGame(kind, state) {
  if (write(GAMES[kind], state)) delete unsaved[kind];
  else unsaved[kind] = state;
}

// ------------------------------------------------------------ a fresh start

/** Is there anything that a reset would take away? */
export const hasPlayed = () => Boolean(progress.stars.length || progress.seen.length || record.taught.length
  || record.games || record.best || Object.keys(GAMES).some((kind) => loadGame(kind)));

/** Forget everything but the settings. There is no way back. */
export function reset() {
  Object.assign(record, DEFAULTS, { sound: record.sound });
  write(RECORD, record);
  Object.assign(progress, { since: Math.max(Date.now(), progress.since + 1), stars: [], done: [], seen: [], losses: {} });
  write(MAP, progress);
  for (const kind of Object.keys(GAMES)) saveGame(kind, null);
}
