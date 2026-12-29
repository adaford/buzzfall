// The rules of the game. No drawing, no sound, no browser: everything here
// runs the same in Node, which is how the tests and simulated games use it.
//
// `game.s` is the whole game state and stays plain JSON, so saving a game is
// JSON.stringify(game.s). Things worth showing or hearing are pushed to
// `game.events`, which the page empties every frame.

import { pickLetter, VALUES } from './letters.js';
import { findWords } from './lexicon.js';

export const COLS = 7;
export const ROWS = 8;
export const CELLS = COLS * ROWS;
export const MIN_WORD = 3;

/** Word length -> the charge its last letter keeps. Longest rule first. */
export const POWERS = [
  { from: 7, power: 'queen' },
  { from: 6, power: 'bolt' },
  { from: 5, power: 'bomb' },
  { from: 4, power: 'honey' },
];

/** Each new level brings one power letter, in this order, over and over. */
export const GIFTS = ['honey', 'bomb', 'bolt', 'queen'];

export const TUNING = {
  startRows: 3,
  // Seconds between letters, by level. After the table it shrinks by `tail`,
  // fast enough that nobody can keep up for ever.
  // Simulated players last about 7 minutes (casual), 9 (average), 12 (expert).
  pace: [3, 2.4, 2, 1.68, 1.42, 1.22, 1.06, 0.93, 0.82, 0.73],
  tail: 0.88,
  fastest: 0.15,
  goal: (level) => 18 + 4 * level,
  // Below this many letters, or with no word left to find, the bees hurry, so
  // nobody has to wait or hunt in vain.
  lowTiles: 24,
  hurry: 0.38,
  // Nearly empty, usually after a queen: a whole swarm brings the next ones.
  bareTiles: 14,
  swarm: 0.14,
  // Bees sent beyond the last free cell. The shortest word, "quit" with its Qu
  // tile, frees two cells, so any word made in time stops the countdown.
  spare: 2,
  // Seconds to make a word once the hive is full. What is used comes back at
  // this many seconds a second, so each warning is a little tighter.
  grace: 10,
  graceRefill: 0.25,
  blastPoints: 40,
  gravity: 34,
};

/**
 * Where a bee lets go of its letter, in cells above the floor of a column.
 * Neighbouring columns are offset by half a cell; this evens that out, so
 * every letter starts from the same height on the screen.
 */
export const dropHeight = (col) => ROWS + (col % 2 === 0 ? 0.05 : 0.55);

export function powerFor(length) {
  const rule = POWERS.find((p) => length >= p.from);
  return rule ? rule.power : null;
}

/**
 * What a word's points are multiplied by. Each honey adds two: ×2, ×4, ×6.
 * Doubling again for every one would make hoarding them the only way to win.
 */
const honeyTimes = (honeys) => Math.max(1, honeys * 2);

/** Row in the next column over that is half a cell up (+1) or down (-1). */
function stepRow(col, row, dir) {
  const high = col % 2 === 0; // even columns sit half a cell higher
  if (dir > 0) return high ? row + 1 : row;
  return high ? row : row - 1;
}

/** The up to six cells touching (col, row), as [col, row] pairs. */
export function around(col, row) {
  const cells = [[col, row + 1], [col, row - 1]];
  for (const side of [-1, 1]) {
    cells.push([col + side, stepRow(col, row, 1)], [col + side, stepRow(col, row, -1)]);
  }
  return cells.filter(([c, r]) => c >= 0 && c < COLS && r >= 0 && r < ROWS);
}

export function touching(a, b) {
  return around(a.col, a.row).some(([c, r]) => c === b.col && r === b.row);
}

/** Cells on the three straight lines through (col, row), nearest first. */
export function lines(col, row) {
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    if (r !== row) cells.push({ col, row: r, distance: Math.abs(r - row) });
  }
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      let c = col;
      let r = row;
      for (let distance = 1; ; distance++) {
        r = stepRow(c, r, dir);
        c += side;
        if (c < 0 || c >= COLS || r < 0 || r >= ROWS) break;
        cells.push({ col: c, row: r, distance });
      }
    }
  }
  return cells.sort((a, b) => a.distance - b.distance);
}

