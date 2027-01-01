// The rules of the game. No drawing, no sound, no browser: everything here
// runs the same in Node, which is how the tests and simulated games use it.
//
// `game.s` is the whole game state and stays plain JSON, so saving a game is
// JSON.stringify(game.s). Things worth showing or hearing are pushed to
// `game.events`, which the page empties every frame.
//
// There are two kinds of game. The endless one speeds up until you lose. A
// level from the map has a goal to reach and perks that bend these rules:
// `game.rules` is what perks.js makes of them.

import { doesFor, isAbout, kinds, pickChallenge } from './challenges.js';
import { GOALS } from './goals.js';
import { HAPPENINGS } from './happenings.js';
import { COLS, ROWS, CELLS, apart, around, dropHeight, lines, touching, within } from './hex.js';
import { DUOS, JOKER, affinity, isLetters, pickLetter, worth } from './letters.js';
import { findWords } from './lexicon.js';
import { PERKS, rulesFor } from './perks.js';

/** Shorter words never make a power letter, whatever the level. */
export const LONG = 5;
/** Word length -> the power it gives to a letter nearby. Longest rule first. */
const POWERS = [
  { from: 7, power: 'queen' },
  { from: 6, power: 'bolt' },
  { from: LONG, power: 'bomb' },
];
/**
 * The same with the rules of a level. With Power Surge five letters bring
 * lightning, and no word a bomb. Where only odd or only even lengths count, the
 * Queen may take one letter more, and a power of the other kind never comes.
 */
export const powersWith = ({ powers, sooner, odd }) => {
  const counts = (length) => length >= LONG && (odd === null || odd === (length % 2 === 1));
  return (powers ? POWERS : []).map(({ from, power }) => ({ from: from - sooner, power }))
    .map(({ from, power }) => ({ from: power === 'queen' && !counts(from) ? from + 1 : from, power }))
    .filter(({ from }) => counts(from));
};
/** The fewest letters that make one there, or undefined when no word does. */
export const fewestFor = (rules) => powersWith(rules).at(-1)?.from;
/** How many letters it takes to make this one there, or undefined when no word does. */
export const lettersFor = (power, rules) => powersWith(rules).find((one) => one.power === power)?.from;
/** What a word of this length makes there, or null. */
export const powerFor = (length, rules) => powersWith(rules).find(({ from }) => length >= from)?.power ?? null;

/** In the endless game each new level brings one of these, over and over. */
export const GIFTS = ['bomb', 'bolt', 'bomb', 'queen'];

/** What can sit in a cell besides a letter. */
const THINGS = ['rock', 'goo', 'baby'];

/** Seconds between the letters of a word as they go, one after another. */
export const RIPPLE = 0.025;

export const TUNING = {
  // Seconds between letters in the endless game, by level. After the table it
  // shrinks by `tail`, fast enough that nobody can keep up for ever.
  pace: [2.7, 2.1, 1.68, 1.36, 1.1, 0.9, 0.75, 0.63, 0.54, 0.46],
  tail: 0.86,
  fastest: 0.15,
  goal: (level) => 18 + 4 * level,
  // On a level of the map the bees keep one pace, but after this many seconds
  // they slowly speed up, so that it cannot go on for ever.
  restless: 330,
  // Below this many letters, or with no word left to find, the bees hurry, so
  // nobody has to wait or hunt in vain. They stop as soon as there are as many.
  lowTiles: 21,
  hurry: 0.38,
  // Nearly empty, usually after a queen: a whole swarm brings the next ones.
  bareTiles: 12,
  swarm: 0.14,
  // Bees sent beyond the last free cell. The shortest word, "quit" with its Qu
  // tile, frees two cells, so any word made in time stops the countdown. With
  // tiles like TH and ING a word may free only one, so there it is one bee.
  spare: 2,
  // Time used on a full hive comes back at this many seconds a second, so each
  // warning is a little tighter.
  graceRefill: 0.25,
  blastPoints: 40,
  boom: 0.65, // how much of the hive a completed challenge blows up
  // Seconds until the endless game brings its first challenge, and the next.
  askFirst: 5,
  askNext: 12,
  helpAt: 0.7, // how full the hive is when help comes for someone who keeps losing
  stuck: 1, // seconds without anything to spell before the hive is shuffled
  // Seconds on its last letter before a baby bee wriggles past. At the floor a
  // letter touches few others, so often no word goes through it.
  wriggle: 12,
  tick: 22, // seconds to use a ticking letter
  fickle: 4, // seconds between changes of a fickle one
};

/** Can this be part of a word? */
const isUsable = (tile) => !tile.what && !tile.ice;
const isWild = (tile) => tile.power === 'queen' || tile.ch === JOKER;
/** What a letter scores that is left when a level is won. */
const leftover = ({ power }) => (power ? 200 : 40);
const total = (n) => Array.from({ length: n }, (_, i) => i);

/** Everything that came after the first version, so that older saves have it. */
const newer = () => ({
  gifts: [], // powers for the next bees to bring
  stage: null, // the level of the map being played, from levels.js
  goal: null, // how far along its goal is
  won: false,
  asks: [], // challenges: the two of the level, or the one the endless game has on offer
  askIn: TUNING.askFirst,
  asked: [], // the kinds of the last few it offered
  clocks: {}, // seconds until the next of each happening
  owed: 0, // letters on their way whatever the pace
  frozen: 0, // seconds the bees stay away
  dark: 0, // seconds until the light is back
  daylight: 0,
  burst: false, // the second chance has been used
  twin: '',
  last: '', // the word made last
  times: [], // when the last few were made
  run: 0, // how many came quickly, one after another
  helped: false, // the help has come
  stuckFor: 0,
});

export class Game {
  #searched = '';
  #wordless = false;
  #changes = 0; // times that letters changed without any coming or going

  constructor(lexicon, state, tuning = TUNING) {
    this.lexicon = lexicon;
    this.s = state;
    this.tuning = tuning;
    this.rules = rulesFor(state.stage?.perks);
    this.open = total(COLS).slice(this.rules.closed, COLS - this.rules.closed); // columns in use
    this.cells = this.open.length * this.rules.rows;
    this.events = [];
  }

