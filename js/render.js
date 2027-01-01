// Draws the board, the bees and everything that flies, pops or flashes.
// It only ever reads the game; nothing here changes the rules or the score.

import { RIPPLE } from './engine.js';
import { COLS, ROWS, dropHeight, lines } from './hex.js';
import { SpriteSheet, STYLES, GLOW, FONT, hexPath, paintComb, paintWings } from './sprites.js';
import { WORLDS } from './worlds.js';

const SQRT3 = Math.sqrt(3);
export const LANE = 1.4; // room above the board for the bees, in cells
const CARRY = 0.62; // size of a letter while a bee is carrying it
export const SPARK = 0.36; // seconds for the power of a word to reach its letter
const TAU = Math.PI * 2;

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const outBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const outCubic = (t) => 1 - (1 - t) ** 3;
const spread = (n) => (Math.random() - 0.5) * 2 * n;

/** How a tile looks when nobody is touching it: a key of STYLES. */
function styleOf(tile) {
  if (tile.what) return tile.what;
  if (tile.hidden) return 'hidden';
  if (tile.power) return tile.power;
  if (tile.gold) return 'gold';
  if (tile.ch === '*') return 'joker';
  if (tile.tick !== undefined) return 'ticking';
  return tile.fickle !== undefined ? 'fickle' : 'plain';
}

export class Renderer {
  constructor(canvas, { calm = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.calm = calm; // the player has asked for reduced motion
    this.sharpest = 3; // most canvas pixels to draw per CSS pixel
    this.stage = { world: 0, closed: 0, rows: ROWS, dry: false };
    this.reset();
  }

  /** Forget every running effect, for a new game. */
  reset() {
    this.time = 0;
    this.bees = new Map(); // bee id -> { x, y }
    this.leaving = [];
    this.carriers = []; // bees and others making off with a letter
    this.ghosts = [];
    this.bits = [];
    this.rings = [];
    this.bolts = [];
    this.floats = [];
    this.queue = [];
    this.squash = new Map(); // tile id -> age
    this.bounce = new Map(); // tile id -> age, for newly charged tiles
    this.flips = new Map(); // tile id -> age, for letters that change or show themselves
    this.picks = new Map(); // tile id -> age, for letters just added to the word
    this.guided = 0; // letters that the guiding fingertip has reached
    this.slides = new Map(); // tile id -> { dx, dy, age, life }, for letters on the move
    this.sparks = []; // the power of long words, on its way to a letter
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#fff';
    this.boomAt = -9; // when the last one was, or will be
    this.wrong = null; // { ids, age }
    this.done = false; // the level is won, so the bees have gone
    this.dim = 0; // how dark it is, 0 to 1
    this.chill = 0; // how frozen
    this.poked = null; // the letter of the title that was touched last, and when
  }

  // --------------------------------------------------------------- layout

  /**
   * The hive to draw: its world, the columns closed on each side and its height.
   * In a `dry` one no honey is painted in the empty cells, as it is the goal.
   */
  setStage(stage) {
    if (['world', 'closed', 'rows', 'dry'].every((key) => this.stage[key] === stage[key])) return;
    this.stage = stage;
    if (this.sprites) this.#paintComb();
  }

  /**
   * Fit the board into the space between `top` and `bottom` (CSS pixels).
   * Everything else is sized from the hexagon that results.
   */
  layout({ width, height, top, bottom, side = 8 }) {
    const scale = Math.min(window.devicePixelRatio || 1, this.sharpest);
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const fit = [width, height, top, bottom, side, scale].join();
    if (this.sprites && this.fit === fit) return;
    this.fit = fit;
    this.width = width;
    this.height = height;
    this.scale = scale;

    const byWidth = (width - side * 2) / (1.5 * (COLS - 1) + 2);
    const byHeight = (bottom - top) / (SQRT3 * (ROWS + 0.5 + LANE));
    this.r = Math.max(12, Math.min(byWidth, byHeight, 48));
    this.cell = this.r * SQRT3;
    const boardWidth = this.r * (1.5 * (COLS - 1) + 2);
    const boardHeight = this.cell * (ROWS + 0.5);
    this.left = (width - boardWidth) / 2;
    // Keep the board low, near the thumb, but not marooned on tall screens.
    const spare = bottom - top - this.cell * LANE - boardHeight;
    this.floor = bottom - clamp(spare * 0.22, 0, 40);
    this.top = this.floor - boardHeight;
    this.lane = this.floor - this.cell * (dropHeight(0) + 1);
    this.boardWidth = boardWidth;
    this.boardHeight = boardHeight;

    this.bees.clear();
    if (this.sprites && this.sprites.r === this.r && this.sprites.scale === scale) return;
    this.sprites = new SpriteSheet(this.r, scale);
    this.#paintComb();
  }

  #paintComb() {
    const { world, closed, rows, dry } = this.stage;
    this.combMargin = this.r * 0.5;
    const centres = [];
    const isClosed = [];
    for (let col = 0; col < COLS; col++) {
      for (let row = 0; row < rows; row++) {
        centres.push([
          this.cellX(col) - this.left + this.combMargin,
          this.cellY(col, row) - this.top + this.combMargin,
        ]);
        isClosed.push(col < closed || col >= COLS - closed);
      }
    }
    this.comb = paintComb(centres, this.r, this.boardWidth + this.combMargin * 2, this.boardHeight + this.combMargin * 2, this.scale, {
      colors: WORLDS[world % WORLDS.length].comb, closed: isClosed, dry,
    });
  }

  /** Throw away the painted artwork, once the real font has arrived. */
  repaint() {
    this.sprites = null;
    this.title = null;
  }

  cellX(col) {
    return this.left + this.r + col * 1.5 * this.r;
  }

  /** Screen height of the middle of a tile resting `y` cells up a column. */
  cellY(col, y) {
    return this.floor - (y + 0.5 + (col % 2 === 0 ? 0.5 : 0)) * this.cell;
  }

  spot({ col, row }) {
    return { x: this.cellX(col), y: this.cellY(col, row) };
  }

  /**
   * The settled tile nearest a point, if within `reach` cells of its middle, and
   * how far that is. Goes by where tiles are drawn, so you always get the one you
   * touched.
   */
  tileNear(game, x, y, reach) {
    let best = null;
    let nearest = reach * this.cell;
    game.s.columns.forEach((column, col) => {
      const dx = this.cellX(col) - x;
      if (Math.abs(dx) > nearest) return;
      column.forEach((tile, row) => {
        if (!game.isSettled(tile, row) || this.slides.has(tile.id)) return;
        const distance = Math.hypot(dx, this.cellY(col, tile.y) - y);
        if (distance < nearest) {
          nearest = distance;
          best = { tile, col, row, distance: distance / this.cell };
        }
      });
    });
    return best;
  }

  // -------------------------------------------------------------- effects

  later(delay, run) {
    if (delay <= 0) run();
    else this.queue.push({ at: this.time + delay, run });
  }