export class Game {
  #searched = '';
  #wordless = false;

  constructor(lexicon, state, tuning = TUNING) {
    this.lexicon = lexicon;
    this.s = state;
    this.tuning = tuning;
    this.events = [];
  }

  static create(lexicon, { seed = 1, tuning = TUNING } = {}) {
    const game = new Game(lexicon, {
      v: 1,
      seed: seed | 0,
      nextId: 1,
      time: 0,
      columns: Array.from({ length: COLS }, () => []),
      bees: [],
      spawnIn: 1.4,
      level: 1,
      cleared: 0,
      score: 0,
      words: 0,
      letters: 0,
      best: null, // { word, points }
      longest: '',
      made: { honey: 0, bomb: 0, bolt: 0, queen: 0 },
      gifts: [], // powers for the next bees to bring
      grace: tuning.grace,
      full: false,
      over: false,
    }, tuning);
    game.#fill();
    return game;
  }

  /** Rebuild a saved game, or return null if the save is not usable. */
  static restore(lexicon, state, tuning = TUNING) {
    if (!isValidState(state)) return null;
    state.gifts ??= []; // games saved before there were any
    return new Game(lexicon, state, tuning);
  }

  random = () => {
    const s = this.s;
    s.seed = (s.seed + 0x6d2b79f5) | 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ---------------------------------------------------------------- board

  get count() {
    return this.s.columns.reduce((n, column) => n + column.length, 0);
  }

  get goal() {
    return this.tuning.goal(this.s.level);
  }

  get pace() {
    const { pace, tail, fastest } = this.tuning;
    const i = this.s.level - 1;
    if (i < pace.length) return pace[i];
    return Math.max(fastest, pace[pace.length - 1] * tail ** (i - pace.length + 1));
  }

  tileAt(col, row) {
    return this.s.columns[col]?.[row] ?? null;
  }

  /** Where a tile is, or null once it has gone. */
  find(id) {
    for (let col = 0; col < COLS; col++) {
      const row = this.s.columns[col].findIndex((tile) => tile.id === id);
      if (row !== -1) return { col, row, tile: this.s.columns[col][row] };
    }
    return null;
  }

  /** Close enough to its resting place to be picked up. */
  isSettled(tile, row) {
    return tile.y - row < 0.45;
  }

  #addTile(col, ch, y, power = null) {
    const column = this.s.columns[col];
    const tile = { id: this.s.nextId++, ch, power, y, vy: 0, hold: 0 };
    column.push(tile);
    return tile;
  }