  /** @param {{seed?: number, stage?: object, tuning?: object}} [options] stage: a level from levels.js */
  static create(lexicon, { seed = 1, stage = null, tuning = TUNING } = {}) {
    const game = new Game(lexicon, {
      ...newer(),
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
      made: { bomb: 0, bolt: 0, queen: 0 },
      full: false,
      over: false,
      stage,
      askIn: tuning.askFirst,
    }, tuning);
    const { s, rules } = game;
    s.grace = rules.grace;
    s.gifts = [...rules.start];
    if (rules.rhythm === 'turns') s.owed = s.gifts.length; // no other bee would come yet
    s.daylight = rules.sunset ? stage.sun : 0;
    game.#fill();
    if (stage) {
      s.asks = (stage.asks ?? []).map((ask) => ({ ...ask, have: 0, done: false }));
      s.goal = { ...structuredClone(stage.goal), have: 0 };
      GOALS[s.goal.type].start?.(s.goal);
      if (s.goal.type === 'babies') game.#placeBaby();
    }
    return game;
  }

  /** Rebuild a saved game, or return null if the save is not usable. */
  static restore(lexicon, saved, tuning = TUNING) {
    if (!isValidState(saved)) return null;
    // Before the challenges of a level were fixed there was one at a time, `ask`.
    const { ask, stars, ...state } = structuredClone(saved);
    if (state.stage && stars !== undefined) return null; // that level has changed
    if (ask) state.asks = [{ ...ask, need: 1, have: 0 }];
    if (!dropHoney(state)) return null;
    return new Game(lexicon, Object.assign(newer(), state), tuning);
  }

  random = () => {
    const s = this.s;
    s.seed = (s.seed + 0x6d2b79f5) | 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  oneOf(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  emit(event) {
    this.events.push(event);
  }

  // ---------------------------------------------------------------- board

  get count() {
    return this.s.columns.reduce((n, column) => n + column.length, 0);
  }

  /** Letters to spell before the next level of the endless game. */
  get goal() {
    return this.tuning.goal(this.s.level);
  }

  /** Letters that the goal of the level still needs. */
  get wanted() {
    const { goal } = this.s;
    return (goal && GOALS[goal.type].wants?.(goal)) ?? [];
  }

  /** Seconds between letters. */
  get pace() {
    const { rhythm } = this.rules;
    if (rhythm === 'turns') return Infinity;
    return this.steady * (rhythm === 'waves' ? 1.9 : 1);
  }

  /** The same, before the rhythm of the level has its say. */
  get steady() {
    const { s, rules, tuning } = this;
    if (s.stage) {
      const minutes = s.time / 60;
      const late = Math.max(0, s.time - tuning.restless) / 60;
      return Math.max(tuning.fastest, s.stage.pace / rules.speed / (1 + rules.speedUp * minutes) / (1 + 0.35 * late));
    }
    const { pace, tail, fastest } = tuning;
    const i = s.level - 1;
    if (i < pace.length) return pace[i];
    return Math.max(fastest, pace[pace.length - 1] * tail ** (i - pace.length + 1));
  }

  /** Everything in the hive, as { tile, col, row }. */
  tiles() {
    return this.s.columns.flatMap((column, col) => column.map((tile, row) => ({ tile, col, row })));
  }

  tileAt(col, row) {
    return this.s.columns[col]?.[row] ?? null;
  }

  /** What touches a cell. */
  near(col, row) {
    return around(col, row).map(([c, r]) => ({ tile: this.tileAt(c, r), col: c, row: r })).filter(({ tile }) => tile);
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

  /** A letter with nothing special about it yet. */
  isPlain({ tile }) {
    return isUsable(tile) && !isWild(tile) && !tile.power && !tile.gold && !tile.hidden;
  }

  /** Can the finger pick it? */
  canPick(id) {
    const spot = this.find(id);
    return Boolean(spot) && isUsable(spot.tile);
  }

  /** A mystery letter shows itself for good once touched. */
  reveal(id) {
    const { tile } = this.find(id);
    if (tile.hidden) delete tile.hidden;
  }

  #addTile(col, y, { ch, power = null, ...rest }, below = false) {
    const tile = { id: this.s.nextId++, ch, power, y, vy: 0, hold: 0, ...rest };
    if (below) this.s.columns[col].unshift(tile);
    else this.s.columns[col].push(tile);
    return tile;
  }

  /** A new letter under everything else in a column. */
  pushUp(col) {
    this.#addTile(col, -1, this.#newTile(col, 0), true);
  }

  /** Turn a letter into a stone or goo, where it is. */
  become(tile, what) {
    for (const key of ['tick', 'fickle', 'hidden', 'gold', 'ice']) delete tile[key];
    Object.assign(tile, { what, ch: '', power: null });
    this.#changes++;
  }

  #lettersInPlay() {
    return [...this.tiles().map(({ tile }) => tile.ch), ...this.s.bees.map((bee) => bee.ch)];
  }

  /** Letters the goal or a challenge asks for come more often, above all when there is none. */
  #wishes(inPlay) {
    const { rules } = this;
    const more = { ...rules.more };
    const favour = (letter, times) => { more[letter] = (more[letter] ?? 1) * times; };
    for (const letter of new Set(this.wanted)) {
      favour(letter, inPlay.includes(letter) ? 1.6 : 5);
    }
    for (const ch of this.#asked()) favour(ch, inPlay.includes(ch) ? 1.4 : 4);
    return { ...rules, more, help: rules.min >= 5 ? 1 : rules.min === 4 ? 0.8 : 0.6 };
  }

  #letterFor(col, row = this.#stackHeight(col)) {
    const beside = around(col, row).map(([c, r]) => this.tileAt(c, r)?.ch ?? null);
    const inPlay = this.#lettersInPlay();
    return pickLetter(this.random, inPlay, beside, this.#wishes(inPlay));
  }

  /** What comes next in a column: a letter, now and then one with a twist. */
  #newTile(col, row = this.#stackHeight(col)) {
    const { s, rules } = this;
    const chance = (p) => p > 0 && this.random() < p;
    const things = (what) => this.tiles().filter(({ tile }) => tile.what === what).length;
    if (chance(rules.rocks) && things('rock') < 9) return { ch: '', what: 'rock' };
    if (chance(rules.goo) && things('goo') < 6) return { ch: '', what: 'goo' };

    const tile = { ch: this.#letterFor(col, row) };
    // Never many wild ones at once: each makes looking for words far slower.
    if (chance(rules.jokers) && this.tiles().filter((spot) => isWild(spot.tile)).length < 4) tile.ch = JOKER;
    else if (chance(rules.ings)) tile.ch = 'ing';
    else if (chance(rules.duos)) tile.ch = this.#duoFor(col, row) ?? tile.ch;
    if (rules.twins) {
      if (s.twin) [tile.ch, s.twin] = [s.twin, ''];
      else s.twin = tile.ch;
    }
    if (chance(rules.ice)) tile.ice = true;
    else if (chance(rules.ticking)) tile.tick = this.tuning.tick;
    else if (chance(rules.mystery)) tile.hidden = true;
    if (chance(rules.fickle) && tile.ch.length === 1 && tile.ch !== JOKER) tile.fickle = this.tuning.fickle;
    return tile;
  }

  /** The best of a few two-letter tiles for this spot. */
  #duoFor(col, row) {
    const { only, missing } = this.rules;
    const beside = around(col, row).map(([c, r]) => this.tileAt(c, r)?.ch ?? null);
    const fits = (duo) => beside.reduce((sum, ch) => sum + affinity(duo, ch), 0);
    return [0, 1, 2].map(() => this.oneOf(DUOS))
      .filter((duo) => [...duo].every((ch) => !missing.includes(ch) && (!only || only.includes(ch))))
      .sort((a, b) => fits(b) - fits(a))[0];
  }

