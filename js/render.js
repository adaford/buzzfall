// Draws the board, the bees and everything that flies, pops or flashes.
// It only ever reads the game; nothing here changes the rules or the score.

import { COLS, ROWS, CELLS, TUNING, dropHeight, lines } from './engine.js';
import { joins } from './drag.js';
import { SpriteSheet, STYLES, GLOW, FONT, hexPath, paintComb, paintWings } from './sprites.js';

const SQRT3 = Math.sqrt(3);
export const LANE = 1.4; // room above the board for the bees, in cells
const CARRY = 0.62; // size of a letter while a bee is carrying it
const TAU = Math.PI * 2;

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const outBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const spread = (n) => (Math.random() - 0.5) * 2 * n;

export class Renderer {
  constructor(canvas, { calm = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.calm = calm; // the player has asked for reduced motion
    this.sharpest = 3; // most canvas pixels to draw per CSS pixel
    this.reset();
  }

  /** Forget every running effect, for a new game. */
  reset() {
    this.time = 0;
    this.bees = new Map(); // bee id -> { x, y }
    this.leaving = [];
    this.ghosts = [];
    this.bits = [];
    this.rings = [];
    this.bolts = [];
    this.floats = [];
    this.queue = [];
    this.squash = new Map(); // tile id -> age
    this.bounce = new Map(); // tile id -> age, for newly charged tiles
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#fff';
    this.wrong = null; // { ids, age }
  }

  // --------------------------------------------------------------- layout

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

    this.bees.clear();
    if (this.sprites && this.sprites.r === this.r && this.sprites.scale === scale) return;
    this.sprites = new SpriteSheet(this.r, scale);
    this.combMargin = this.r * 0.5;
    const centres = [];
    for (let col = 0; col < COLS; col++) {
      for (let row = 0; row < ROWS; row++) {
        centres.push([
          this.cellX(col) - this.left + this.combMargin,
          this.cellY(col, row) - this.top + this.combMargin,
        ]);
      }
    }
    this.comb = paintComb(centres, this.r, boardWidth + this.combMargin * 2, boardHeight + this.combMargin * 2, scale);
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

  /**
   * The settled tile nearest a point, if within `reach` cells of its middle.
   * Goes by where tiles are drawn, so you always get the one you touched.
   */
  tileNear(game, x, y, reach) {
    let best = null;
    let nearest = reach * this.cell;
    game.s.columns.forEach((column, col) => {
      const dx = this.cellX(col) - x;
      if (Math.abs(dx) > nearest) return;
      column.forEach((tile, row) => {
        if (!game.isSettled(tile, row)) return;
        const distance = Math.hypot(dx, this.cellY(col, tile.y) - y);
        if (distance < nearest) {
          nearest = distance;
          best = { tile, col, row };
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
    if (this.bits.length > 260) return;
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

  float(text, x, y, { size = 26, color = '#fff', life = 1.05, rise = 46, delay = 0 } = {}) {
    this.floats.push({ text, x, y, size, color, life, rise, age: -delay });
  }

  /** Everything you see when a word is played. `play` comes from submit(). */
  showWord(play, praise) {
    const spots = play.spots.map((spot) => ({ x: this.cellX(spot.col), y: this.cellY(spot.col, spot.row) }));
    for (const entry of play.gone) {
      this.ghosts.push({
        ch: entry.tile.ch,
        power: entry.tile.power,
        style: entry.cause === 'word' && !entry.tile.power ? 'valid' : (entry.tile.power ?? 'plain'),
        x: this.cellX(entry.col),
        y: this.cellY(entry.col, entry.tile.y),
        wait: entry.delay,
        age: 0,
        cause: entry.cause,
      });
    }
    for (const blast of play.blasts) {
      const x = this.cellX(blast.col);
      const y = this.cellY(blast.col, blast.row);
      this.later(blast.delay, () => this.#blast(blast, x, y));
    }
    if (play.keeper) {
      const { id, col, row, power } = play.keeper;
      this.bounce.set(id, -play.gone.length * 0.02 - 0.05);
      this.later(play.gone.length * 0.02 + 0.05, () => {
        const x = this.cellX(col);
        const y = this.cellY(col, row);
        this.ring(x, y, GLOW[power], 1.25, { life: 0.5, width: 0.12 });
        this.burst(x, y, [GLOW[power], '#fff'], 12, { speed: 150, size: 0.11 });
      });
    }

    const mid = spots.reduce((sum, p) => ({ x: sum.x + p.x / spots.length, y: sum.y + p.y / spots.length }), { x: 0, y: 0 });
    const x = clamp(mid.x, 76, this.width - 76);
    const y = Math.max(mid.y - this.cell * 0.5, this.top + 30);
    const size = clamp(24 + play.length * 2.4 + (play.times > 1 ? 6 : 0), 26, 46);
    this.float(`+${play.points.toLocaleString('en-US')}`, x, y, { size, delay: 0.08 });
    if (play.times > 1) this.float(`×${play.times}`, x, y + size * 0.95, { size: size * 0.8, color: '#ffe169', delay: 0.16 });
    if (praise) this.float(praise, this.width / 2, this.top + this.cell * 1.3, { size: 34, color: '#fff3c4', life: 1.35, rise: 26, delay: 0.12 });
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
      const tx = this.cellX(end.col);
      const ty = this.cellY(end.col, end.row);
      this.bolts.push({ x, y, tx: tx + (tx - x) * 0.04, ty: ty + (ty - y) * 0.04, age: 0, life: 0.38, seed: Math.random() * 99 });
    }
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
    const x = this.width / 2;
    const y = this.top + this.cell * 2.5;
    // Up while the bee with the gift flies in, and gone soon after it lands.
    this.float(`Level ${level}`, x, y, { size: 46, life: 2, rise: 30, delay: 0.35 });
    this.float('The bees bring a gift!', x, y + 38, { size: 22, color: '#ffe169', life: 2, rise: 30, delay: 0.45 });
    const colors = ['#ffd34d', '#ff9d0a', '#fff', '#8be2ff', '#79cc36'];
    for (let i = 0; i < 5; i++) {
      this.later(i * 0.09, () => this.burst(this.width * (0.15 + i * 0.175), this.top + this.cell * 1.2, colors, 10, { speed: 220, life: 0.9, up: 160 }));
    }
  }

  /** Letters turn grey from the bottom up when the hive is lost. */
  onOver() {
    this.shake = 9;
  }

  // ------------------------------------------------------------- drawing

  /**
   * @param {import('./engine.js').Game} game
   * @param {object} ui what the player is doing:
   *   path (tile ids), ok (the path is a word), hint ({ ids, age } or null),
   *   guide ({ ids, age } or null), over (seconds since the end, or null),
   *   blank (hide the letters, so pausing is no help)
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
    if (game) {
      this.#danger(game);
      this.#tiles(game, ui, dt);
    }
    this.#ghosts(dt);
    this.#rings(dt);
    this.#lightning(dt);
    if (game) this.#bees(game, dt, ui.over !== null);
    this.#bits(dt);
    if (game && ui.guide) this.#guide(game, ui.guide);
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

  /** Red light on the last empty cells as the hive fills up. */
  #danger(game) {
    const level = clamp((game.count / CELLS - 0.72) / 0.2);
    if (!level) return;
    const { ctx } = this;
    ctx.globalAlpha = level * (0.4 + 0.2 * Math.sin(this.time * 6));
    ctx.fillStyle = '#ff2d1a';
    for (let col = 0; col < COLS; col++) {
      for (let row = game.s.columns[col].length; row < ROWS; row++) {
        hexPath(ctx, this.cellX(col), this.cellY(col, row), this.r * 0.93);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  #tiles(game, ui, dt) {
    const { ctx } = this;
    for (const ages of [this.squash, this.bounce]) {
      for (const [id, age] of ages) {
        if (age + dt > 0.5) ages.delete(id);
        else ages.set(id, age + dt);
      }
    }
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
    if (!raised.length) return;

    const color = ui.ok ? '#f3ffdf' : '#fff6da';
    for (const { tile, x, y } of raised) {
      const style = tile.power ?? (ui.ok ? 'valid' : 'picked');
      if (tile.power) this.#stamp(this.sprites.glow(GLOW[tile.power]), x, y, 1.12, 1.12, 0.85);
      this.#stamp(this.sprites.tile(tile.ch, style, tile.power), x, y, 1.07);
      if (tile.power) this.#stamp(this.sprites.ring(ui.ok ? '#8fe04a' : '#ffffff'), x, y, 1.07);
    }
    // Short links between letters show the path without covering them.
    const links = joins(game, ui.path);
    ctx.lineCap = 'round';
    for (const [width, stroke] of [[0.2, ui.ok ? '#3a861a' : '#b86200'], [0.12, color]]) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = this.cell * width;
      ctx.beginPath();
      for (const [i, from] of links.entries()) {
        const a = raised[picked.get(from)];
        const b = raised[i + 1];
        ctx.moveTo(lerp(a.x, b.x, 0.41), lerp(a.y, b.y, 0.41));
        ctx.lineTo(lerp(a.x, b.x, 0.59), lerp(a.y, b.y, 0.59));
      }
      ctx.stroke();
    }
  }

  #tile(tile, x, y, col, row, ui) {
    let sx = 1;
    let sy = 1;
    // A letter grows from bee size to full size as it starts to fall.
    const above = tile.y - (dropHeight(col) - 0.8);
    if (above > 0) sx = sy = lerp(1, CARRY, clamp(above / 0.8));

    const landed = this.squash.get(tile.id);
    if (landed !== undefined && landed < 0.2) {
      const give = Math.sin((landed / 0.2) * Math.PI) * 0.12;
      sx *= 1 + give * 0.6;
      sy *= 1 - give;
      y += give * this.cell * 0.5;
    }
    const charged = this.bounce.get(tile.id);
    if (charged !== undefined) sx = sy = charged < 0 ? 1 : lerp(1.5, 1, outBack(clamp(charged / 0.4)));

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

    let style = tile.power ?? 'plain';
    if (this.wrong?.ids.has(tile.id) && !tile.power) style = 'wrong';
    let { power } = tile;
    if (ui.over !== null) {
      const reach = ui.over * 11; // rows turned grey so far
      if (row < reach) { style = 'gone'; if (power !== 'queen') power = null; }
    }
    if (tile.power && style !== 'gone') this.#halo(tile.power, tile.id, x, y, sx);
    this.#stamp(this.sprites.tile(ui.blank ? '' : tile.ch, style, power), x, y, sx, sy, 1, turn);
  }

  /** The light that pulses behind a power letter. */
  #halo(power, id, x, y, size) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.2 + id);
    this.#stamp(this.sprites.glow(GLOW[power]), x, y, size * (1.02 + pulse * 0.08), undefined, 0.45 + pulse * 0.45);
  }

  #ghosts(dt) {
    this.ghosts = this.ghosts.filter((ghost) => {
      if (ghost.wait > 0) {
        ghost.wait -= dt;
        this.#stamp(this.sprites.tile(ghost.ch, ghost.style, ghost.power), ghost.x, ghost.y, ghost.cause === 'word' ? 1.07 : 1);
        return true;
      }
      if (ghost.age === 0) {
        const colors = ghost.power
          ? [GLOW[ghost.power], '#fff', STYLES[ghost.style].bottom]
          : [STYLES[ghost.style].bottom, STYLES[ghost.style].top, '#ffcf5c'];
        this.burst(ghost.x, ghost.y, colors, ghost.cause === 'word' ? 9 : 6);
      }
      ghost.age += dt;
      const t = ghost.age / 0.2;
      if (t >= 1) return false;
      this.#stamp(this.sprites.tile(ghost.ch, ghost.style, ghost.power), ghost.x, ghost.y,
        t < 0.35 ? lerp(1.07, 1.28, t / 0.35) : lerp(1.28, 0.2, (t - 0.35) / 0.65), undefined, 1 - t * t);
      return true;
    });
  }

  #rings(dt) {
    const { ctx } = this;
    this.rings = this.rings.filter((ring) => {
      ring.age += dt;
      const t = ring.age / ring.life;
      if (t >= 1) return false;
      const ease = 1 - (1 - t) ** 3;
      ctx.globalAlpha = (1 - t) * 0.95;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, lerp(ring.from, ring.to, ease), 0, TAU);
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
    const waiting = over ? [] : game.s.bees.filter((bee) => bee.waiting);
    const line = waiting.length ? this.#line(waiting) : null;
    // The one with a gift comes last, so that no other bee hides it.
    const order = [...game.s.bees].sort((a, b) => Boolean(a.power) - Boolean(b.power));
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
        const power = bee.power ?? null;
        if (power) this.#halo(power, bee.id, x - swing * 12, y, CARRY * 1.12);
        this.#stamp(this.sprites.tile(bee.ch, power ?? (bee.waiting ? 'wrong' : 'plain'), power), x - swing * 12, y, CARRY, CARRY, 1, -swing);
      }
      this.#bee(x, y - this.cell * 0.42, size, view.side, view.phase);
    }
    if (line) this.#countdown(this.bees.get(waiting[0].id).x, [...line.values()], game.s.grace / TUNING.grace);
    for (const id of this.bees.keys()) if (!game.s.bees.some((bee) => bee.id === id)) this.bees.delete(id);

    this.leaving = this.leaving.filter((bee) => {
      bee.age += dt;
      const t = bee.age;
      const x = bee.x + bee.side * t * t * 420;
      const y = bee.y - this.cell * 0.42 - t * 60 - t * t * 60;
      if (x < -60 || x > this.width + 60 || t > 2) return false;
      this.#bee(x, y, size, bee.side, bee.phase);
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

  #bee(x, y, size, side, phase, sheet = this.sprites) {
    const { ctx } = this;
    const fit = size / (sheet.r * 0.95); // the sprite is painted at this size
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(side < 0 ? -1 : 1, 1);
    paintWings(ctx, 0, 0, size, Math.sin(this.time * 62 + phase));
    ctx.drawImage(sheet.bee(), (-sheet.width / 2) * fit, (-sheet.height / 2) * fit, sheet.width * fit, sheet.height * fit);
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
      ctx.strokeStyle = '#4a2a0a';
      ctx.strokeText(float.text, 0, 0);
      ctx.fillStyle = float.color;
      ctx.fillText(float.text, 0, 0);
      ctx.restore();
      return true;
    });
  }

  /** A fingertip that traces a real word, to show a new player how. */
  #guide(game, guide) {
    const spots = guide.ids.map((id) => game.find(id)).filter(Boolean)
      .map(({ col, tile }) => ({ x: this.cellX(col), y: this.cellY(col, tile.y) }));
    if (spots.length < guide.ids.length) return;
    const { ctx } = this;
    const pace = 0.42;
    const total = spots.length * pace + 0.9;
    const t = (guide.age % total) / pace;
    const at = clamp(t, 0, spots.length - 1);
    const i = Math.min(Math.floor(at), spots.length - 2);
    const f = at - i;
    const ease = f * f * (3 - 2 * f);
    const x = lerp(spots[i].x, spots[i + 1].x, ease);
    const y = lerp(spots[i].y, spots[i + 1].y, ease);
    const fade = clamp(Math.min(t * 3, (total / pace - t) * 1.2));
    ctx.globalAlpha = fade * 0.75;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = this.cell * 0.13;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(spots[0].x, spots[0].y);
    for (let k = 1; k <= i; k++) ctx.lineTo(spots[k].x, spots[k].y);
    ctx.lineTo(x, y);
    ctx.stroke();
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

  /** The start screen: the name in honeycomb, with bees going about their day. */
  drawTitle(space, dt) {
    const { ctx, width } = this;
    this.time += dt;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, width, this.height);
    const midY = space.top + space.height / 2;
    const r = Math.min((width - 36) / 6.9, space.height / 4.7, 56);
    if (this.title?.r !== r || this.title.scale !== this.scale) this.title = new SpriteSheet(r, this.scale);
    const sheet = this.title;
    const cell = r * SQRT3;
    const midX = width / 2;
    this.titleSince ??= this.time;
    const age = this.time - this.titleSince;

    [...'BUZZFALL'].forEach((letter, i) => {
      const row = i < 4 ? 0 : 1;
      const col = i % 4;
      const x = midX + (col - 1.5) * 1.5 * r;
      const rest = midY + (row - 0.5) * cell + (col % 2 === 0 ? -0.25 : 0.25) * cell;
      const t = clamp((age - ((1 - row) * 0.3 + col * 0.07)) / 0.5);
      if (!t && !this.calm) return;
      const drop = this.calm ? 0 : (1 - outBounce(t)) * (rest + cell);
      const bob = this.calm ? 0 : Math.sin(this.time * 1.6 + i * 0.8) * 2.2;
      const y = rest - drop + bob;
      const style = i === 1 || i === 4 ? 'honey' : 'plain';
      const sprite = sheet.tile(letter.toLowerCase(), style, null);
      ctx.drawImage(sprite, x - sheet.width / 2, y - sheet.height / 2, sheet.width, sheet.height);
    });

    if (this.calm) return;
    for (let i = 0; i < 3; i++) {
      const pace = this.time * (0.42 + i * 0.09) + i * 2.3;
      const x = midX + Math.sin(pace) * width * 0.44;
      const y = midY + Math.sin(pace * 2.3 + i) * cell * 0.35 + (i - 0.8) * cell * 0.75;
      const side = Math.cos(pace) < 0 ? -1 : 1;
      this.#bee(x, y, r * (0.62 + i * 0.08), side, i * 2, sheet);
    }
  }
}

function outBounce(t) {
  if (t < 0.6) return (t / 0.6) ** 2;
  if (t < 0.85) return 1 - 0.09 * (1 - ((t - 0.725) / 0.125) ** 2);
  return 1 - 0.02 * (1 - ((t - 0.925) / 0.075) ** 2);
}