  #lettersInPlay() {
    const all = [];
    for (const column of this.s.columns) for (const tile of column) all.push(tile.ch);
    for (const bee of this.s.bees) all.push(bee.ch);
    return all;
  }

  #letterFor(col) {
    const row = this.#stackHeight(col);
    const beside = around(col, row).map(([c, r]) => this.tileAt(c, r)?.ch ?? null);
    return pickLetter(this.random, this.#lettersInPlay(), beside);
  }

  /** Height of a column once every bee already heading there has dropped. */
  #stackHeight(col) {
    let height = this.s.columns[col].length;
    for (const bee of this.s.bees) if (bee.col === col) height++;
    return height;
  }

  /** The opening board. Re-dealt until it has plenty of words to find. */
  #fill() {
    const { s, tuning } = this;
    for (let attempt = 0; attempt < 12; attempt++) {
      s.columns = Array.from({ length: COLS }, () => []);
      for (let row = 0; row < tuning.startRows; row++) {
        for (let col = 0; col < COLS; col++) {
          this.#addTile(col, this.#letterFor(col), row + ROWS + 1 + row * 0.5 + col * 0.18);
        }
      }
      const words = this.words({ max: 5 });
      if (words.length >= 45 && words.some((w) => w.word.length === 5)) break;
    }
  }

  /** The board as a graph, for findWords. */
  graph() {
    const cells = [];
    const index = new Map();
    this.s.columns.forEach((column, col) => column.forEach((tile, row) => {
      index.set(`${col},${row}`, cells.length);
      cells.push({ id: tile.id, letters: tile.power === 'queen' ? null : tile.ch, links: [], col, row });
    }));
    for (const cell of cells) {
      for (const [c, r] of around(cell.col, cell.row)) {
        const link = index.get(`${c},${r}`);
        if (link !== undefined) cell.links.push(link);
      }
    }
    return cells;
  }

  /** Words on the board right now: [{ word, path: tile ids }]. */
  words(options) {
    const cells = this.graph();
    return findWords(this.lexicon, cells, options)
      .map(({ word, path }) => ({ word, path: path.map((i) => cells[i].id) }));
  }

  /** True when nothing on the board can be spelled. */
  #isWordless() {
    const board = `${this.s.nextId} ${this.count}`; // changes whenever the letters do
    if (board !== this.#searched) {
      this.#searched = board;
      this.#wordless = this.words({ limit: 1 }).length === 0;
    }
    return this.#wordless;
  }

  // ---------------------------------------------------------------- words

  /** What each tile spells, with null for a queen, who can be any letter. */
  parts(path) {
    return path.map((id) => this.find(id).tile).map(({ power, ch }) => (power === 'queen' ? null : ch));
  }

  /**
   * What a dragged path spells and what it would earn, without playing it.
   * @param {number[]} path tile ids in the order they were touched
   */
  preview(path) {
    const spots = path.map((id) => this.find(id));
    if (spots.some((spot) => !spot)) return { ok: false, text: '', length: 0 };
    const parts = this.parts(path);
    const length = parts.reduce((n, part) => n + (part ? part.length : 1), 0);
    const connected = new Set(path).size === path.length
      && spots.every((spot, i) => i === 0 || spots.slice(0, i).some((earlier) => touching(earlier, spot)));
    const word = connected && length >= MIN_WORD ? this.lexicon.match(parts) : null;
    if (!word) {
      return { ok: false, text: parts.map((part) => part ?? '?').join(''), length };
    }
    const value = parts.reduce((n, part) => n + (part ? VALUES[part] : 1), 0);
    return {
      ok: true,
      text: word,
      length,
      spots,
      points: 10 * value * (length - 2),
      times: honeyTimes(spots.filter(({ tile }) => tile.power === 'honey').length),
      power: powerFor(length),
    };
  }

  /** Play a path. Returns the preview, plus what happened when it was a word. */
  submit(path) {
    if (this.s.over) return { ok: false, text: '', length: 0 };
    const play = this.preview(path);
    if (!play.ok) return play;
    const { s } = this;
    const { spots } = play;
    const last = spots[spots.length - 1];
    const keeper = play.power ? last.tile : null;

    // Work out everything that goes, letting blasts set each other off.
    const gone = new Map(); // tile id -> { col, row, tile, delay, cause }
    const blasts = [];
    let honeys = 0;
    const setOff = (spot, delay) => {
      const { power } = spot.tile;
      if (!power) return;
      if (power === 'honey') honeys++;
      blasts.push({ power, col: spot.col, row: spot.row, delay });
    };
    spots.forEach((spot, i) => {
      const delay = i * 0.035;
      gone.set(spot.tile.id, { ...spot, delay, cause: 'word' });
      setOff(spot, delay + 0.05);
    });
    const hit = (col, row, delay, cause) => {
      const tile = this.tileAt(col, row);
      if (!tile || gone.has(tile.id)) return;
      gone.set(tile.id, { col, row, tile, delay, cause });
      setOff({ col, row, tile }, delay + 0.08);
    };
    for (let i = 0; i < blasts.length; i++) {
      const { power, col, row, delay } = blasts[i];
      if (power === 'bomb') {
        for (const [c, r] of around(col, row)) hit(c, r, delay + 0.05, 'bomb');
      } else if (power === 'bolt') {
        for (const cell of lines(col, row)) hit(cell.col, cell.row, delay + cell.distance * 0.035, 'bolt');
      } else if (power === 'queen') {
        for (let c = 0; c < COLS; c++) {
          for (let r = 0; r < ROWS; r++) {
            const distance = Math.hypot((c - col) * 0.87, r - row);
            hit(c, r, delay + distance * 0.05, 'queen');
          }
        }
      }
    }

    // The word's last letter stays behind, charged.
    if (keeper) {
      gone.delete(keeper.id);
      const letters = last.tile.power === 'queen' ? play.text.slice(-1) : keeper.ch;
      keeper.ch = letters;
      keeper.power = play.power;
      s.made[play.power]++;
    }

    let extra = 0;
    for (const entry of gone.values()) if (entry.cause !== 'word') extra++;
    const times = honeyTimes(honeys);
    const points = play.points * times + extra * this.tuning.blastPoints;

    for (let col = 0; col < COLS; col++) {
      let wait = 0;
      s.columns[col] = s.columns[col].filter((tile) => {
        const entry = gone.get(tile.id);
        if (entry) {
          wait = Math.max(wait, entry.delay + 0.09);
          return false;
        }
        if (wait) tile.hold = Math.max(tile.hold, wait);
        return true;
      });
    }

    s.score += points;
    s.words++;
    s.letters += gone.size;
    if (!s.best || points > s.best.points) s.best = { word: play.text, points };
    if (play.text.length > s.longest.length) s.longest = play.text;

    const result = {
      ...play,
      points,
      times,
      extra,
      blasts,
      gone: [...gone.values()],
      keeper: keeper && { id: keeper.id, col: last.col, row: last.row, power: play.power },
      emptied: this.count === 0 || (keeper !== null && this.count === 1),
      levels: 0,
    };

    // Only letters spelled in words count towards the next level, so a big
    // blast is a pure relief and never makes the game faster.
    s.cleared += play.length;
    while (s.cleared >= this.goal) {
      s.cleared -= this.goal;
      s.level++;
      s.gifts.push(GIFTS[(s.level - 2) % GIFTS.length]);
      result.levels++;
    }
    if (result.levels) {
      s.spawnIn = Math.min(s.spawnIn, 0.3); // the gift sets off at once
      this.events.push({ type: 'level', level: s.level });
    }
    return result;
  }

  // ---------------------------------------------------------------- time

  /**
   * Move the game on by `dt` seconds.
   * @param {number} dt
   * @param {{busy?: boolean}} [input] busy: the player is part-way through a
   *   word, so a countdown that has run out waits for them to let go
   */
  update(dt, { busy = false } = {}) {
    const { s } = this;
    if (s.over) return;
    s.time += dt;
    this.#fall(dt);
    this.#fly(dt);

    const stuck = s.bees.some((bee) => bee.waiting);
    if (stuck !== s.full) {
      s.full = stuck;
      this.events.push({ type: stuck ? 'full' : 'freed' });
    }
    if (stuck) {
      s.grace -= dt;
      if (s.grace <= 0 && (!busy || s.grace < -2)) {
        s.grace = 0;
        s.over = true;
        this.events.push({ type: 'over' });
      }
    } else {
      s.grace = Math.min(this.tuning.grace, Math.max(0, s.grace) + dt * this.tuning.graceRefill);
    }
  }

  #fall(dt) {
    const { gravity } = this.tuning;
    for (let col = 0; col < COLS; col++) {
      let floor = 0;
      this.s.columns[col].forEach((tile, row) => {
        if (tile.y > row) {
          if (tile.hold > 0) {
            tile.hold -= dt;
          } else {
            tile.vy += gravity * dt;
            tile.y -= tile.vy * dt;
          }
          tile.y = Math.max(tile.y, floor);
          if (tile.y <= row) {
            this.events.push({ type: 'land', id: tile.id, col, row, speed: tile.vy });
            tile.y = row;
            tile.vy = 0;
            tile.hold = 0;
          } else if (tile.y === floor) {
            tile.vy = 0;
          }
        } else {
          tile.hold = 0;
        }
        floor = tile.y + 1;
      });
    }
  }

  #fly(dt) {
    const { s, tuning } = this;

    s.spawnIn -= dt;
    const coming = this.count + s.bees.length;
    const low = coming < tuning.lowTiles || this.#isWordless();
    const gap = low ? Math.min(this.pace, coming < tuning.bareTiles ? tuning.swarm : tuning.hurry) : this.pace;
    if (low) s.spawnIn = Math.min(s.spawnIn, gap);
    if (s.spawnIn <= 0 && coming < CELLS + tuning.spare && !s.bees.some((bee) => bee.waiting)) {
      this.#sendBee(low);
      s.spawnIn += gap;
    }
    s.spawnIn = Math.max(s.spawnIn, 0);

    for (const bee of s.bees) {
      bee.in = Math.max(0, bee.in - dt);
      if (bee.in > 0) continue;
      // One that waited stood in line, not over its column, so it flies there first.
      if (bee.waiting || this.#isTaken(bee)) {
        const col = this.#pickColumn(bee);
        if (col === null) {
          bee.waiting = true;
          continue;
        }
        bee.waiting = false;
        bee.col = col;
        bee.in = 0.3;
        continue;
      }
      const from = dropHeight(bee.col);
      const before = s.columns[bee.col].at(-1);
      if (before && before.y + 1 > from) continue; // hold on until that one has fallen clear
      const tile = this.#addTile(bee.col, bee.ch, from, bee.power);
      bee.done = true;
      this.events.push({ type: 'drop', bee: bee.id, id: tile.id, col: bee.col, power: tile.power });
    }
    if (s.bees.some((bee) => bee.done)) s.bees = s.bees.filter((bee) => !bee.done);
  }

  #sendBee(hurry) {
    const { s } = this;
    const col = this.#pickColumn() ?? Math.floor(this.random() * COLS);
    const power = s.gifts.shift() ?? null;
    let lead = hurry ? 0.7 : Math.min(2.2, Math.max(0.9, this.pace * 1.05));
    if (power) lead = 1.8; // time to see what the gift is
    const bee = {
      id: s.nextId++,
      ch: this.#letterFor(col),
      power,
      col,
      in: lead,
      lead,
      side: this.random() < 0.5 ? -1 : 1,
      waiting: false,
    };
    s.bees.push(bee);
    this.events.push({ type: 'bee', id: bee.id });
  }

  /** Is there no cell for it in its column? Bees that set off earlier go first. */
  #isTaken({ id, col }) {
    const ahead = this.s.bees.filter((bee) => bee.col === col && bee.id < id && !bee.done);
    return this.s.columns[col].length + ahead.length >= ROWS;
  }

  /** One of the lowest columns, so the hive fills evenly. Null when full. */
  #pickColumn(except = null) {
    let lowest = ROWS;
    let picks = [];
    for (let col = 0; col < COLS; col++) {
      let height = this.#stackHeight(col);
      if (except && except.col === col) height--;
      if (height < lowest) {
        lowest = height;
        picks = [];
      }
      if (height === lowest && height < ROWS) picks.push(col);
    }
    return picks.length ? picks[Math.floor(this.random() * picks.length)] : null;
  }
}

function isValidState(s) {
  try {
    return s.v === 1 && !s.over
      && s.columns.length === COLS
      && s.columns.every((column) => column.length <= ROWS
        && column.every((tile) => tile.ch in VALUES && Number.isFinite(tile.y) && Number.isInteger(tile.id)))
      && Array.isArray(s.bees) && s.bees.every((bee) => bee.ch in VALUES && bee.col >= 0 && bee.col < COLS)
      && (s.gifts === undefined || (Array.isArray(s.gifts) && s.gifts.every((power) => GIFTS.includes(power))))
      && [s.score, s.level, s.cleared, s.grace, s.spawnIn, s.seed, s.nextId].every(Number.isFinite)
      && s.level >= 1;
  } catch {
    return false;
  }
}