  /** The letters that challenges ask for by name. */
  #asked() {
    return this.#open().flatMap(({ letter, chunk = '' }) => [...(letter ?? chunk)]);
  }

  /** How much a letter helps to make words: rare ones and ones that crowd the hive do not. */
  usefulness({ ch }) {
    if ([this.rules.must, ...this.wanted, ...this.#asked()].some((letter) => letter && ch.includes(letter))) return 99;
    const same = this.#lettersInPlay().filter((other) => other === ch).length;
    return -worth(ch) - same * 0.8;
  }

  /** Height of a column once every bee already heading there has dropped. */
  #stackHeight(col) {
    let height = this.s.columns[col].length;
    for (const bee of this.s.bees) if (bee.col === col) height++;
    return height;
  }

  /** The opening board: the best of a few deals, so there is plenty to find. */
  #fill() {
    const { s, rules } = this;
    let best = null;
    for (let deal = 0; deal < 12; deal++) {
      s.columns = Array.from({ length: COLS }, () => []);
      for (let row = 0; row < rules.startRows; row++) {
        for (const col of this.open) {
          this.#addTile(col, row + ROWS + 1 + row * 0.5 + col * 0.18, this.#newTile(col, row));
        }
      }
      const words = this.words({ max: 6, limit: 65 });
      const good = words.length + (words.some(({ word }) => word.length >= 5) ? 20 : 0);
      if (!best || good > best.good) best = { good, columns: s.columns };
      if (good >= 65) break;
    }
    s.columns = best.columns;
  }

  /** A baby bee, on top of the tallest column that has room. */
  #placeBaby() {
    const { s } = this;
    s.goal.sent++;
    const col = this.#babyColumn();
    this.#addTile(col, s.columns[col].length + ROWS + 3, { ch: '', what: 'baby' });
  }

  #babyColumn() {
    const free = this.open.filter((col) => this.#stackHeight(col) < this.rules.rows);
    if (!free.length) return null;
    const tallest = Math.max(...free.map((col) => this.#stackHeight(col)));
    return this.oneOf(free.filter((col) => this.#stackHeight(col) === tallest));
  }

  // ---------------------------------------------------------------- words

  /** The letters that can be used, as a graph for findWords. `plain` leaves out wild ones. */
  graph(plain) {
    const cells = [];
    const index = Array(CELLS).fill(-1);
    for (const { tile, col, row } of this.tiles()) {
      if (!isUsable(tile) || (plain && isWild(tile))) continue;
      index[col * ROWS + row] = cells.length;
      cells.push({ id: tile.id, letters: isWild(tile) ? null : tile.ch, links: [], col, row });
    }
    for (const cell of cells) {
      for (const [c, r] of around(cell.col, cell.row)) {
        const link = index[c * ROWS + r];
        if (link !== -1) cell.links.push(link);
      }
    }
    return cells;
  }

  /**
   * Words on the board right now that count here: [{ word, path: tile ids }].
   * With `plain`, only those without a wild tile. The others can be thousands and
   * take seconds to find, so ask for them with a low `max` or `limit`.
   */
  words({ plain = false, ...options } = {}) {
    const { rules } = this;
    const cells = this.graph(plain);
    return findWords(this.lexicon, cells, {
      ...options, min: Math.max(options.min ?? 0, rules.min), accept: (word) => !this.#objection(word),
    }).map(({ word, path }) => ({ word, path: (rules.backwards ? path.reverse() : path).map((i) => cells[i].id) }));
  }

  /**
   * A word for the bees to point out to someone who is new or stuck: a short one
   * that everybody knows, and that does the most for the goal of the level.
   * Returns its path, or null. `random` is not the game's own, as looking for a
   * hint must not change what comes next.
   */
  hint(random = Math.random) {
    const { goal } = this.s;
    const max = Math.max(4, this.rules.min + 1, goal?.type === 'powers' ? fewestFor(this.rules) : goal?.size ?? 0);
    const isKnown = ({ word }) => this.lexicon.suggests(word);
    const plain = this.#everyday(max);
    const uses = plain.map(({ path }) => (goal && GOALS[goal.type].helps?.(goal, this.preview(path), this)) ?? 0);
    const most = Math.max(...uses);
    // One with a wild tile is hard to read, so only when there is no other.
    const words = plain.length ? plain.filter((_, i) => uses[i] === most)
      : this.words({ max, limit: 99 }).filter(isKnown).filter(({ path }) => path.every((id) => this.find(id).tile.power !== 'queen'));
    const longer = words.filter(({ word }) => word.length > 3);
    const pool = longer.length && random() < 0.4 ? longer : words;
    return pool[Math.floor(random() * pool.length)]?.path ?? null;
  }

  /** The words on the board that everybody knows, without wild tiles. */
  #everyday(max) {
    return this.words({ max, plain: true }).filter(({ word }) => this.lexicon.suggests(word));
  }

  /** True when nothing on the board can be spelled. */
  #isWordless() {
    const { s } = this;
    // Changes whenever the letters do.
    const board = `${s.nextId} ${this.count} ${s.words} ${this.#changes}`;
    if (board !== this.#searched) {
      this.#searched = board;
      this.#wordless = this.words({ limit: 1 }).length === 0;
    }
    return this.#wordless;
  }

  /** True when there is so little to spell that the bees should not rest. */
  #needsLetters() {
    return this.count < this.tuning.bareTiles * this.cells / CELLS || this.#isWordless();
  }

  /** Why a real word does not count on this level, for the player to read, or ''. */
  #objection(word) {
    const { rules, s } = this;
    if (word.length < rules.min) return `${rules.min} letters or more`;
    if (rules.odd === true && word.length % 2 === 0) return '3, 5, 7 or 9 letters';
    if (rules.odd === false && word.length % 2 === 1) return '4, 6, 8 or 10 letters';
    if (rules.must && !word.includes(rules.must)) return `No ${rules.must.toUpperCase()} in it`;
    if (rules.noEnd && word.endsWith(rules.noEnd)) return `Can’t end in ${rules.noEnd.toUpperCase()}`;
    if (rules.allDifferent && new Set(word).size < word.length) return 'A letter comes twice';
    if (rules.newLength && s.last.length === word.length) return `Not ${word.length} letters again`;
    return '';
  }

  /** What each tile spells, with null for one that can be any letter. */
  parts(path) {
    return path.map((id) => this.find(id).tile).map((tile) => (isWild(tile) ? null : tile.ch));
  }

  /** Each letter must touch the one before it, and none can be used twice. */
  #isConnected(path, spots) {
    return new Set(path).size === path.length && spots.every((spot, i) => i === 0 || touching(spots[i - 1], spot));
  }

  /**
   * What a dragged path spells and what it would earn, without playing it.
   * `asks` is how much it does for each challenge, and `done` lists the ones it
   * would complete. When it is no word, `why` says so in a few words for the
   * player.
   * @param {number[]} path tile ids in the order they were touched
   */
  preview(path) {
    const { rules, s } = this;
    const spots = path.map((id) => this.find(id));
    if (spots.some((spot) => !spot || !isUsable(spot.tile))) return { ok: false, text: '', length: 0, why: '' };
    const parts = this.parts(path);
    const spelled = rules.backwards ? [...parts].reverse() : parts;
    const length = parts.reduce((n, part) => n + (part ? part.length : 1), 0);
    const fail = (why) => ({ ok: false, text: spelled.map((part) => part ?? '?').join(''), length, why });
    if (length < rules.min) return fail(`${rules.min} letters or more`);
    if (!this.#isConnected(path, spots)) return fail('Not in our list');

    const value = parts.reduce((n, part) => n + (part ? worth(part) : 1), 0);
    const play = {
      ok: true,
      text: '',
      length,
      spots,
      letters: [], // what each tile of the path stands for
      points: 10 * value * (length - 2),
      power: powerFor(length, rules),
    };
    const counts = (word) => !this.#objection(word);
    play.text = this.#wildWord(spelled, counts) ?? this.lexicon.match(spelled, counts);
    if (!play.text) {
      const known = this.lexicon.match(spelled);
      if (known) return fail(this.#objection(known));
      return fail(rules.backwards && this.lexicon.match(parts) ? 'Spell it backwards' : 'Not in our list');
    }
    let at = 0;
    play.letters = spelled.map((part) => play.text.slice(at, (at += part ? part.length : 1)));
    if (rules.backwards) play.letters.reverse();
    if (this.#open().some((ask) => isAbout(ask) === 'blasts')) {
      const chain = this.#reach(play);
      play.gone = [...chain.gone.values()];
      play.total = this.#worth(play, chain).points;
    }
    play.asks = s.asks.map((ask) => (ask.done ? 0 : doesFor(ask, play, this)));
    play.done = total(s.asks.length).filter((i) => play.asks[i] && s.asks[i].have + play.asks[i] >= s.asks[i].need);
    return play;
  }

  /** Challenges that are still to be done. */
  #open() {
    return this.s.asks.filter(({ done }) => !done);
  }

  /**
   * Which word a wild tile makes: one that helps with a challenge or fills a
   * place in the word to collect, best of all both. Null when no word does either.
   */
  #wildWord(spelled, counts) {
    if (!spelled.includes(null)) return null;
    const { wanted } = this;
    const asks = this.#open().filter((ask) => isAbout(ask) === 'letters');
    const meets = (word) => asks.some((ask) => doesFor(ask, { text: word }, this));
    const helps = (word) => {
      let at = 0;
      return this.lexicon.suggests(word) && spelled.some((part) => {
        const letter = word[at];
        at += part ? part.length : 1;
        return part === null && wanted.includes(letter);
      });
    };
    const find = (...tests) => this.lexicon.match(spelled, (word) => counts(word) && tests.every((test) => test(word)));
    return (asks.length && ((wanted.length && find(meets, helps)) || find(meets))) || (wanted.length && find(helps)) || null;
  }

  /** How many words in a row have come quickly, with one made now. */
  #streak() {
    const { s } = this;
    return s.time - (s.times.at(-1) ?? -9) < 5 ? s.run + 1 : 1;
  }

  /** All that a word takes along: blasts set each other off, and what sits beside it breaks. */
  #reach({ spots, text }) {
    const { rules } = this;
    const chain = this.#chain();
    spots.forEach((spot, i) => chain.take(spot, i * RIPPLE, 'word', 0.04));
    if (rules.vowelBlast && 'aeiou'.includes(text[0])) chain.setOff('bomb', spots[0], 0.08);
    if (rules.doubleBlast && /(.)\1/.test(text)) chain.setOff('bomb', spots[Math.floor(spots.length / 2)], 0.08);
    if (rules.streak && this.#streak() % 3 === 0) chain.setOff('bolt', spots.at(-1), 0.12);
    chain.run();
    for (const { col, row } of spots) {
      for (const beside of this.near(col, row)) {
        const { what } = beside.tile;
        if (what === 'rock' || what === 'goo') chain.take(beside, 0.1, 'crack');
      }
    }
    return chain;
  }

  /** What a word earns with everything that goes along. */
  #worth(play, { gone }) {
    const extra = [...gone.values()].filter(({ cause }) => cause !== 'word').length;
    return { extra, points: play.points + extra * this.tuning.blastPoints };
  }

  /**
   * The letter that gets the power of a long word: one that touches the word if
   * there is any, and the nearest to its end of those. Null when none is left.
   */
  #heir(spots, gone) {
    const last = spots.at(-1);
    let best = null;
    for (const spot of this.tiles()) {
      const { tile, row } = spot;
      if (gone.has(tile.id) || !this.isPlain(spot) || !this.isSettled(tile, row)) continue;
      const fromWord = Math.min(...spots.map((other) => apart(spot, other)));
      const far = fromWord * 99 + apart(spot, last) + worth(tile.ch) / 99; // of two as near, the handier letter
      if (!best || far < best.far) best = { ...spot, far };
    }
    return best;
  }

  /** Play a path. Returns the preview, plus what happened when it was a word. */
  submit(path) {
    const { s, rules, tuning } = this;
    if (s.over) return { ok: false, text: '', length: 0, why: '' };
    const play = this.preview(path);
    if (!play.ok) {
      if (rules.strict && play.length >= 3) {
        s.owed += rules.strict;
        play.strict = true;
      }
      return play;
    }
    const { spots, power } = play;
    const chain = this.#reach(play);
    const own = this.#worth(play, chain);
    s.run = play.streak = this.#streak();
    s.times = [...s.times, s.time].slice(-6);
    s.words++;
    s.last = play.text;

    const thawed = [];
    for (const { col, row } of spots) {
      for (const beside of this.near(col, row)) {
        if (!beside.tile.ice || chain.gone.has(beside.tile.id)) continue;
        delete beside.tile.ice;
        thawed.push(beside);
      }
    }

    // The word goes, all of it, and a letter nearby gets the power. No blast
    // takes that one. With none left, the next bee brings the power.
    const heir = power && this.#heir(spots, chain.gone);
    if (heir) chain.gone.set(heir.tile.id, null);
    const boom = play.done.length ? this.#boom(chain, spots.at(-1)) : null;
    if (heir) {
      chain.gone.delete(heir.tile.id);
      for (const key of ['tick', 'fickle']) delete heir.tile[key];
      heir.tile.power = power;
    } else if (power) this.gift(power);
    if (power) s.made[power]++;

    // The number at the word is what counts for a challenge, so the points of the
    // boom are kept apart. But power letters that it sets off have been used.
    const all = this.#worth(play, chain);
    if (boom) boom.points = all.points - own.points;
    const gone = this.#clear(chain);
    s.asks.forEach((ask, i) => {
      if (ask.done) return;
      if (boom && ask.kind === 'power') play.asks[i] = doesFor(ask, { ...play, gone }, this);
      ask.have = Math.min(ask.need, ask.have + play.asks[i]);
      if (ask.have < ask.need) return;
      ask.done = true;
      if (!play.done.includes(i)) play.done.push(i);
    });
    this.#score(all.points, Boolean(boom));
    s.letters += gone.length;
    if (!s.best || own.points > s.best.points) s.best = { word: play.text, points: own.points };
    if (play.text.length > s.longest.length) s.longest = play.text;

    const result = {
      ...play,
      ...own,
      blasts: chain.blasts,
      gone,
      thawed,
      boom,
      charged: heir ? heir.tile.id : null, // the letter that got the power
      levels: 0,
      filled: [], // places of the goal's words that this one filled
    };
    if (play.length >= 5 && rules.freeze && !this.#needsLetters()) {
      s.frozen = rules.freeze;
      this.emit({ type: 'frozen' });
    }
    if (rules.rhythm === 'turns') s.owed += s.stage.perWord ?? 4;

    if (s.goal) this.#onGoal('onWord', result);
    else {
      this.#levelUp(result);
      if (boom) {
        this.#dropAsk();
        s.askIn = tuning.askNext;
      }
    }
    return result;
  }

  /**
   * Only letters spelled in words count towards the next level, so a big blast
   * is a pure relief and never makes the endless game faster.
   */
  #levelUp(result) {
    const { s } = this;
    s.cleared += result.length;
    while (s.cleared >= this.goal) {
      s.cleared -= this.goal;
      s.level++;
      this.gift(GIFTS[(s.level - 2) % GIFTS.length]);
      result.levels++;
    }
    if (result.levels) this.emit({ type: 'level', level: s.level });
  }

  /** Have the next bee bring a power letter, and set off at once. */
  gift(power) {
    const { s } = this;
    s.gifts.push(power);
    s.spawnIn = Math.min(s.spawnIn, 0.3);
    if (this.rules.rhythm === 'turns') s.owed++; // no other bee would come yet
  }

  /** Someone who keeps losing gets help when the hive fills up, as they would use it at once. */
  #sendHelp() {
    const { s } = this;
    if (s.helped || !s.stage?.help?.length || this.count < this.cells * this.tuning.helpAt) return;
    s.helped = true;
    for (const power of s.stage.help) this.gift(power);
  }

  // --------------------------------------------------------------- blasts

  /** Collects everything that goes at once. Blasts set off the powers they reach. */
  #chain() {
    const gone = new Map(); // tile id -> { col, row, tile, delay, cause }
    const blasts = [];
    let done = 0;
    const chain = {
      gone,
      blasts,
      setOff: (power, { col, row }, delay) => blasts.push({ power, col, row, delay }),
      take: ({ tile, col, row }, delay, cause, wait = 0.06) => {
        if (!tile || gone.has(tile.id) || tile.what === 'baby') return;
        gone.set(tile.id, { col, row, tile, delay, cause });
        if (tile.power) chain.setOff(tile.power, { col, row }, delay + wait);
      },
      run: () => {
        for (; done < blasts.length; done++) {
          const { power, col, row, delay } = blasts[done];
          const hit = (c, r, after) => chain.take({ tile: this.tileAt(c, r), col: c, row: r }, delay + after, power);
          if (power === 'bomb') {
            for (const [c, r] of within(col, row, this.rules.bombReach)) hit(c, r, apart({ col, row }, { col: c, row: r }) * 0.04);
          } else if (power === 'bolt') {
            for (const cell of lines(col, row)) hit(cell.col, cell.row, cell.distance * 0.028);
          } else if (power === 'queen') {
            for (const { col: c, row: r } of this.tiles()) hit(c, r, apart({ col, row }, { col: c, row: r }) * 0.04);
          }
        }
      },
    };
    return chain;
  }

  /** The reward for a challenge: most of the hive goes, from here outwards. */
  #boom(chain, { col, row }, share = this.tuning.boom) {
    const left = this.tiles().filter(({ tile }) => !chain.gone.has(tile.id) && tile.what !== 'baby')
      .map((spot) => ({ ...spot, far: apart(spot, { col, row }) }))
      .sort((a, b) => a.far - b.far);
    const start = 0.34;
    for (const spot of left.slice(0, Math.max(12, Math.ceil(left.length * share)))) {
      chain.take(spot, start + spot.far * 0.045, 'boom');
    }
    chain.run();
    return { col, row, delay: start };
  }

  /** Take everything in a chain off the board. The letters above wait, then fall. */
  #clear({ gone }) {
    const { s } = this;
    s.columns = s.columns.map((column) => {
      let wait = 0;
      return column.filter((tile) => {
        const entry = gone.get(tile.id);
        if (entry) {
          wait = Math.max(wait, entry.delay + 0.06);
          return false;
        }
        if (wait) tile.hold = Math.max(tile.hold, wait);
        return true;
      });
    });
    const list = [...gone.values()];
    if (s.goal) this.#onGoal('onClear', list);
    return list;
  }

  /** A blast that no word asked for, such as lightning in a storm. */
  blast(why, { spots = [], powers = [], boom = null }) {
    const chain = this.#chain();
    for (const spot of spots) chain.take(spot, 0, why);
    for (const { power, ...at } of powers) chain.setOff(power, at, 0);
    chain.run();
    const big = boom && this.#boom(chain, boom);
    const gone = this.#clear(chain);
    const points = gone.length * this.tuning.blastPoints;
    this.emit({ type: 'blast', why, gone, blasts: chain.blasts, points, boom: big });
    this.#score(points);
  }

  /** One letter is carried off, or drips away. */
  take({ tile, col, row }, by) {
    const column = this.s.columns[col];
    column.splice(row, 1);
    this.emit({ type: 'taken', by, tile, col, row });
    if (this.s.goal && !tile.what) this.#onGoal('onClear', [{ tile, col, row }]);
  }

  /**
   * Deal the letters out again, so that there is something to spell. A few
   * letters change if they have to.
   */
  shuffle(why) {
    const { s } = this;
    const slots = this.tiles().filter(({ tile, row }) => !tile.what && Math.abs(tile.y - row) < 0.45);
    if (slots.length < 4) return;
    const moves = slots.map(({ tile, col }) => ({ id: tile.id, col, y: tile.y }));
    const place = (order) => order.forEach((tile, i) => { s.columns[slots[i].col][slots[i].row] = tile; });
    let best = null;
    for (let i = 0; i < 24; i++) {
      const order = slots.map(({ tile }) => tile);
      for (let k = order.length - 1; k > 0; k--) {
        const j = Math.floor(this.random() * (k + 1));
        [order[k], order[j]] = [order[j], order[k]];
      }
      place(order);
      const n = this.words({ max: 7, limit: 12 }).length;
      if (!best || n > best.n) best = { n, order };
      if (best.n >= 12) break;
      if (i > 11 && !best.n) { // this lot will never do
        const plain = order.filter((tile) => !tile.power && !tile.gold);
        if (plain.length) this.oneOf(plain).ch = this.#letterFor(this.oneOf(this.open));
      }
    }
    place(best.order);
    slots.forEach(({ col, row }) => {
      const tile = s.columns[col][row];
      Object.assign(tile, { y: row, vy: 0, hold: 0 });
    });
    this.#changes++;
    this.emit({ type: 'moves', why, moves });
  }

  // ----------------------------------------------------------------- goals

  /** @param {boolean} [boomed] a blast is on its way already, and one is enough */
  #score(points, boomed = false) {
    const { s } = this;
    s.score += points;
    if (s.goal) this.#onGoal('onScore', s.score);
    s.asks.forEach((ask, i) => {
      if (ask.kind !== 'score' || ask.done) return;
      ask.have = Math.min(ask.need, s.score);
      if (ask.have < ask.need || s.over) return;
      // Not by a word alone, as that counts as done before its points come in.
      ask.done = true;
      this.emit({ type: 'done', i });
      if (!boomed) this.blast('challenge', { boom: { col: 3, row: Math.floor(this.rules.rows / 2) } });
    });
  }

  /** Which of the three stars are earned: the one for the goal, and one for each challenge. */
  get stars() {
    const { s } = this;
    // The letters left after a win score too, and may just make the points.
    const score = s.score + (s.won ? this.tiles().reduce((sum, { tile }) => sum + leftover(tile), 0) : 0);
    return [s.won, ...s.asks.map(({ kind, done, need }) => done || (s.won && kind === 'score' && score >= need))];
  }

  /** Tell the goal what happened, and see whether that was the last of it. */
  #onGoal(what, news) {
    const { s } = this;
    if (s.won) return;
    const { goal } = s;
    const before = goal.have;
    GOALS[goal.type][what]?.(goal, news, this);
    if (goal.have === before) return;
    goal.have = Math.min(goal.have, goal.need);
    if (what !== 'onTime') this.emit({ type: 'goal', have: goal.have, need: goal.need, gained: goal.have - before });
    if (goal.have >= goal.need) {
      s.won = true;
      s.over = true;
      this.emit({ type: 'won' });
    }
  }

  /**
   * After a win, what is left in the hive bursts for a bonus. Returns the
   * tiles in the order they go, for the page to show.
   */
  finale() {
    const { s } = this;
    const left = this.tiles().sort((a, b) => b.row - a.row || a.col - b.col)
      .map((spot) => ({ ...spot, points: leftover(spot.tile) }));
    s.score += left.reduce((sum, { points }) => sum + points, 0);
    s.columns = Array.from({ length: COLS }, () => []);
    s.bees = [];
    return left;
  }

  // ------------------------------------------------------------ challenges

  #dropAsk() {
    this.s.asks = [];
    for (const { tile } of this.tiles()) delete tile.gold;
  }

  /** The endless game offers a challenge, and takes it back when its time is up. */
  #askNext(dt, path) {
    const { s, tuning } = this;
    const [ask] = s.asks;
    if (!ask) {
      s.askIn -= dt;
      if (s.askIn > 0) return;
      const next = pickChallenge(this);
      if (!next) { s.askIn = 1.5; return; }
      s.asks = [next];
      s.asked = [...s.asked, next.kind].slice(-4);
      this.emit({ type: 'ask' });
      return;
    }
    ask.left = Math.max(0, ask.left - dt);
    if (ask.left || path.length > 1) return; // not in the middle of a word
    this.#dropAsk();
    this.emit({ type: 'expired' });
    s.askIn = tuning.askNext * 0.6;
  }

  /**
   * While a challenge wants a golden letter there is one, and mostly one that
   * everybody can use. The old one may have gone, or have been of no use for long.
   */
  #gild(dt, path) {
    const { s } = this;
    const wanted = this.#open().find(({ kind }) => kind === 'gold');
    if (!wanted) return;
    const useful = () => new Set(this.#everyday(6).flatMap((word) => word.path));
    const old = this.tiles().find(({ tile }) => tile.gold)?.tile;
    if (old) {
      if (wanted.id || Math.floor(s.time) === Math.floor(s.time - dt)) return; // once a second
      wanted.idle = path.includes(old.id) || useful().has(old.id) ? 0 : (wanted.idle ?? 0) + 1;
      if (wanted.idle < 10) return;
    }
    const plain = this.tiles().filter((spot) => this.isPlain(spot));
    if (!plain.length) return;
    const handy = useful();
    const good = plain.filter(({ tile }) => handy.has(tile.id));
    const { tile } = plain.find((spot) => spot.tile.id === wanted.id) ?? this.oneOf(good.length ? good : plain);
    if (old) delete old.gold;
    tile.gold = true;
    wanted.idle = 0;
    this.emit({ type: 'gild', id: tile.id });
  }

  // ---------------------------------------------------------------- time

  /**
   * Move the game on by `dt` seconds.
   * @param {number} dt
   * @param {{path?: number[]}} [input] path: the letters under the player's
   *   finger. They are left alone, and a countdown that has run out waits for
   *   the player to let go
   */
  update(dt, { path = [] } = {}) {
    const { s, rules, tuning } = this;
    if (s.over) {
      if (s.won) this.#fall(dt); // the last word leaves gaps too
      return;
    }
    s.time += dt;
    this.#fall(dt);
    this.#happen(dt, path);
    if (s.over) return; // a storm can win the level
    this.#fly(dt);
    this.#unstick(dt, path);
    this.#sendHelp();
    if (!s.stage) this.#askNext(dt, path);
    this.#gild(dt, path);
    if (s.goal) {
      this.#sendHome(dt, path);
      this.#onGoal('onTime', dt);
      if (s.over) return;
    }

    const stuck = s.bees.some((bee) => bee.waiting);
    // The burst waits for the word under the finger. That may even save it.
    if (stuck && rules.secondChance && !s.burst && (path.length < 2 || s.grace <= 0)) {
      s.burst = s.full = true;
      s.grace = rules.grace;
      this.blast('second', { boom: { col: 3, row: rules.rows - 1 } });
      return;
    }
    if (stuck !== s.full) {
      s.full = stuck;
      this.emit({ type: stuck ? 'full' : 'freed' });
    }
    if (stuck) {
      s.grace -= dt;
      if (s.grace <= 0 && (path.length < 2 || s.grace < -2)) this.#lose('full');
    } else {
      s.grace = Math.min(rules.grace, Math.max(0, s.grace) + dt * tuning.graceRefill);
    }
    if (rules.sunset && !s.over) {
      s.daylight = Math.max(0, s.daylight - dt);
      if (!s.daylight && path.length < 2) this.#lose('dark');
    }
  }

  #lose(why) {
    const { s } = this;
    s.grace = Math.max(0, s.grace);
    s.over = true;
    this.emit({ type: 'over', why });
  }

  #fall(dt) {
    const { gravity } = this.rules;
    for (let col = 0; col < COLS; col++) {
      let floor = -Infinity;
      this.s.columns[col].forEach((tile, row) => {
        if (tile.y < row) { // pushed up from below
          tile.y = Math.min(row, tile.y + dt * 5);
          tile.vy = tile.hold = 0;
        } else if (tile.y > row) {
          if (tile.hold > 0) {
            tile.hold -= dt;
          } else {
            tile.vy += gravity * dt;
            tile.y -= tile.vy * dt;
          }
          tile.y = Math.max(tile.y, floor);
          if (tile.y <= row) {
            this.emit({ type: 'land', id: tile.id, col, row, speed: tile.vy });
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

  /** Perks that act by themselves, and letters that change with time. */
  #happen(dt, path) {
    const { s, rules, tuning } = this;
    for (const [name, gap] of Object.entries(rules.every)) {
      s.clocks[name] = (s.clocks[name] ?? gap * 0.7) - dt;
      if (s.clocks[name] <= 0) s.clocks[name] = HAPPENINGS[name](this, path) ? gap : 0.3;
    }
    if (s.dark) {
      s.dark = Math.max(0, s.dark - dt);
      if (!s.dark) this.emit({ type: 'light' });
    }
    if (!rules.ticking && !rules.fickle) return;
    for (const { tile, col, row } of this.tiles()) {
      if (tile.y > row || path.includes(tile.id)) continue;
      if (tile.tick !== undefined && (tile.tick -= dt) <= 0) {
        this.become(tile, 'rock');
        this.emit({ type: 'stone', id: tile.id, col, row });
      }
      if (tile.fickle !== undefined && !tile.ice && (tile.fickle -= dt) <= 0) {
        tile.fickle = tuning.fickle * (0.8 + this.random() * 0.4);
        const was = tile.ch;
        tile.ch = this.#letterFor(col, row);
        if (tile.ch !== was) this.emit({ type: 'change', id: tile.id, col, row });
        this.#changes++;
      }
    }
  }

  /** With nothing left to spell and no room for much more, shuffle. */
  #unstick(dt, path) {
    const { s } = this;
    const crowded = this.count >= this.cells * 0.55 || this.rules.rhythm === 'turns';
    if (!crowded || path.length || !this.#isWordless()) {
      s.stuckFor = 0;
      return;
    }
    s.stuckFor += dt;
    if (s.stuckFor < this.tuning.stuck) return;
    s.stuckFor = 0;
    this.shuffle('stuck');
  }

  /** A baby bee on the floor leaves the hive. One with a single letter left under it gets past that in time. */
  #sendHome(dt, path) {
    const { s, tuning } = this;
    if (s.goal.type !== 'babies') return;
    for (const { tile, col, row } of this.tiles()) {
      if (tile.what !== 'baby') continue;
      if (row === 1 && this.isSettled(tile, row)) {
        tile.waits = (tile.waits ?? 0) + dt;
        if (tile.waits < tuning.wriggle || path.length) continue;
        const column = s.columns[col];
        [column[0], column[1]] = [column[1], column[0]];
        this.#changes++;
      }
      if (row || tile.y > 0.02) continue;
      this.take({ tile, col, row }, 'home');
      this.#onGoal('onHome', tile);
      if (s.over) return;
    }
  }

  #fly(dt) {
    const { s, tuning, rules } = this;
    const size = this.cells / CELLS; // a smaller hive needs fewer letters
    const spare = rules.duos || rules.ings ? 1 : tuning.spare;

    if (s.frozen) {
      s.frozen = Math.max(0, s.frozen - dt);
      if (this.#needsLetters()) s.frozen = 0;
      if (!s.frozen) this.emit({ type: 'unfrozen' });
    } else {
      const coming = () => this.count + s.bees.length;
      const hasRoom = () => coming() < this.cells + spare && !s.bees.some((bee) => bee.waiting);

      // Letters that are owed come at once, on top of the others.
      s.clocks.owed = Math.max(0, (s.clocks.owed ?? 0) - dt);
      if (s.owed >= 1 && !s.clocks.owed && hasRoom()) {
        this.#sendBee(true);
        s.owed--;
        s.clocks.owed = tuning.swarm * 1.7;
      }

      const together = rules.rhythm === 'rows' ? this.open.length : 1; // bees at a time
      const isLow = coming() < tuning.lowTiles * size * (rules.rhythm === 'turns' ? 0.6 : 1) || this.#isWordless()
        || Boolean(s.goal && GOALS[s.goal.type].isOutOfReach?.(s.goal, (col) => this.#stackHeight(col)));
      let gap = this.pace;
      if (isLow) gap = Math.min(gap, coming() < tuning.bareTiles * size ? tuning.swarm : tuning.hurry);
      s.spawnIn -= dt;
      if (isLow) s.spawnIn = Math.min(s.spawnIn, gap * together);
      if (s.spawnIn <= 0 && gap < Infinity && hasRoom()) {
        const bees = Math.min(together, this.cells + spare - coming());
        for (let i = 0; i < bees; i++) this.#sendBee(isLow, together > 1);
        // One row in a hurry is mostly enough. With too few letters still, the next is too.
        s.spawnIn += (together > 1 ? this.pace : gap) * bees;
      }
      s.spawnIn = Math.max(0, s.spawnIn);
    }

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
      const tile = this.#addTile(bee.col, from, { ch: bee.ch, power: bee.power, ...bee.twist });
      bee.done = true;
      this.emit({ type: 'drop', bee: bee.id, id: tile.id, col: bee.col, power: tile.power });
    }
    if (s.bees.some((bee) => bee.done)) s.bees = s.bees.filter((bee) => !bee.done);
  }

  #sendBee(hurry, inRow = false) {
    const { s } = this;
    const { goal } = s;
    const baby = goal?.type === 'babies' && goal.sent < goal.need && !s.gifts.length && !this.#hasBaby();
    const col = (baby ? this.#babyColumn() : this.#pickColumn()) ?? this.oneOf(this.open);
    const power = baby ? null : s.gifts.shift() ?? null;
    let lead = hurry ? 0.7 : Math.min(2.2, Math.max(0.9, this.pace * 1.05));
    if (inRow) lead = 1.5;
    if (power) lead = 1.8; // time to see what the gift is
    const id = s.nextId++;
    let carried;
    if (baby) {
      goal.sent++;
      carried = { ch: '', what: 'baby' };
    } else carried = power ? { ch: this.#letterFor(col) } : this.#newTile(col);
    const { ch, ...twist } = carried;
    const bee = {
      id,
      ch,
      power,
      twist,
      col,
      in: lead,
      lead,
      side: this.random() < 0.5 ? -1 : 1,
      waiting: false,
    };
    s.bees.push(bee);
    this.emit({ type: 'bee', id: bee.id });
  }

  #hasBaby() {
    return this.tiles().some(({ tile }) => tile.what === 'baby') || this.s.bees.some((bee) => bee.twist?.what === 'baby');
  }

  /** Is there no cell for it in its column? Bees that set off earlier go first. */
  #isTaken({ id, col }) {
    const ahead = this.s.bees.filter((bee) => bee.col === col && bee.id < id && !bee.done);
    return this.s.columns[col].length + ahead.length >= this.rules.rows;
  }

  /**
   * Where the next letter goes: one of the lowest columns, so that the hive
   * fills evenly, unless the level says otherwise. Null when it is full.
   */
  #pickColumn(except = null) {
    const { place, rows } = this.rules;
    const height = (col) => this.#stackHeight(col) - (except?.col === col ? 1 : 0);
    const free = this.open.filter((col) => height(col) < rows);
    if (!free.length) return null;
    if (place === 'anywhere') return this.oneOf(free);
    // Wind: a column counts as taller the further it is from the side it blows to.
    const slope = (col) => (place === 'left' ? col * 0.9 : place === 'right' ? (COLS - 1 - col) * 0.9 : 0);
    const lowest = Math.min(...free.map((col) => height(col) + slope(col)));
    return this.oneOf(free.filter((col) => height(col) + slope(col) === lowest));
  }
}

