// What the phone remembers: settings, records and the game in progress.
// Storage can be missing or full (private browsing, for one), so every call
// is allowed to fail and the game simply carries on without it.

const RECORD = 'buzzfall.record';
const GAME = 'buzzfall.game';

const DEFAULTS = { sound: true, seenHelp: false, best: 0, games: 0 };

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

const saved = read(RECORD);
export const record = { ...DEFAULTS, ...(saved && typeof saved === 'object' ? saved : {}) };
if (!Number.isFinite(record.best)) record.best = 0;

export function remember(changes) {
  // The game may be open twice, and the other one may have saved since.
  const now = read(RECORD);
  const best = Math.max(record.best, now?.best || 0, changes.best || 0);
  Object.assign(record, now, changes, { best });
  write(RECORD, record);
}

let unsaved; // the game in progress, when it could not be stored

export const loadGame = () => (unsaved === undefined ? read(GAME) : unsaved);
export function saveGame(state) {
  unsaved = write(GAME, state) ? undefined : state;
}