  shard(x, y, color, { speed = 190, size = 0.16, life = 0.55, up = 90, round = false } = {}) {
    if (this.bits.length > 280) return;
    const angle = Math.random() * TAU;
    const v = speed * (0.35 + Math.random() * 0.65);
    this.bits.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - up,
      size: this.r * size * (0.6 + Math.random() * 0.8), life: life * (0.7 + Math.random() * 0.6),
      age: 0, color, round, turn: Math.random() * TAU, spin: spread(9),
    });
  }

  burst(x, y, colors, count, options) {
    const n = this.calm ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) this.shard(x, y, colors[i % colors.length], options);
  }

  ring(x, y, color, to, { from = 0.2, life = 0.4, width = 0.16 } = {}) {
    this.rings.push({ x, y, color, from: from * this.cell, to: to * this.cell, life, width: width * this.cell, age: 0 });
  }

  /** Words that rise and fade. They shrink if the screen is too narrow for them. */
  float(text, x, y, { size = 26, color = '#fff', life = 0.95, rise = 46, delay = 0, edge = '#4a2505', big = false } = {}) {
    this.ctx.font = `700 ${size}px ${FONT}`;
    size *= Math.min(1, (this.width * 0.86) / this.ctx.measureText(text).width); // with room for the edge, and to spring
    this.floats.push({ text, x, y, size, color, edge, life, rise, age: -delay, big });
  }

  /** A big line in the middle, with a smaller one under it. It replaces the last one. */
  announce(title, more = '', { color = '#fff', life = 1.7, delay = 0, size = 40 } = {}) {
    const x = this.width / 2;
    const y = this.top + this.cell * 2.4;
    this.floats = this.floats.filter(({ big }) => !big);
    this.float(title, x, y, { size, color, life, rise: 24, delay, big: true });
    if (more) this.float(more, x, y + size * 0.86, { size: size * 0.55, color: '#ffe169', life, rise: 24, delay: delay + 0.1, big: true });
  }

  /** Everything that goes at once: each tile pops, or is flung away from `from`. */
  #goAway(gone, from) {
    for (const { tile, col, delay, cause } of gone) {
      const x = this.cellX(col);
      const y = this.cellY(col, tile.y);
      const ghost = {
        tile: { ...tile },
        style: cause === 'word' && !tile.power ? 'valid' : styleOf(tile),
        x, y, wait: delay, age: 0, cause, fling: null,
      };
      if (from && cause === 'boom' && !this.calm) {
        const dx = x - from.x;
        const dy = y - from.y;
        const far = Math.hypot(dx, dy) || 1;
        const speed = 330 + Math.random() * 380;
        ghost.fling = { vx: (dx / far) * speed + spread(80), vy: (dy / far) * speed - 260 - Math.random() * 160, spin: spread(11) };
      }
      this.ghosts.push(ghost);
    }
  }

  /** Everything you see when a word is played. `play` comes from submit(). */
  showWord(play, praise) {
    const spots = play.spots.map((spot) => this.spot(spot));
    const end = spots.at(-1);
    this.#goAway(play.gone, end);
    for (const blast of play.blasts) {
      const { x, y } = this.spot(blast);
      this.later(blast.delay, () => this.#blast(blast, x, y));
    }
    // Its power flies to the letter nearby that gets it, or up to the bees.
    if (play.power) this.sparks.push({ id: play.charged, power: play.power, ...end, age: -play.spots.length * RIPPLE, life: SPARK });
    for (const spot of play.thawed) {
      const { x, y } = this.spot(spot);
      this.later(0.1, () => this.burst(x, y, ['#e8fbff', '#a9e3fb', '#fff'], 10, { speed: 170, size: 0.14 }));
    }
    if (play.boom) {
      this.boomAt = this.time + play.boom.delay;
      this.later(play.boom.delay, () => this.#boom(end.x, end.y, play.boom.points));
    }

    const mid = spots.reduce((sum, p) => ({ x: sum.x + p.x / spots.length, y: sum.y + p.y / spots.length }), { x: 0, y: 0 });
    const x = clamp(mid.x, 76, this.width - 76);
    const y = Math.max(mid.y - this.cell * 0.5, this.top + 30);
    const size = clamp(24 + play.length * 2.4 + (play.times > 1 ? 6 : 0), 26, 46);
    this.float(`+${play.points.toLocaleString('en-US')}`, x, y, { size, delay: 0.08 });
    if (play.times > 1) this.float(`×${play.times}`, x, y + size * 0.95, { size: size * 0.8, color: '#ffe169', delay: 0.16 });
    if (praise && !play.boom) this.float(praise, this.width / 2, this.top + this.cell * 1.3, { size: 34, color: '#fff3c4', life: 1.35, rise: 26, delay: 0.12 });
  }

  /** The reward for a challenge, and what it earns on top of the word. A Queen may have left nothing for it. */
  #boom(x, y, points) {
    for (const [color, to, life, width] of [['#fff', 5, 0.5, 0.9], ['#ffd34d', 8, 0.75, 0.7], ['#ff7a3c', 7, 0.9, 0.5], ['#c86bf5', 10, 1, 0.3]]) {
      this.ring(x, y, color, to, { life, width });
    }
    this.flash = 0.75;
    this.flashColor = '#fff3c0';
    this.shake = 20;
    this.burst(x, y, ['#ffd34d', '#ff7a3c', '#fff', '#c86bf5'], 60, { speed: 620, size: 0.2, life: 1, up: 160 });
    const look = { color: '#ffe169', edge: '#7a1f9c', life: 1.25, rise: 20 };
    const top = this.top + this.cell * 3.4;
    this.float('BOOM!', this.width / 2, top, { ...look, size: 78 });
    if (points) this.float(`+${points.toLocaleString('en-US')}`, this.width / 2, top + 58, { ...look, size: 34, color: '#fff', delay: 0.12 });
  }

  #blast({ power, col, row }, x, y) {
    if (power === 'honey') {
      this.ring(x, y, GLOW.honey, 1.1, { life: 0.45 });
      this.burst(x, y, ['#ffb327', '#ffd34d', '#ff9d0a'], 16, { round: true, speed: 170, size: 0.13 });
    } else if (power === 'bomb') {
      this.ring(x, y, '#fff', 1.7, { life: 0.34, width: 0.34 });
      this.ring(x, y, GLOW.bomb, 2.1, { life: 0.5, width: 0.2 });
      this.burst(x, y, ['#ff7a3c', '#ffd34d', '#5b4a68', '#fff'], 30, { speed: 330, size: 0.17, life: 0.6 });
      this.shake = Math.max(this.shake, 8);
    } else if (power === 'bolt') {
      this.#strike(x, y, col, row);
      this.flash = Math.max(this.flash, 0.35);
      this.flashColor = '#dff5ff';
      this.shake = Math.max(this.shake, 7);
      this.burst(x, y, ['#6fd6ff', '#ffe14d', '#fff'], 22, { speed: 300, size: 0.12 });
    } else if (power === 'queen') {
      this.ring(x, y, '#ffe169', 9, { life: 0.8, width: 0.6 });
      this.ring(x, y, GLOW.queen, 8, { life: 0.95, width: 0.4 });
      this.flash = Math.max(this.flash, 0.5);
      this.flashColor = '#ffe9ff';
      this.shake = Math.max(this.shake, 10);
      this.burst(x, y, ['#ffd84a', '#e58bff', '#fff'], 46, { speed: 420, size: 0.15, life: 0.9 });
    }
  }

  #strike(x, y, col, row) {
    // The far end of each of the six arms of the three lines.
    const ends = new Map();
    for (const cell of lines(col, row)) {
      const key = `${Math.sign(cell.col - col)},${Math.sign(this.cellY(cell.col, cell.row) - y)}`;
      ends.set(key, cell); // lines() runs nearest first, so the last one wins
    }
    for (const end of ends.values()) {
      const to = this.spot(end);
      this.#bolt(x, y, to.x + (to.x - x) * 0.04, to.y + (to.y - y) * 0.04);
    }
  }

  #bolt(x, y, tx, ty, life = 0.38) {
    this.bolts.push({ x, y, tx, ty, age: 0, life, seed: Math.random() * 99 });
  }

  /** A blast that no word asked for: a thunderstorm, or a second chance. */
  onBlast({ why, gone, blasts, points, boom }) {
    const [first] = blasts.length ? blasts : gone;
    const { x, y } = first ? this.spot(first) : { x: this.width / 2, y: this.top };
    if (why === 'storm') this.#bolt(x + spread(40), -20, x, y, 0.5);
    this.#goAway(gone, { x, y });
    for (const blast of blasts) this.later(blast.delay, () => this.#blast(blast, this.cellX(blast.col), this.cellY(blast.col, blast.row)));
    if (boom) {
      this.later(boom.delay, () => this.#boom(x, y, points));
      if (why === 'second') this.announce('Second chance!', '', { delay: 0.45 });
    } else this.float(`+${points}`, clamp(x, 60, this.width - 60), y - this.cell, { size: 26, delay: 0.2 });
  }

  /** A letter is carried off, drips away, or a baby bee goes home. */
  onTaken({ by, tile, col, row }) {
    const { x, y } = this.spot({ col, row: Math.max(0, tile.y) });
    if (by === 'drip') {
      this.ghosts.push({ tile, style: styleOf(tile), x, y, wait: 0, age: 0, cause: 'drip', fling: null });
      this.burst(x, y + this.cell * 0.5, ['#ffb327', '#ff9d0a'], 6, { round: true, speed: 60, up: 0, size: 0.12 });
      return;
    }
    const side = by === 'home' ? (x < this.width / 2 ? 1 : -1) : x < this.width / 2 ? -1 : 1;
    this.carriers.push({ by, tile, x, y, side, age: 0, phase: tile.id });
    this.ring(x, y, by === 'wasp' ? '#ff6a4d' : '#fff', 0.9, { life: 0.3, width: 0.1 });
    if (by === 'home') this.burst(x, y, ['#ff9ec4', '#fff', '#ffd34d'], 18, { speed: 200, size: 0.13, round: true });
  }

  /** Letters changed places: slide each from where it was. */
  onMoves({ why, moves }, game) {
    for (const { id, col, y } of moves) {
      const now = game.find(id);
      if (!now) continue;
      let dx = this.cellX(col) - this.cellX(now.col);
      const dy = this.cellY(col, y) - this.cellY(now.col, now.tile.y);
      // The column that comes round to the front slides in from the side.
      if (why === 'carousel' && Math.abs(dx) > this.r * 3) dx = -Math.sign(dx) * this.r * 1.5;
      this.slides.set(id, { dx, dy, age: this.calm ? 9 : 0, life: why === 'carousel' ? 0.5 : 0.55 + Math.random() * 0.2 });
    }
    if (why === 'stuck') this.announce('Shake it up!', '', { size: 34 });
  }

  onSpread({ col, row, from }) {
    const { x, y } = this.spot({ col, row });
    const start = this.spot(from);
    this.ring(x, y, '#7ed321', 1, { life: 0.4 });
    for (let i = 1; i <= 8; i++) this.shard(lerp(start.x, x, i / 8), lerp(start.y, y, i / 8), '#8fdc3c', { speed: 70, up: 20, round: true, size: 0.15 });
  }

  onStone({ col, row }) {
    const { x, y } = this.spot({ col, row });
    this.ring(x, y, '#c9bfb2', 1, { life: 0.4 });
    this.burst(x, y, ['#8d857c', '#c9bfb2'], 12, { speed: 130, size: 0.13 });
  }

  /** The letter turns over like a card. */
  flip(id) {
    this.flips.set(id, 0);
  }

  /** A letter has turned golden. */
  onGild(id, game) {
    const { tile, col, row } = game.find(id);
    if (!game.isSettled(tile, row)) return; // it is still coming in
    const { x, y } = this.spot({ col, row });
    this.bounce.set(id, 0);
    this.ring(x, y, '#ffe169', 1.25, { life: 0.5, width: 0.12 });
    this.burst(x, y, ['#ffe169', '#fff'], 12, { speed: 150, size: 0.11 });
  }

  /** The finger has added this letter to the word. */
  onPick(id) {
    this.picks.set(id, 0);
  }

  showWrong(ids) {
    this.wrong = { ids: new Set(ids), age: 0 };
  }

  onLand({ id, col, row, speed }) {
    if (speed > 6) this.squash.set(id, 0);
    if (speed > 11 && !this.calm) {
      const y = this.cellY(col, row) + this.cell * 0.45;
      for (let i = 0; i < 3; i++) this.shard(this.cellX(col) + spread(this.r * 0.6), y, 'rgba(255,240,200,.8)', { speed: 60, size: 0.07, life: 0.3, up: 20, round: true });
    }
  }

  onDrop({ bee, col }) {
    const view = this.bees.get(bee);
    this.bees.delete(bee);
    this.leaving.push({
      x: view?.x ?? this.cellX(col), y: view?.y ?? this.lane, age: 0,
      side: view ? view.side : 1, phase: view ? view.phase : 0,
    });
  }

  onLevel(level) {
    const delay = Math.max(0.35, this.boomAt + 1.2 - this.time); // not behind a BOOM!
    this.announce(`Level ${level}`, 'The bees bring a gift!', { size: 46, life: 2, delay });
    const colors = ['#ffd34d', '#ff9d0a', '#fff', '#8be2ff', '#79cc36'];
    for (let i = 0; i < 5; i++) {
      this.later(i * 0.09, () => this.burst(this.width * (0.15 + i * 0.175), this.top + this.cell * 1.2, colors, 10, { speed: 220, life: 0.9, up: 160 }));
    }
  }

  /** Seconds until everything that is about to blow up has done so. */
  get busyFor() {
    return Math.max(0, ...this.queue.map(({ at }) => at - this.time), ...this.ghosts.map(({ wait }) => wait));
  }

  /** The level is won, and the bees give up. */
  onWon(game) {
    for (const { id, col } of game.s.bees) this.onDrop({ bee: id, col });
    this.done = true;
  }

  /** After a win, what is left bursts one by one. Returns how long that takes. */
  onFinale(left) {
    const each = Math.min(0.07, 1.5 / Math.max(1, left.length));
    left.forEach(({ tile, col, row, points }, i) => {
      const { x, y } = this.spot({ col, row });
      const wait = i * each;
      this.ghosts.push({ tile, style: tile.power || tile.what ? styleOf(tile) : 'gold', x, y, wait, age: 0, cause: 'finale', fling: null });
      if (tile.power || i % 4 === 0) this.later(wait, () => this.float(`+${points}`, x, y, { size: 20, color: '#ffe169', life: 0.7, rise: 34 }));
    });
    return left.length * each;
  }

  /** Letters turn grey from the bottom up when the hive is lost. */
  onOver() {
    this.shake = 9;
  }

  // ------------------------------------------------------------- drawing

  /**
   * @param {import('./engine.js').Game} game
   * @param {object} ui what the player is doing:
   *   path (tile ids), ok (the path is a word), met (it helps with a challenge),
   *   hint ({ ids, age } or null), guide ({ ids, age } or null),
   *   over (seconds since it was lost, or null), blank (hide the letters, so
   *   pausing is no help), finger ({ x, y } or null)
   * @param {number} dt seconds since the last frame
   */
  draw(game, ui, dt) {
    const { ctx } = this;
    this.time += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.queue[i].at <= this.time) this.queue.splice(i, 1)[0].run();
    }

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.shake = Math.max(0, this.shake - dt * 26);
    if (this.shake && !this.calm) ctx.translate(spread(this.shake * 0.5), spread(this.shake * 0.5));

    ctx.drawImage(this.comb, this.left - this.combMargin, this.top - this.combMargin,
      this.comb.width / this.scale, this.comb.height / this.scale);
    const tip = ui.guide && !ui.blank && this.#guide(game, ui.guide);
    if (tip) ui = { ...ui, path: tip.path, ok: tip.isWord };
    this.#danger(game);
    this.#tiles(game, ui, dt);
    this.#weather(game, dt);
    this.#ghosts(dt);
    this.#flySparks(game, dt);
    this.#rings(dt);
    this.#lightning(dt);
    this.#bees(game, dt, ui.over !== null);
    this.#carriers(dt);
    this.#bits(dt);
    this.#darkness(game, ui.finger, dt);
    if (tip) this.#fingertip(tip);
    this.#floats(dt);

    if (this.flash > 0) {
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      ctx.globalAlpha = this.calm ? 0 : this.flash;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
      this.flash = Math.max(0, this.flash - dt * 1.8);
    }
  }

  #stamp(sprite, x, y, sx = 1, sy = sx, alpha = 1, turn = 0) {
    const { ctx } = this;
    const { width, height } = this.sprites;
    ctx.globalAlpha = alpha;
    if (turn) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.drawImage(sprite, (-width * sx) / 2, (-height * sy) / 2, width * sx, height * sy);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, x - (width * sx) / 2, y - (height * sy) / 2, width * sx, height * sy);
    }
    ctx.globalAlpha = 1;
  }

  /** A tile in a style, with its letter turned if that is how this level has them. */
  #sprite(tile, style, power = tile.power) {
    const turn = { upside: 2, tumbled: 1 + (tile.id % 3) }[this.look] ?? 0;
    return this.sprites.tile(tile.ch, style, power, turn);
  }

  /** Red light on the last empty cells as the hive fills up. */
  #danger(game) {
    const level = clamp((game.count / game.cells - 0.72) / 0.2);
    if (!level) return;
    const { ctx } = this;
    ctx.globalAlpha = level * (0.4 + 0.2 * Math.sin(this.time * 6));
    ctx.fillStyle = '#ff2d1a';
    for (const col of game.open) {
      for (let row = game.s.columns[col].length; row < game.rules.rows; row++) {
        hexPath(ctx, this.cellX(col), this.cellY(col, row), this.r * 0.93);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  #tiles(game, ui, dt) {
    const { ctx } = this;
    this.look = game.rules.look;
    for (const ages of [this.squash, this.bounce, this.flips, this.picks]) {
      for (const [id, age] of ages) {
        if (age + dt > 0.5) ages.delete(id);
        else ages.set(id, age + dt);
      }
    }
    for (const [id, slide] of this.slides) if ((slide.age += dt) >= slide.life) this.slides.delete(id);
    if (this.wrong && (this.wrong.age += dt) > 0.4) this.wrong = null;

    const picked = new Map(ui.path.map((id, i) => [id, i]));
    const raised = [];
    game.s.columns.forEach((column, col) => {
      const x = this.cellX(col);
      column.forEach((tile, row) => {
        const y = this.cellY(col, tile.y);
        if (picked.has(tile.id)) raised[picked.get(tile.id)] = { tile, x, y };
        else this.#tile(tile, x, y, col, row, ui);
      });
    });
    for (const ghost of this.ghosts) if (this.#isBelow(ghost)) this.#trembling(ghost);
    const { goal } = game.s;
    if (goal?.type === 'wax') {
      const pulse = 1 + 0.02 * Math.sin(this.time * 3);
      const layers = new Map(); // a cell is in the list once for each
      for (const cell of goal.cells) layers.set(cell, (layers.get(cell) ?? 0) + 1);
      for (const [cell, n] of layers) this.#stamp(this.sprites.wax(n), this.cellX(Number(cell[0])), this.cellY(Number(cell[0]), Number(cell[1])), pulse);
    }
    if (!raised.length) return;

    const color = ui.met ? '#f4e2ff' : ui.ok ? '#f3ffdf' : '#fff6da';
    for (const { tile, x, y } of raised) {
      const special = tile.power ?? (tile.gold ? 'gold' : null);
      const size = 1.07 + 0.17 * (1 - clamp((this.picks.get(tile.id) ?? 1) / 0.16));
      if (tile.power || ui.met) this.#stamp(this.sprites.glow(ui.met ? '#d78bff' : GLOW[tile.power]), x, y, 1.12, 1.12, 0.85);
      this.#stamp(this.#sprite(tile, special ?? (ui.ok ? 'valid' : 'picked')), x, y, size);
      if (special) this.#stamp(this.sprites.ring(ui.ok ? '#8fe04a' : '#ffffff'), x, y, size);
    }
    // Short links between letters show the path without covering them.
    ctx.lineCap = 'round';
    for (const [width, stroke] of [[0.2, ui.met ? '#6326b8' : ui.ok ? '#3a861a' : '#b86200'], [0.12, color]]) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = this.cell * width;
      ctx.beginPath();
      raised.slice(1).forEach((b, i) => {
        const a = raised[i];
        ctx.moveTo(lerp(a.x, b.x, 0.41), lerp(a.y, b.y, 0.41));
        ctx.lineTo(lerp(a.x, b.x, 0.59), lerp(a.y, b.y, 0.59));
      });
      ctx.stroke();
    }
  }

  #tile(tile, x, y, col, row, ui) {
    if (this.sparks.some(({ id }) => id === tile.id)) tile = { ...tile, power: null }; // it has yet to arrive
    let sx = 1;
    let sy = 1;
    // A letter grows from bee size to full size as it starts to fall.
    const above = tile.y - (dropHeight(col) - 0.8);
    if (above > 0) sx = sy = lerp(1, CARRY, clamp(above / 0.8));

    const slide = this.slides.get(tile.id);
    if (slide) {
      const left = 1 - outBack(slide.age / slide.life);
      x += slide.dx * left;
      y += slide.dy * left;
      sx = sy = 1 - 0.12 * Math.sin((slide.age / slide.life) * Math.PI);
    }
    const landed = this.squash.get(tile.id);
    if (landed !== undefined && landed < 0.2) {
      const give = Math.sin((landed / 0.2) * Math.PI) * 0.12;
      sx *= 1 + give * 0.6;
      sy *= 1 - give;
      y += give * this.cell * 0.5;
    }
    const charged = this.bounce.get(tile.id);
    if (charged !== undefined) sx = sy = charged < 0 ? 1 : lerp(1.5, 1, outBack(clamp(charged / 0.4)));
    const flipped = this.flips.get(tile.id);
    if (flipped !== undefined && flipped < 0.26) sx *= Math.abs(Math.cos((flipped / 0.26) * Math.PI / 2 + Math.PI / 2)) * 0.95 + 0.05;

    let turn = 0;
    if (this.wrong?.ids.has(tile.id) && !this.calm) x += Math.sin(this.wrong.age * 48) * 5 * (1 - this.wrong.age / 0.4);
    if (ui.hint) {
      const place = ui.hint.ids.indexOf(tile.id);
      const age = ui.hint.age - place * 0.13;
      if (place !== -1 && age > 0 && age < 0.45) {
        const swing = Math.sin((age / 0.45) * Math.PI);
        y -= swing * this.cell * 0.16;
        sx = sy = 1 + swing * 0.1;
        turn = Math.sin(age * 28) * 0.06 * swing;
      }
    }
    if (tile.what === 'goo') {
      const wobble = Math.sin(this.time * 3.4 + tile.id) * 0.035;
      sx *= 1 + wobble;
      sy *= 1 - wobble;
    } else if (tile.what === 'baby') {
      const itch = this.calm ? 0 : clamp((tile.waits ?? 0) / 6 - 1); // it is about to wriggle past the last letter
      turn += Math.sin(this.time * 2.2 + tile.id) * 0.05 + Math.sin(this.time * 17) * 0.17 * itch;
    }
    const hurry = tile.tick < 6 ? 1 - tile.tick / 6 : 0;
    if (hurry && !this.calm) turn += Math.sin(this.time * (24 + hurry * 20)) * 0.05 * hurry;

    let style = styleOf(tile);
    if (this.wrong?.ids.has(tile.id) && !tile.power) style = 'wrong';
    let { power } = tile;
    if (ui.over !== null && !tile.what) {
      const reach = ui.over * 11; // rows turned grey so far
      if (row < reach) { style = 'gone'; if (power !== 'queen') power = null; }
    }
    if (style !== 'gone' && (tile.power || tile.gold)) this.#halo(tile.power ? GLOW[tile.power] : '#ffe169', tile.id, x, y, sx);
    this.#stamp(ui.blank && !tile.what ? this.sprites.tile('', tile.hidden ? 'plain' : style, power) : this.#sprite(tile, style, power), x, y, sx, sy, 1, turn);
    if (tile.ice) this.#stamp(this.sprites.frost(), x, y, sx, sy, 1, turn);
    if (tile.tick !== undefined && style === 'ticking' && !ui.blank) this.#clock(tile.tick, x + this.r * 0.5, y + this.cell * 0.27, hurry);
  }

  /** The seconds left to use a letter, in a corner of it. */
  #clock(left, x, y, hurry) {
    const { ctx, r } = this;
    ctx.fillStyle = hurry ? '#ff2a12' : '#fff6e2';
    ctx.strokeStyle = '#7a1c00';
    ctx.lineWidth = r * 0.07;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.29 + 0.03 * hurry * Math.sin(this.time * 16)), 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hurry ? '#fff' : '#7a1c00';
    ctx.font = `700 ${r * 0.36}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.ceil(left)), x, y + r * 0.02);
  }

  /** The light that pulses behind a power letter. */
  #halo(color, id, x, y, size) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.2 + id);
    this.#stamp(this.sprites.glow(color), x, y, size * (1.02 + pulse * 0.08), undefined, 0.45 + pulse * 0.45);
  }

  /** Until a blast takes it, a letter stays under the honey of its cell. */
  #isBelow({ wait, cause }) {
    return wait > 0 && cause !== 'word';
  }

  #ghost({ tile, style }, ...where) {
    this.#stamp(this.#sprite(tile, style), ...where);
    if (tile.ice) this.#stamp(this.sprites.frost(), ...where);
  }

  /** Letters about to be blown up tremble and swell. */
  #trembling(ghost) {
    const near = ghost.cause === 'boom' && !this.calm ? clamp(1 - ghost.wait / 0.35) : 0;
    this.#ghost(ghost, ghost.x + spread(near * 2.4), ghost.y + spread(near * 2.4), 1 + near * 0.08);
  }

  #ghosts(dt) {
    this.ghosts = this.ghosts.filter((ghost) => {
      const { tile, style, cause, fling } = ghost;
      const draw = (...where) => this.#ghost(ghost, ...where);
      if (ghost.wait > 0) {
        if (!this.#isBelow(ghost)) draw(ghost.x, ghost.y, 1.07);
        ghost.wait -= dt;
        return true;
      }
      if (ghost.age === 0) {
        const { top, bottom } = STYLES[style] ?? { top: '#c9bfb2', bottom: '#8d857c' };
        const colors = tile.what === 'rock' ? ['#c9bfb2', '#8d857c', '#6e675f'] : tile.what === 'goo' ? ['#9be04a', '#5fae1e', '#d6ff9a']
          : tile.power ? [GLOW[tile.power], '#fff', bottom] : [bottom, top, '#ffcf5c'];
        if (cause !== 'drip') this.burst(ghost.x, ghost.y, colors, { word: 9, boom: 4, finale: 7 }[cause] ?? 6);
      }
      ghost.age += dt;
      if (fling) {
        const t = ghost.age / 0.75;
        if (t >= 1) return false;
        fling.vy += 900 * dt;
        ghost.x += fling.vx * dt;
        ghost.y += fling.vy * dt;
        draw(ghost.x, ghost.y, lerp(1.15, 0.5, t), undefined, t > 0.6 ? (1 - t) / 0.4 : 1, fling.spin * ghost.age);
        return true;
      }
      if (cause === 'drip') {
        const t = ghost.age / 0.55;
        if (t >= 1) return false;
        draw(ghost.x, ghost.y + t * t * this.cell * 2.4, lerp(1, 0.62, t), lerp(1, 1.25, Math.min(1, t * 2)), 1 - t * t);
        return true;
      }
      const t = ghost.age / 0.15;
      if (t >= 1) return false;
      draw(ghost.x, ghost.y, t < 0.35 ? lerp(1.07, 1.28, t / 0.35) : lerp(1.28, 0.2, (t - 0.35) / 0.65), undefined, 1 - t * t);
      return true;
    });
  }

  /** The power of a long word hops over to its letter, wherever that has fallen meanwhile. */
  #flySparks(game, dt) {
    const { ctx } = this;
    this.sparks = this.sparks.filter((spark) => {
      spark.age += dt;
      if (spark.age < 0) return true;
      const spot = spark.id === null ? null : game.find(spark.id);
      if (spark.id !== null && !spot) return false; // gone already
      const to = spot ? { x: this.cellX(spot.col), y: this.cellY(spot.col, spot.tile.y) } : { x: spark.x, y: this.lane - this.cell };
      const color = GLOW[spark.power];
      const at = (age) => {
        const t = clamp(age / spark.life);
        const ease = t * t * (3 - 2 * t);
        return [lerp(spark.x, to.x, ease), lerp(spark.y, to.y, ease) - Math.sin(t * Math.PI) * this.cell * 0.75];
      };
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 7; i >= 0; i--) {
        const [x, y] = at(spark.age - i * 0.022);
        this.#stamp(this.sprites.glow(color), x, y, 0.5 - i * 0.045, undefined, 0.75 - i * 0.08);
      }
      ctx.globalCompositeOperation = 'source-over';
      const [x, y] = at(spark.age);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, this.r * 0.2, 0, TAU);
      ctx.fill();
      if (spark.age < spark.life) return true;
      if (spot) this.bounce.set(spark.id, 0);
      this.ring(to.x, to.y, color, 1.25, { life: 0.5, width: 0.12 });
      this.burst(to.x, to.y, [color, '#fff'], 14, { speed: 170, size: 0.12 });
      return false;
    });
  }

  #rings(dt) {
    const { ctx } = this;
    this.rings = this.rings.filter((ring) => {
      ring.age += dt;
      const t = ring.age / ring.life;
      if (t >= 1) return false;
      ctx.globalAlpha = (1 - t) * 0.95;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, lerp(ring.from, ring.to, outCubic(t)), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return true;
    });
  }

  #lightning(dt) {
    const { ctx } = this;
    this.bolts = this.bolts.filter((bolt) => {
      bolt.age += dt;
      const t = bolt.age / bolt.life;
      if (t >= 1) return false;
      const length = Math.hypot(bolt.tx - bolt.x, bolt.ty - bolt.y);
      const steps = Math.max(2, Math.round(length / 20));
      const nx = -(bolt.ty - bolt.y) / (length || 1);
      const ny = (bolt.tx - bolt.x) / (length || 1);
      const flicker = Math.floor(bolt.age * 26);
      ctx.beginPath();
      ctx.moveTo(bolt.x, bolt.y);
      for (let i = 1; i < steps; i++) {
        const off = (((Math.sin(i * 91.7 + flicker * 37.3 + bolt.seed) * 43758.5) % 1) + 1) % 1;
        const push = (off - 0.5) * this.cell * 0.5;
        ctx.lineTo(lerp(bolt.x, bolt.tx, i / steps) + nx * push, lerp(bolt.y, bolt.ty, i / steps) + ny * push);
      }
      ctx.lineTo(bolt.tx, bolt.ty);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const [width, color, alpha] of [[13, '#4fb8ff', 0.4], [6, '#a9e6ff', 0.8], [2.4, '#ffffff', 1]]) {
        ctx.globalAlpha = (1 - t) * alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return true;
    });
  }

  /** Wind that blows the letters to one side, and the cold while the bees are frozen. */
  #weather(game, dt) {
    const { ctx, width, r } = this;
    const { place } = game.rules;
    if ((place === 'left' || place === 'right') && !this.calm) {
      const way = place === 'left' ? -1 : 1;
      ctx.strokeStyle = '#fff';
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const long = r * (2.4 + (i % 3));
        const run = (this.time * (150 + i * 34) + i * 190) % (width + long * 2);
        const x = way > 0 ? run - long : width + long - run;
        const y = this.top - this.cell * 0.9 + ((i * 0.37) % 1) * this.boardHeight * 0.9;
        ctx.globalAlpha = 0.26 + 0.1 * (i % 2);
        ctx.lineWidth = r * 0.09;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + way * long * 0.3, y - r * 0.4, x + way * long * 0.6, y + r * 0.4, x + way * long, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    this.chill = clamp(this.chill + (game.s.frozen ? dt * 3 : -dt * 2));
    if (!this.chill) return;
    ctx.fillStyle = '#eafaff';
    for (let i = 0; i < 26; i++) {
      const fall = (this.time * (34 + (i % 5) * 9) + i * 97) % (this.boardHeight + this.cell * 2);
      ctx.globalAlpha = this.chill * 0.9;
      ctx.beginPath();
      ctx.arc(((i * 61.8) % 100) / 100 * width + Math.sin(this.time + i) * 9, this.lane - this.cell + fall, r * (0.06 + (i % 3) * 0.035), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The lights are out, but for a little lamp at the fingertip. */
  #darkness(game, finger, dt) {
    this.dim = clamp(this.dim + (game.s.dark ? dt * 5 : -dt * 4));
    if (!this.dim) return;
    const { ctx } = this;
    const { x, y } = finger ?? { x: this.width / 2, y: -999 };
    const light = ctx.createRadialGradient(x, y, this.cell * 0.7, x, y, this.cell * 2.1);
    light.addColorStop(0, `rgba(14, 8, 44, ${0.1 * this.dim})`);
    light.addColorStop(1, `rgba(14, 8, 44, ${0.965 * this.dim})`);
    ctx.fillStyle = light;
    ctx.fillRect(-30, -30, this.width + 60, this.height + 60);
  }

  /**
   * Where the bees wait when the hive is full: in a line from the first one
   * towards the nearer side, which leaves the most room for the message. From
   * the exact middle they go left, as the message is then already on the right.
   */
  #line(bees) {
    const step = this.cell * 1.12;
    const first = this.cellX(bees[0].col);
    let side = first <= this.width / 2 ? -1 : 1;
    const end = first + side * step * (bees.length - 1);
    if (end < this.r || end > this.width - this.r) side = -side;
    return new Map(bees.map((bee, i) => [bee.id, first + side * step * i]));
  }

  #bees(game, dt, over) {
    const size = this.r * 0.95;
    const { speed, speedUp } = game.rules;
    const kind = speed < 0.8 ? 'sleepy' : speed > 1 || speedUp ? 'speedy' : 'worker';
    const all = this.done ? [] : game.s.bees;
    const waiting = over ? [] : all.filter((bee) => bee.waiting);
    const line = waiting.length ? this.#line(waiting) : null;
    // The one with a gift comes last, so that no other bee hides it.
    const order = [...all].sort((a, b) => Boolean(a.power) - Boolean(b.power));
    for (const bee of order) {
      let view = this.bees.get(bee.id);
      const tx = line?.get(bee.id) ?? this.cellX(bee.col);
      if (!view) {
        // Start off screen, or part-way in for a game that was just resumed.
        const from = bee.side < 0 ? -this.r * 2 : this.width + this.r * 2;
        const left = bee.in / (bee.lead || 1);
        view = { x: tx + (from - tx) * left * left, y: this.lane, side: -bee.side, phase: bee.id * 1.7, was: bee.in };
        this.bees.set(bee.id, view);
      }
      if (over) {
        view.y -= dt * 90;
        view.x += view.side * dt * 160;
      } else if (bee.waiting) {
        view.x += (tx - view.x) * Math.min(1, dt * 6);
      } else {
        // Slow down on approach and arrive exactly when the letter drops.
        const before = Math.max(view.was, bee.in, 0.0001);
        const share = clamp(bee.in / before) ** 2;
        const next = tx + (view.x - tx) * share;
        if (Math.abs(next - view.x) > 0.2) view.side = Math.sign(next - view.x);
        view.x = next;
      }
      view.was = bee.in;
      const bob = Math.sin(this.time * 5 + view.phase) * this.cell * 0.05;
      const jitter = bee.waiting && !this.calm ? spread(1.6) : 0;
      const x = view.x + jitter;
      const y = (over ? view.y : this.lane) + bob;
      if (!over) view.y = this.lane;
      const swing = clamp((tx - view.x) / 120, -1, 1) * 0.16;
      if (!over) {
        const tile = { ...bee, ...bee.twist };
        if (bee.power) this.#halo(GLOW[bee.power], bee.id, x - swing * 12, y, CARRY * 1.12);
        this.#stamp(this.#sprite(tile, bee.waiting && !bee.power && !tile.what ? 'wrong' : styleOf(tile)), x - swing * 12, y, CARRY, CARRY, 1, -swing);
        if (tile.ice) this.#stamp(this.sprites.frost(), x - swing * 12, y, CARRY, CARRY, 1, -swing);
      }
      this.#bee(x, y - this.cell * 0.42, size, view.side, view.phase, kind);
    }
    if (line) this.#countdown(this.bees.get(waiting[0].id).x, [...line.values()], game.s.grace / game.rules.grace);
    for (const id of this.bees.keys()) if (!game.s.bees.some((bee) => bee.id === id)) this.bees.delete(id);

    this.leaving = this.leaving.filter((bee) => {
      bee.age += dt;
      const t = bee.age;
      const x = bee.x + bee.side * t * t * 420;
      const y = bee.y - this.cell * 0.42 - t * 60 - t * t * 60;
      if (x < -60 || x > this.width + 60 || t > 2) return false;
      this.#bee(x, y, size, bee.side, bee.phase, kind);
      return true;
    });
  }

  /** Helpers, wasps and babies on their way out. */
  #carriers(dt) {
    const size = this.r * 0.95;
    this.carriers = this.carriers.filter((carrier) => {
      const { by, tile, side, phase } = carrier;
      carrier.age += dt;
      const t = carrier.age;
      if (t > 1.7) return false;
      const x = carrier.x + side * (t * 30 + t * t * 190) + Math.sin(t * 9) * 5;
      const y = carrier.y - t * 90 - t * t * 330;
      if (by === 'home') {
        this.#stamp(this.sprites.tile('', 'baby', null), x, y, lerp(1, 0.75, clamp(t)), undefined, 1, Math.sin(t * 8) * 0.14);
        return true;
      }
      this.#stamp(this.#sprite(tile, styleOf(tile)), x, y, lerp(1, CARRY, clamp(t / 0.3)), undefined, 1, Math.sin(t * 9) * 0.08);
      this.#bee(x, y - this.cell * 0.46, size * 1.1, side, phase, by === 'wasp' ? 'wasp' : 'helper');
      return true;
    });
  }

  /** Time left to make room, as a ring around the first letter that will not fit. */
  #countdown(x, line, left) {
    const { ctx } = this;
    const y = this.lane;
    const radius = this.cell * 0.47;
    ctx.lineCap = 'round';
    ctx.lineWidth = this.cell * 0.13;
    ctx.strokeStyle = 'rgba(90, 10, 0, .4)';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = left < 0.35 && Math.sin(this.time * 18) > 0 ? '#ffffff' : '#ff3a20';
    ctx.beginPath();
    ctx.arc(x, y, radius, -TAU / 4, -TAU / 4 + TAU * clamp(left, 0.001));
    ctx.stroke();

    // The message goes on whichever side of the bees has more room.
    const before = Math.min(...line) - this.cell * 0.66;
    const after = this.width - Math.max(...line) - this.cell * 0.66;
    const room = Math.max(before, after);
    const middle = before > after ? before / 2 : this.width - after / 2;
    const throb = 1 + 0.04 * Math.sin(this.time * 9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const [text, size, dy] of [['Hive full!', 0.5, -0.24], ['Make a word!', 0.34, 0.24]]) {
      ctx.font = `700 ${this.cell * size}px ${FONT}`;
      const fit = Math.min(1, (room - this.cell * 0.2) / ctx.measureText(text).width);
      ctx.font = `700 ${this.cell * size * fit * throb}px ${FONT}`;
      ctx.lineWidth = this.cell * 0.12;
      ctx.strokeStyle = '#8f1505';
      ctx.strokeText(text, middle, y + dy * this.cell - this.cell * 0.1);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, middle, y + dy * this.cell - this.cell * 0.1);
    }
  }

  #bee(x, y, size, side, phase, kind = 'worker', sheet = this.sprites) {
    const { ctx } = this;
    const fit = size / (sheet.r * 0.95); // the sprite is painted at this size
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(side < 0 ? -1 : 1, 1);
    paintWings(ctx, 0, 0, size, Math.sin(this.time * (kind === 'sleepy' ? 34 : 62) + phase));
    ctx.drawImage(sheet.bee(kind), (-sheet.width / 2) * fit, (-sheet.height / 2) * fit, sheet.width * fit, sheet.height * fit);
    ctx.restore();
  }

  #bits(dt) {
    const { ctx } = this;
    this.bits = this.bits.filter((bit) => {
      bit.age += dt;
      if (bit.age >= bit.life) return false;
      bit.vy += 620 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.turn += bit.spin * dt;
      const left = 1 - bit.age / bit.life;
      ctx.globalAlpha = Math.min(1, left * 1.6);
      ctx.fillStyle = bit.color;
      ctx.beginPath();
      if (bit.round) {
        ctx.arc(bit.x, bit.y, bit.size * (0.5 + left * 0.5), 0, TAU);
      } else {
        const r = bit.size * (0.5 + left * 0.5);
        for (let i = 0; i < 6; i++) ctx.lineTo(bit.x + r * Math.cos(bit.turn + i * 1.047), bit.y + r * Math.sin(bit.turn + i * 1.047));
      }
      ctx.fill();
      ctx.globalAlpha = 1;
      return true;
    });
  }

  #floats(dt) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    this.floats = this.floats.filter((float) => {
      float.age += dt;
      if (float.age < 0) return true;
      const t = float.age / float.life;
      if (t >= 1) return false;
      const grow = float.age < 0.18 ? outBack(float.age / 0.18) : 1;
      const y = float.y - float.rise * (1 - (1 - t) ** 2);
      ctx.save();
      ctx.translate(float.x, y);
      ctx.scale(grow, grow);
      ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      ctx.font = `700 ${float.size}px ${FONT}`;
      ctx.lineWidth = float.size * 0.24;
      ctx.strokeStyle = float.edge;
      ctx.strokeText(float.text, 0, 0);
      ctx.fillStyle = float.color;
      ctx.fillText(float.text, 0, 0);
      ctx.restore();
      return true;
    });
  }

  /**
   * A fingertip traces a real word over and over, to show a new player how.
   * Returns where it is now and the letters it has reached, which light up as
   * they do under a real finger, or null when one of them is gone.
   */
  #guide(game, { ids, age }) {
    const spots = ids.map((id) => game.find(id));
    if (!spots.every(Boolean)) return null;
    const points = spots.map(({ col, tile }) => ({ x: this.cellX(col), y: this.cellY(col, tile.y) }));
    const pace = 0.42;
    const total = points.length * pace + 0.9;
    const t = (age % total) / pace;
    const left = total / pace - t;
    const at = clamp(t, 0, points.length - 1);
    const i = Math.min(Math.floor(at), points.length - 2);
    const f = at - i;
    const ease = f * f * (3 - 2 * f);
    const path = left < 0.8 ? [] : ids.slice(0, Math.floor(at + 0.4) + 1); // it lets go before it fades
    if (path.length > this.guided) this.picks.set(path.at(-1), 0);
    this.guided = path.length;
    return {
      x: lerp(points[i].x, points[i + 1].x, ease),
      y: lerp(points[i].y, points[i + 1].y, ease),
      fade: clamp(Math.min(t * 3, left * 1.2)),
      path,
      isWord: path.length === ids.length,
    };
  }

  #fingertip({ x, y, fade }) {
    const { ctx } = this;
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.strokeStyle = 'rgba(74,42,10,.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, this.cell * 0.24, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // --------------------------------------------------------------- title

  /** The start screen: the name in honeycomb over turning rays, with bees going about their day. */
  drawTitle(space, dt) {
    const { ctx, width } = this;
    this.time += dt;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, width, this.height);
    const midY = space.top + space.height / 2;
    const r = Math.min((width - 30) / 6.9, space.height / 4.5, 58);
    if (this.title?.r !== r || this.title.scale !== this.scale) this.title = new SpriteSheet(r, this.scale);
    const sheet = this.title;
    const cell = r * SQRT3;
    const midX = width / 2;
    this.titleSince ??= this.time;
    const age = this.time - this.titleSince;

    const reach = Math.max(width, space.height) * 0.86;
    const light = ctx.createRadialGradient(midX, midY, r, midX, midY, reach);
    light.addColorStop(0, 'rgba(255, 250, 214, .8)');
    light.addColorStop(0.5, 'rgba(255, 246, 190, .3)');
    light.addColorStop(1, 'rgba(255, 246, 190, 0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = this.time * (this.calm ? 0 : 0.12) + (i * TAU) / 12;
      ctx.moveTo(midX, midY);
      ctx.arc(midX, midY, reach, angle, angle + TAU / 26);
    }
    ctx.fill();

    this.letters = [...'BUZZFALL'].map((letter, i) => {
      const row = i < 4 ? 0 : 1;
      const col = i % 4;
      const x = midX + (col - 1.5) * 1.5 * r;
      const rest = midY + (row - 0.5) * cell + (col % 2 === 0 ? -0.25 : 0.25) * cell;
      const t = clamp((age - ((1 - row) * 0.3 + col * 0.07)) / 0.5);
      if (!t && !this.calm) return { x, y: -99 };
      const drop = this.calm ? 0 : (1 - outBounce(t)) * (rest + cell);
      const bob = this.calm ? 0 : Math.sin(this.time * 1.6 + i * 0.8) * 2.2;
      const y = rest - drop + bob;
      const style = ['picked', 'honey', 'valid', 'plain', 'gold', 'plain', 'ticking', 'picked'][i];
      const poke = this.poked?.i === i ? this.time - this.poked.at : 1; // you can tap them
      const size = 1 + (poke < 0.5 ? Math.sin(poke * 25) * 0.22 * (1 - poke * 2) : 0);
      ctx.drawImage(sheet.tile(letter.toLowerCase(), style, null), x - (sheet.width * size) / 2, y - (sheet.height * size) / 2, sheet.width * size, sheet.height * size);
      return { x, y };
    });
    this.titleSize = cell;

    if (this.calm) return;
    for (let i = 0; i < 3; i++) {
      const pace = this.time * (0.42 + i * 0.09) + i * 2.3;
      const x = midX + Math.sin(pace) * width * 0.44;
      const y = midY + Math.sin(pace * 2.3 + i) * cell * 0.35 + (i - 0.8) * cell * 0.75;
      const side = Math.cos(pace) < 0 ? -1 : 1;
      this.#bee(x, y, r * (0.62 + i * 0.08), side, i * 2, ['worker', 'sleepy', 'helper'][i], sheet);
    }
    this.#bits(dt);
  }

  /** The letter of the title at this point jumps. Returns which one it was, or -1. */
  poke(x, y) {
    const i = (this.letters ?? []).findIndex((letter) => Math.hypot(letter.x - x, letter.y - y) < this.titleSize * 0.52);
    if (i === -1) return i;
    this.poked = { i, at: this.time };
    this.burst(this.letters[i].x, this.letters[i].y, ['#ffd34d', '#ff9d0a', '#fff'], 14, { speed: 260, size: 0.16 });
    return i;
  }
}

function outBounce(t) {
  if (t < 0.6) return (t / 0.6) ** 2;
  if (t < 0.85) return 1 - 0.09 * (1 - ((t - 0.725) / 0.125) ** 2);
  return 1 - 0.02 * (1 - ((t - 0.925) / 0.075) ** 2);
}
