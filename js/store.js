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

const saved = read(RECORD);
export const record = { ...DEFAULTS, ...(isObject(saved) ? saved : {}) };
if (!Number.isFinite(record.best)) record.best = 0;
if (!Array.isArray(record.taught)) record.taught = [];

export function remember(changes) {
  // The game may be open twice, and the other one may have saved since.
  const now = read(RECORD);
  const best = Math.max(record.best, now?.best || 0, changes.best || 0);
  Object.assign(record, isObject(now) ? now : {}, changes, { best });
  write(RECORD, record);
}

// ----------------------------------------------------------------- the map

/**
 * stars   1 to 3 for each finished level, level 1 first
 * seen    ids of the perks met so far
 * losses  { [level]: times in a row }
 */
export const progress = { v: 1, stars: [], seen: [], losses: {} };

function readMap() {
  const map = read(MAP);
  if (!isObject(map)) return null;
  const stars = Array.isArray(map.stars) ? map.stars.map((n) => Math.min(3, Math.max(1, Math.round(n) || 1))) : [];
  const seen = Array.isArray(map.seen) ? map.seen.filter((id) => typeof id === 'string') : [];
  return { stars, seen, losses: isObject(map.losses) ? map.losses : {} };
}
Object.assign(progress, readMap());

/** The game may be open twice: take in what the other window has stored since. */
export function catchUp() {
  const now = readMap();
  if (!now) return;
  const { stars } = progress;
  progress.stars = Array.from({ length: Math.max(stars.length, now.stars.length) }, (_, i) => Math.max(stars[i] ?? 0, now.stars[i] ?? 0));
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

/** Returns whether it was the first time. */
export function finished(level, stars) {
  catchUp();
  const next = nextLevel();
  if (level > next) return false;
  progress.stars[level - 1] = Math.max(starsOf(level), stars);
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