/**
 * Four letters used to make a honey letter, which doubled the points of a word.
 * In a game saved back then those are plain letters now, and so they are when an
 * old copy of the game has gone on with a new one for a while: that one may have
 * honey letters without having counted any. Returns false for a level that
 * counted them or the points: it asks for less today, so that one has to start
 * afresh.
 */
function dropHoney(s) {
  const counted = ({ type, kind = type, power }) => power === 'honey' || ['powers', 'score', 'points'].includes(kind);
  if (s.stage && s.made?.honey !== undefined && [s.goal, ...(s.asks ?? [])].some(counted)) return false;
  s.asks = (s.asks ?? []).filter(({ power }) => power !== 'honey'); // the endless game brings another
  s.gifts = (s.gifts ?? []).filter((power) => power !== 'honey');
  for (const tile of [...s.columns.flat(), ...s.bees]) if (tile.power === 'honey') tile.power = null;
  delete s.made?.honey;
  return true;
}

function isValidState(s) {
  const isTile = (tile) => (tile.what ? THINGS.includes(tile.what) : isLetters(tile.ch)) && Number.isInteger(tile.id);
  try {
    return s.v === 1 && !s.over
      && s.columns.length === COLS
      && s.columns.every((column) => column.length <= ROWS && column.every((tile) => isTile(tile) && Number.isFinite(tile.y)))
      && Array.isArray(s.bees) && s.bees.every((bee) => isTile({ ...bee, ...bee.twist }) && bee.col >= 0 && bee.col < COLS)
      && (s.gifts === undefined || (Array.isArray(s.gifts) && s.gifts.every((power) => ['honey', ...GIFTS].includes(power))))
      && [s.score, s.level, s.cleared, s.grace, s.spawnIn, s.seed, s.nextId].every(Number.isFinite)
      && s.level >= 1
      && [...(s.asks ?? []), ...(s.ask ? [{ have: 0, need: 1, ...s.ask }] : [])]
        .every(({ kind, have, need }) => kinds.includes(kind) && Number.isFinite(have) && need > 0)
      && (!s.stage || (s.goal.type in GOALS && Number.isFinite(s.goal.have) && s.goal.need > 0
        && s.stage.n >= 1 && s.stage.pace > 0 && s.stage.perks.every((perk) => perk.split(':')[0] in PERKS)));
  } catch {
    return false;
  }
}
