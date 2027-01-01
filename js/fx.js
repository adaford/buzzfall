// Effects that play over the whole screen, above menus and cards: the honeycomb
// curtain between screens, confetti, sparks, rays, shockwaves and flying honey.
// They share one canvas, which is hidden whenever nothing is on show.

import { hexPath } from './sprites.js';

const TAU = Math.PI * 2;
const SQRT3 = Math.sqrt(3);
const COVER = 0.32; // seconds for the curtain to close
const CLEAR = 0.36; // and to open again
const POP = 0.17; // how long one hexagon of it takes to grow
const DROP = 0.2; // and to shrink
const PATIENCE = 6; // seconds to wait for a change of screens before opening anyway
const LONGEST_STEP = 0.1; // after a stall, carry on from where we were
const WATCH = 200; // milliseconds between checks that frames are still coming

const PARTY = ['#ffb327', '#ff7a5c', '#c86bf5', '#4aa8f7', '#79cc36', '#ffe169'];
const SPARKS = ['#ffe169', '#ffb327', '#ff9d0a', '#fffaf0'];
// The shaded side of each colour of the game; mixing in brown makes them muddy.
const SHADES = {
  '#ffb327': '#c46a00', '#ffe169': '#d98600', '#ff9d0a': '#b86200', '#fffaf0': '#d99a35',
  '#ff7a5c': '#c23b26', '#c86bf5': '#7a28c4', '#4aa8f7': '#1459cc', '#79cc36': '#3a861a',
};
const FLASH = '#fff3c0';
const WALL = '#b05e00';
const TONES = [
  { rim: '#fff0ab', edge: '#c67400', top: '#ffd857', bottom: '#ffb01f' },
  { rim: '#ffe48c', edge: '#b86200', top: '#ffc53c', bottom: '#ff9d0a' },
  { rim: '#ffd670', edge: '#a85400', top: '#ffb12c', bottom: '#f58500' },
];

const sharpness = () => Math.min(window.devicePixelRatio || 1, 3);
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const between = (lo, hi) => lo + Math.random() * (hi - lo);
const outBack = (t) => 1 + 2.9 * (t - 1) ** 3 + 1.9 * (t - 1) ** 2;
const inBack = (t) => 2.7 * t ** 3 - 1.7 * t ** 2;
const outCubic = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);

export class Fx {
  constructor(canvas, { calm = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.calm = calm; // the player has asked for reduced motion
    this.awake = false;
    this.curtain = null;
    this.sprites = new Map();
    this.#empty();
    canvas.style.display = 'none';
    // Turning the phone: redraw at once, so no stretched picture is ever shown.
    new ResizeObserver(() => {
      if (this.awake && this.#fit()) this.#draw();
    }).observe(canvas);
    setTimeout(() => this.#prepare(), 800);
  }

  /** Paint the usual sprites one by one in quiet moments, so no effect starts with a hitch. */
  #prepare() {
    if (!this.awake) this.#fit();
    const jobs = [() => this.#glowSprite(FLASH), () => this.#glowSprite(PARTY[0]), () => this.#beamSprite('#ffe169'), () => this.#dropSprite(PARTY[0])];
    if (!this.calm) TONES.forEach((_, tone) => jobs.push(() => this.#cellSprite(tone)));
    for (const color of SPARKS) jobs.push(() => this.#starSprite(color), () => this.#sparkSprite(color));
    for (const color of PARTY) {
      jobs.push(() => this.#starSprite(color), () => this.#paperSprite(color, false), () => this.#paperSprite(color, true));
      for (let twist = 0; twist < TWISTS; twist++) jobs.push(() => this.#ribbonSprite(color, twist));
    }
    const next = () => {
      if (!this.awake) jobs.shift()();
      if (jobs.length) setTimeout(next, 30);
    };
    next();
  }

  /** Paint the sprites again, in case Safari has lost some. */
  repaint() {
    this.sprites.clear();
    this.#prepare();
  }

  /** True from the start of a wipe until the screen is clear again. */
  get wiping() { return this.curtain !== null; }

  // ------------------------------------------------------------- effects

  /**
   * Close a curtain of honeycomb, run change() behind it, and open it again.
   * Resolves when the screen is clear, even if change() fails; the error is
   * then reported to the page as an uncaught one.
   */
  wipe(change) {
    return new Promise((resolve) => {
      this.#wake();
      if (!this.curtain) this.curtain = { phase: 'cover', t: 0, wait: 0, wave: 0, busy: false, next: 0, calls: [], from: null };
      const c = this.curtain;
      c.calls.push({ change, resolve });
      if (c.phase !== 'clear') return;
      // Already opening: close again from the present sizes.
      c.from = this.calm ? 1 - clamp(c.t / CLEAR) : this.cells.map((cell) => this.#cellSize(cell));
      c.phase = 'cover';
      c.t = 0;
    });
  }

  /** Paper hexagons, ribbons and stars shot up from both lower corners. */
  confetti({ count = 150, power = 1 } = {}) {
    this.#wake();
    const { width: w, height: h } = this;
    const total = this.calm ? Math.min(24, Math.ceil(count / 6)) : count;
    const pieces = [];
    for (let i = 0; i < total; i++) {
      const roll = Math.random();
      const kind = roll < 0.56 ? 'hex' : roll < 0.78 ? 'ribbon' : 'star';
      const near = Math.random() ** 1.6; // most are far away and small
      const color = PARTY[i % PARTY.length];
      const size = lerp(0.7, 1.7, near) * { hex: 10.5, ribbon: 23, star: 12.5 }[kind];
      const piece = {
        kind, color, size, near, age: 0, life: 7,
        angle: between(0, TAU), spin: between(-4, 4),
        flip: between(0, TAU), tumble: between(5, 12) * (Math.random() < 0.5 ? -1 : 1),
        phase: between(0, TAU), sway: between(90, 260), drag: between(2.1, 2.9),
      };
      if (this.calm) {
        Object.assign(piece, {
          x: between(0.04, 0.96) * w, y: between(-0.05, 0.5) * h, vx: 0, vy: 40, life: between(2.6, 3.8),
          gravity: 90, drag: 1.6, spin: between(-0.5, 0.5), flip: 0, tumble: 0, sway: 14, wait: between(0, 0.7), fade: true,
        });
      } else {
        const left = i % 2 === 0;
        // Aimed across the screen, high and low, fastest up the middle of the fan.
        const aim = between(0.1, 0.62);
        const speed = between(0.45, 1.12) * (1.12 - Math.abs(aim - 0.3)) * Math.sqrt(power) * (h * 2.9 + 260);
        Object.assign(piece, {
          x: left ? -14 : w + 14, y: h + 14,
          vx: Math.sin(aim) * speed * (left ? 1 : -1) * clamp(w / h / 0.46, 0.8, 1.7), vy: -Math.cos(aim) * speed,
          gravity: between(700, 980), wait: Math.random() ** 2 * 0.34,
        });
      }
      pieces.push(piece);
    }
    pieces.sort((a, b) => a.near - b.near);
    this.pieces.push(...pieces);
  }

  /** Sparks and little stars from a point. `size` is the radius of a star. */
  burst(x, y, { colors = SPARKS, count = 22, size = 9, power = 1 } = {}) {
    this.#wake();
    const total = this.calm ? Math.min(6, count) : count;
    const start = between(0, TAU);
    for (let i = 0; i < total; i++) {
      const angle = start + ((i + between(-0.35, 0.35)) / total) * TAU;
      const isStar = this.calm || i % 2 === 0;
      const speed = (isStar ? between(330, 880) : between(520, 1300)) * power * (this.calm ? 0.2 : 1);
      this.bits.push({
        kind: isStar ? 'star' : 'spark', color: colors[i % colors.length], age: 0,
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: size * (isStar ? between(0.6, 1.15) : between(0.55, 0.9)),
        life: this.calm ? 1.1 : isStar ? between(0.6, 0.95) : between(0.35, 0.6),
        gravity: this.calm ? 0 : isStar ? 620 : 260, drag: isStar ? 3.4 : 4.6,
        angle: between(0, TAU), spin: this.calm ? 0 : between(-9, 9),
      });
    }
    if (!this.calm) this.flashes.push({ x, y, radius: size * 6.5 * Math.sqrt(power), life: 0.2, age: 0 });
  }

  /** Turning rays of light. The middle is left open so they seem to be behind. */
  rays(x, y, { color = '#ffe169', radius = 170, life = 1.6 } = {}) {
    this.#wake();
    this.beams.push({ x, y, color, radius, life, age: 0, turn: between(0, TAU) });
  }

  /** A shockwave. */
  ring(x, y, { color = '#ffe169', radius = 120, life = 0.5 } = {}) {
    this.#wake();
    this.rings.push({ x, y, color, radius, life: this.calm ? life * 1.5 : life, age: 0 });
  }

  /**
   * A drop of honey that swoops from one point { x, y } to another. `size` is
   * its radius. Resolves when it lands, or at once if it is cleared away.
   */
  fly(from, to, { color = '#ffb327', size = 11, delay = 0, life = 0.55 } = {}) {
    this.#wake();
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const far = Math.hypot(dx, dy) || 1;
    // Bow out to one side, towards whichever side has more room.
    const side = (from.x + to.x) / 2 < this.width / 2 ? 1 : -1;
    const bow = far * (this.calm ? 0.12 : between(0.3, 0.46)) * (dy > 0 ? -side : side);
    const mid = { x: from.x + dx * 0.3 - (dy / far) * bow, y: from.y + dy * 0.3 + (dx / far) * bow };
    return new Promise((resolve) => {
      this.drops.push({ from, mid, to, color, size, age: -delay, life, landed: false, resolve });
    });
  }

  /** Drop everything except a wipe in progress. */
  clear() {
    const { drops } = this;
    this.#empty();
    for (const drop of drops) drop.resolve();
  }

  #empty() {
    this.pieces = [];
    this.bits = [];
    this.flashes = [];
    this.beams = [];
    this.rings = [];
    this.drops = [];
  }

  // --------------------------------------------------------------- clock

  #wake() {
    if (this.awake) return;
    this.awake = true;
    this.canvas.style.display = 'block'; // it has no size until it is shown
    this.#fit();
    this.last = null;
    this.missed = 0;
    this.stopped = false;
    this.#next();
    this.watch = setInterval(() => this.#check(), WATCH);
  }

  #sleep() {
    this.awake = false;
    clearInterval(this.watch);
    cancelAnimationFrame(this.request);
    this.#blank();
    this.canvas.style.display = 'none';
  }

  #next() {
    this.request = requestAnimationFrame((now) => this.#frame(now));
  }

  #frame(now) {
    if (!this.awake) return;
    this.missed = 0;
    this.stopped = false;
    const dt = this.last === null ? 0 : clamp((now - this.last) / 1000, 0, LONGEST_STEP);
    this.last = now;
    this.#step(dt);
    this.#draw();
    if (this.#busy()) this.#next();
    else this.#sleep();
  }

  #busy() {
    return Boolean(this.curtain || this.pieces.length || this.bits.length || this.flashes.length
      || this.beams.length || this.rings.length || this.drops.length);
  }

  /**
   * A page in the background gets timers but no frames. Whoever is waiting for
   * an effect must not wait for ever, so finish everything there and then.
   */
  #check() {
    this.missed++;
    if (this.missed < 4 && !document.hidden) return;
    this.stopped = true;
    this.clear();
    this.#skip();
  }

  #skip() {
    const c = this.curtain;
    if (c?.busy) return; // #run() comes back here
    if (c && c.next < c.calls.length) {
      c.phase = 'hold';
      this.#run();
      return;
    }
    if (c) this.#finish();
    this.#sleep();
  }

  #step(dt) {
    if (this.curtain) this.#stepCurtain(dt);
    const age = (list) => list.filter((one) => (one.age += dt) < one.life);
    this.flashes = age(this.flashes);
    this.beams = age(this.beams);
    this.rings = age(this.rings);
    this.bits = age(this.bits);
    for (const bit of this.bits) move(bit, dt);

    this.pieces = this.pieces.filter((p) => {
      if (p.wait > 0) { p.wait -= dt; return true; }
      p.age += dt;
      p.vx += Math.sin(p.age * 3.4 + p.phase) * p.sway * dt;
      move(p, dt);
      // They spin fast out of the cannon and settle into a lazy tumble.
      p.flip += p.tumble * (0.45 + 1.4 * Math.exp(-p.age * 2)) * dt;
      return p.age < p.life && (p.vy < 0 || p.y < this.height + 40);
    });

    this.drops = this.drops.filter((drop) => {
      drop.age += dt;
      if (drop.age >= drop.life && !drop.landed) {
        drop.landed = true;
        drop.resolve();
      }
      return drop.age < drop.life + 0.16; // the tail is still coming in
    });
  }

  // ------------------------------------------------------------- curtain

  #stepCurtain(dt) {
    const c = this.curtain;
    if (c.phase === 'cover') {
      c.t += dt;
      // The change waits for the next frame, so that slow work in it stops
      // the picture on a closed curtain and not on a nearly closed one.
      if (c.t >= COVER) { c.phase = 'hold'; c.wait = 0; }
      return;
    }
    // A slow change: a wave runs through the honeycomb meanwhile.
    c.wait += dt;
    c.wave = clamp(c.wave + (c.phase === 'hold' && c.wait > 0.3 ? 3 : -8) * dt);
    if (c.phase === 'hold') {
      if (c.busy) return;
      if (c.next < c.calls.length) { this.#run(); return; }
      c.phase = 'clear';
      c.t = 0;
      return;
    }
    // The new screen may take a while to appear; do not let that eat the start.
    c.t += c.t ? dt : Math.min(dt, 1 / 30);
    if (c.t >= CLEAR) this.#finish();
  }

  /** Run the next change of screens; each one runs exactly once. */
  async #run() {
    const c = this.curtain;
    c.busy = true;
    let timer;
    try {
      const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Fx.wipe: gave up waiting for change()')), PATIENCE * 1000);
      });
      await Promise.race([c.calls[c.next++].change?.(), late]);
    } catch (error) {
      reportError(error);
    }
    clearTimeout(timer);
    c.busy = false;
    if (this.stopped) this.#skip();
  }

  #finish() {
    const { calls } = this.curtain;
    this.curtain = null;
    for (const call of calls) call.resolve();
  }

  /** Lay out the hexagons: about the same number on any screen. */
  #layCells() {
    const { width: w, height: h } = this;
    const r = (this.cellR = Math.max(40, Math.sqrt((w * h) / 104)));
    const tall = r * SQRT3;
    const cols = Math.ceil((w - r) / (1.5 * r)) + 1;
    const rows = Math.ceil(h / tall) + 1;
    const left = (w - (cols - 1) * 1.5 * r) / 2;
    const top = (h - (rows - 0.5) * tall) / 2 + tall / 2 - tall * 0.25;
    this.cells = [];
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const x = left + col * 1.5 * r;
        const y = top + (row + (col % 2 ? 0.5 : 0)) * tall;
        // The sweep runs from the bottom left to the top right.
        const along = clamp((x / w) * 0.42 + (1 - y / h) * 0.58);
        this.cells.push({
          x, y, tone: (col * 2 + row + (Math.random() < 0.3 ? 1 : 0)) % TONES.length,
          late: clamp(along * 0.84 + Math.random() * 0.16), turn: between(0.5, 1) * (Math.random() < 0.5 ? -1 : 1),
        });
      }
    }
    this.cells.sort((a, b) => a.late - b.late);
  }

  /** How far one hexagon has come: 0 is not there, 1 is fitting its place. */
  #cellSize(cell, index) {
    const c = this.curtain;
    if (c.phase === 'cover') return Math.max(c.from?.[index] ?? 0, outBack(clamp((c.t - cell.late * (COVER - POP)) / POP)));
    const wave = 1 + c.wave * 0.07 * Math.sin(c.wait * 6 - cell.late * 7);
    if (c.phase === 'hold') return wave;
    return wave * Math.max(0, 1 - inBack(clamp((c.t - cell.late * (CLEAR - DROP)) / DROP)));
  }

  #drawCurtain() {
    const { ctx, curtain: c, cellR: r, width: w, height: h, scale } = this;
    if (this.calm) {
      let alpha = 1;
      if (c.phase === 'cover') alpha = Math.max(c.from ?? 0, smooth(clamp(c.t / (COVER * 0.7))));
      if (c.phase === 'clear') alpha = 1 - smooth(clamp(c.t / CLEAR));
      const honey = ctx.createLinearGradient(0, 0, 0, h);
      honey.addColorStop(0, '#ffd257');
      honey.addColorStop(1, '#ffab1c');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = honey;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      return;
    }
    const shown = [];
    this.cells.forEach((cell, index) => {
      const size = this.#cellSize(cell, index);
      if (size <= 0.02) return;
      // Turning a little as it grows; a cell that fits its place is straight.
      shown.push({ cell, size, turn: size < 1 ? (1 - size) ** 1.5 * cell.turn : 0 });
    });
    // The wax between the cells, and their shadow on the screen, one fill each.
    if (c.phase !== 'hold') {
      ctx.fillStyle = 'rgba(60, 30, 0, .22)';
      this.#cellsPath(shown, 1.05, r * 0.13);
    }
    ctx.fillStyle = WALL;
    if (c.phase === 'hold') ctx.fillRect(0, 0, w, h);
    else this.#cellsPath(shown, 1.03, 0);
    for (const { cell, size, turn } of shown) {
      const sprite = this.#cellSprite(cell.tone);
      this.#stamp(sprite, cell.x, cell.y, turn, size / scale, size / scale);
    }
    this.#plain();
  }

  /** Six sharp corners per cell. Small cells stand alone, so theirs are tucked in. */
  #cellsPath(shown, grow, down) {
    const { ctx, cellR } = this;
    ctx.beginPath();
    for (const { cell, size, turn } of shown) {
      const r = cellR * size * lerp(0.9, grow, clamp((size - 0.86) * 7));
      for (let i = 0; i < 6; i++) {
        const a = turn + (i * TAU) / 6;
        const x = cell.x + r * Math.cos(a);
        const y = cell.y + down * size + r * Math.sin(a);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
  }

  // ------------------------------------------------------------- drawing

  /** Match the canvas to its box. True if that changed anything. */
  #fit() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const scale = sharpness();
    if (w === this.width && h === this.height && scale === this.scale) return false;
    if (scale !== this.scale) this.sprites.clear();
    this.width = w;
    this.height = h;
    this.scale = scale;
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.#layCells();
    for (const key of this.sprites.keys()) if (key.startsWith('cell')) this.sprites.delete(key);
    if (this.curtain && !this.calm) this.curtain.from = null; // those were the old cells
    return true;
  }

  #blank() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalAlpha = 1;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Back to plain CSS pixels. */
  #plain() {
    this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
  }

  /** Draw a sprite centred on a point, turned and then squeezed. */
  #stamp(sprite, x, y, angle, sx, sy) {
    const { ctx, scale } = this;
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    ctx.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, x * scale, y * scale);
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
  }

  #draw() {
    this.#blank();
    const closed = this.curtain?.phase === 'hold';
    if (!closed) {
      this.#drawBeams();
      this.#drawRings();
      this.#drawBits();
      this.#drawPieces();
      this.#plain();
      this.ctx.globalAlpha = 1;
      for (const drop of this.drops) if (drop.age >= 0) this.#drawDrop(drop);
    }
    this.#plain();
    if (this.curtain) this.#drawCurtain();
  }

  #drawBeams() {
    for (const b of this.beams) {
      const k = b.age / b.life;
      const sprite = this.#beamSprite(b.color);
      const size = ((b.radius * 2) / sprite.width) * (this.calm ? 1 : lerp(0.7, 1, outCubic(clamp(k * 3))));
      const shine = Math.min(smooth(clamp(k / 0.22)), smooth(clamp((1 - k) / 0.4)));
      const turn = b.turn + b.age * (this.calm ? 0.06 : 0.55);
      this.ctx.globalAlpha = shine * 0.85;
      this.#stamp(sprite, b.x, b.y, turn, size, size);
      this.ctx.globalAlpha = shine * 0.5;
      this.#stamp(sprite, b.x, b.y, -turn * 0.7, size * 0.86, -size * 0.86);
    }
  }

  #drawRings() {
    const { ctx } = this;
    this.#plain();
    for (const ring of this.rings) {
      const k = ring.age / ring.life;
      const out = outCubic(k);
      const r = ring.radius * lerp(0.12, 1, out);
      const wide = ring.radius * 0.2 * (1 - k) ** 1.3 + 0.5;
      ctx.globalAlpha = clamp((1 - k) * 2) * (this.calm ? 0.5 : 0.95);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = wide;
      circle(ctx, ring.x, ring.y, r);
      ctx.stroke();
      ctx.strokeStyle = '#fffdf2';
      ctx.lineWidth = wide * 0.36;
      circle(ctx, ring.x, ring.y, r + wide * 0.2);
      ctx.stroke();
    }
  }

  #drawBits() {
    const { ctx, scale } = this;
    for (const f of this.flashes) {
      const k = f.age / f.life;
      const sprite = this.#glowSprite(FLASH);
      const size = ((f.radius * 2) / sprite.width) * lerp(0.5, 1, outCubic(k));
      ctx.globalAlpha = (1 - k) * 0.9;
      this.#stamp(sprite, f.x, f.y, 0, size, size);
    }
    for (const b of this.bits) {
      const k = b.age / b.life;
      if (b.kind === 'spark') {
        // Long while fast, a dot when it stops.
        const long = clamp(Math.hypot(b.vx, b.vy) / 420, 0.45, 2.2);
        const size = (b.size / (SPRITE * scale)) * (1 - k ** 3);
        ctx.globalAlpha = 1;
        this.#stamp(this.#sparkSprite(b.color), b.x, b.y, Math.atan2(b.vy, b.vx), size * long, size);
      } else {
        const size = (b.size / (SPRITE * scale)) * Math.min(outBack(clamp(k * 5)), clamp((1 - k) * 3.2));
        ctx.globalAlpha = this.calm ? smooth(clamp((1 - k) * 2)) : 1;
        this.#stamp(this.#starSprite(b.color), b.x, b.y, b.angle, size, size);
      }
    }
  }

  #drawPieces() {
    const { ctx, scale } = this;
    for (const p of this.pieces) {
      if (p.wait > 0) continue;
      const face = Math.cos(p.flip);
      let size = p.size / (SPRITE * scale);
      ctx.globalAlpha = p.fade ? smooth(Math.min(1, p.age * 2, (p.life - p.age) * 1.4)) : 1;
      if (p.kind === 'ribbon') {
        const twist = ((Math.floor((p.flip / TAU) * TWISTS) % TWISTS) + TWISTS) % TWISTS;
        this.#stamp(this.#ribbonSprite(p.color, twist), p.x, p.y, p.angle, size, size);
        continue;
      }
      const sprite = p.kind === 'hex' ? this.#paperSprite(p.color, face < 0) : this.#starSprite(p.color);
      // Never quite edge on, or it would blink out.
      this.#stamp(sprite, p.x, p.y, p.angle, size, size * Math.max(0.1, Math.abs(face)));
    }
  }

  #drawDrop(d) {
    const { ctx, calm } = this;
    const at = (age) => {
      const k = clamp(age / d.life);
      // A small breath before it goes, then faster and faster.
      return along(d, calm ? smooth(k) : lerp(k * k, k ** 3, 0.35) - 0.05 * Math.sin(Math.min(1, k * 3) * Math.PI));
    };
    const landing = clamp((d.age - d.life) / 0.16); // 0 until it lands
    const [x, y] = at(d.age);

    const tail = calm ? 0.08 : 0.17;
    const points = [];
    for (let i = 0; i <= 12; i++) points.push(at(d.age - (i / 12) * tail));
    const taper = d.size * (1 - landing);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = d.color;
    tailPath(ctx, points, taper * 0.92);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#fff3c0';
    tailPath(ctx, points.slice(0, 9), taper * 0.42);
    ctx.fill();

    const grown = calm ? smooth(clamp(d.age / 0.15)) : outBack(clamp(d.age / 0.16));
    const glow = this.#glowSprite(d.color);
    const halo = ((d.size * 6.4) / glow.width) * grown * (1 + landing * 0.7);
    ctx.globalAlpha = 0.85 * (1 - landing);
    this.#stamp(glow, x, y, 0, halo, halo);
    if (!landing) {
      const [bx, by] = at(d.age - 0.02);
      const speed = Math.hypot(x - bx, y - by);
      const stretch = calm ? 0 : clamp(speed / 26, 0, 0.45);
      const size = (d.size / (SPRITE * this.scale)) * grown;
      ctx.globalAlpha = 1;
      this.#stamp(this.#dropSprite(d.color), x, y, speed > 0.2 ? Math.atan2(y - by, x - bx) : 0, size * (1 + stretch), size * (1 - stretch * 0.45));
    }
    this.#plain();
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------- sprites
  // Each is painted once, around its middle, with a radius of SPRITE pixels.

  #sprite(key, reach, paint, r = SPRITE) {
    let sprite = this.sprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = Math.ceil(reach * r * this.scale) * 2;
      const ctx = sprite.getContext('2d');
      ctx.translate(sprite.width / 2, sprite.height / 2);
      ctx.scale(this.scale * r, this.scale * r);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      paint(ctx);
      this.sprites.set(key, sprite);
    }
    return sprite;
  }

  /** One cell of the curtain: a chunky lozenge of honey with a light rim. */
  #cellSprite(tone) {
    return this.#sprite(`cell${tone}`, 1.05, (ctx) => {
      const { rim, edge, top, bottom } = TONES[tone];
      ctx.fillStyle = edge;
      hexPath(ctx, 0, 0.03, 0.985, 0.24);
      ctx.fill();
      ctx.fillStyle = rim;
      hexPath(ctx, 0, -0.025, 0.955, 0.24);
      ctx.fill();
      const honey = ctx.createLinearGradient(-0.3, -0.85, 0.3, 0.85);
      honey.addColorStop(0, top);
      honey.addColorStop(1, bottom);
      ctx.fillStyle = honey;
      hexPath(ctx, 0.008, -0.01, 0.86, 0.26);
      ctx.fill();
      ctx.save();
      hexPath(ctx, 0.008, -0.01, 0.86, 0.26);
      ctx.clip();
      // Light collecting at the bottom, as it does in a jar of honey.
      const pool = ctx.createRadialGradient(0.2, 0.72, 0, 0.2, 0.72, 0.8);
      pool.addColorStop(0, 'rgba(255, 236, 150, .6)');
      pool.addColorStop(1, 'rgba(255, 236, 150, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      // The gloss follows the upper left edges.
      ctx.strokeStyle = 'rgba(255, 255, 255, .78)';
      ctx.lineWidth = 0.115;
      ctx.beginPath();
      ctx.moveTo(-0.61, -0.16);
      ctx.lineTo(-0.41, -0.52);
      ctx.quadraticCurveTo(-0.36, -0.6, -0.26, -0.6);
      ctx.lineTo(-0.04, -0.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0.16, -0.6);
      ctx.lineTo(0.17, -0.6);
      ctx.stroke();
    }, this.cellR);
  }

  #paperSprite(color, back) {
    return this.#sprite(`paper${color}${back}`, 1.1, (ctx) => {
      ctx.fillStyle = back ? mix(shade(color), '#4a2a0a', 0.2) : shade(color);
      hexPath(ctx, 0, 0, 1, 0.25);
      ctx.fill();
      ctx.fillStyle = back ? mix(color, shade(color), 0.6) : color;
      hexPath(ctx, 0, -0.05, 0.86, 0.25);
      ctx.fill();
      if (back) return;
      ctx.fillStyle = mix(color, '#ffffff', 0.5);
      hexPath(ctx, -0.06, -0.12, 0.5, 0.3);
      ctx.fill();
    });
  }

  /** A curly streamer, at one of the stages of a full turn. */
  #ribbonSprite(color, twist) {
    return this.#sprite(`ribbon${color}${twist}`, 1.15, (ctx) => {
      const steps = 40;
      const at = (i) => {
        const a = (i / steps) * TAU * 1.6 + (twist / TWISTS) * TAU;
        return [lerp(-0.92, 0.92, i / steps), 0.24 * Math.sin(a), Math.cos(a)];
      };
      for (const front of [false, true]) {
        for (let i = 0; i < steps; i++) {
          const [x1, y1, depth] = at(i);
          const [x2, y2] = at(i + 1);
          if (depth < 0 !== front) continue;
          ctx.fillStyle = front ? mix(color, '#ffffff', clamp(-depth) * 0.42) : mix(color, shade(color), 0.75);
          ctx.beginPath();
          ctx.moveTo(x1 - 0.08, y1 - 0.13);
          ctx.lineTo(x2 - 0.07, y2 - 0.13); // overlapping a little hides the seams
          ctx.lineTo(x2 + 0.09, y2 + 0.13);
          ctx.lineTo(x1 + 0.08, y1 + 0.13);
          ctx.fill();
        }
      }
    });
  }

  #starSprite(color) {
    return this.#sprite(`star${color}`, 1.2, (ctx) => {
      const star = (y, size, round) => {
        ctx.lineWidth = round;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = (i % 2 ? 0.52 : 1) * size;
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          ctx.lineTo(r * Math.cos(a), y + r * Math.sin(a));
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };
      ctx.fillStyle = ctx.strokeStyle = shade(color);
      star(0.03, 0.82, 0.34);
      ctx.fillStyle = ctx.strokeStyle = color;
      star(-0.02, 0.72, 0.2);
      ctx.fillStyle = ctx.strokeStyle = mix(color, '#ffffff', 0.6);
      star(-0.08, 0.36, 0.14);
    });
  }

  #sparkSprite(color) {
    return this.#sprite(`spark${color}`, 1.1, (ctx) => {
      const streak = (long, wide) => {
        ctx.beginPath();
        ctx.moveTo(-long, 0);
        ctx.quadraticCurveTo(long * 0.3, -wide * 1.1, long * 0.72, -wide * 0.62);
        ctx.quadraticCurveTo(long * 1.12, 0, long * 0.72, wide * 0.62);
        ctx.quadraticCurveTo(long * 0.3, wide * 1.1, -long, 0);
        ctx.fill();
      };
      ctx.fillStyle = shade(color);
      streak(1, 0.52);
      ctx.fillStyle = color;
      streak(0.88, 0.38);
      ctx.fillStyle = mix(color, '#ffffff', 0.75);
      streak(0.6, 0.18);
    });
  }

  /** A drop of honey, moving to the right. */
  #dropSprite(color) {
    return this.#sprite(`drop${color}`, 1.4, (ctx) => {
      const drop = (size) => {
        ctx.beginPath();
        ctx.arc(0, 0, size, -2.1, 2.1);
        ctx.quadraticCurveTo(-0.85 * size, 0.5 * size, -1.35 * size, 0);
        ctx.quadraticCurveTo(-0.85 * size, -0.5 * size, 0.505 * -size, -0.863 * size);
        ctx.fill();
      };
      ctx.fillStyle = shade(color);
      drop(1);
      const honey = ctx.createRadialGradient(0.25, 0, 0, 0, 0, 0.95);
      honey.addColorStop(0, mix(color, '#fff6c0', 0.65));
      honey.addColorStop(1, color);
      ctx.fillStyle = honey;
      drop(0.83);
      ctx.fillStyle = 'rgba(255, 255, 255, .9)';
      ctx.beginPath();
      ctx.ellipse(0.24, -0.36, 0.3, 0.15, 0.4, 0, TAU);
      ctx.fill();
    });
  }

  #glowSprite(color) {
    return this.#sprite(`glow${color}`, 1, (ctx) => {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, fade(color, 0.95));
      glow.addColorStop(0.35, fade(color, 0.5));
      glow.addColorStop(0.7, fade(color, 0.13));
      glow.addColorStop(1, fade(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(-1, -1, 2, 2);
    });
  }

  #beamSprite(color) {
    return this.#sprite(`beams${color}`, 1, (ctx) => {
      const beams = 11;
      // Seven passes from wide to narrow make the sides of a beam soft.
      for (let pass = 0; pass < 7; pass++) {
        const wide = lerp(0.4, 0.1, pass / 6);
        const tint = mix(color, '#ffffff', (pass / 6) ** 2 * 0.5);
        const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        light.addColorStop(0.08, fade(tint, 0));
        light.addColorStop(0.26, fade(tint, 0.95));
        light.addColorStop(0.6, fade(tint, 0.45));
        light.addColorStop(1, fade(tint, 0));
        ctx.fillStyle = light;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        for (let i = 0; i < beams; i++) {
          const a = (i / beams) * TAU;
          const half = wide * (i % 2 ? 0.62 : 0.9);
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 1, a - half / 2, a + half / 2);
          ctx.closePath();
        }
        ctx.fill();
      }
    }, 64);
  }
}

const SPRITE = 16; // radius the small sprites are painted at, in CSS pixels
const TWISTS = 8; // stages of a ribbon's turn

/** Gravity and air, in a way that gives the same path at any frame rate. */
function move(b, dt) {
  const slow = Math.exp(-b.drag * dt);
  const fall = b.gravity / b.drag; // the speed it would settle at
  const vx = b.vx * slow;
  const vy = fall + (b.vy - fall) * slow;
  b.x += (b.vx - vx) / b.drag;
  b.y += fall * dt + (b.vy - vy) / b.drag;
  b.vx = vx;
  b.vy = vy;
  b.angle += b.spin * dt;
}

/** A point on a drop's curve. A little before 0 is allowed, for the wind-up. */
function along({ from, mid, to }, t) {
  const u = 1 - t;
  return [
    u * u * from.x + 2 * u * t * mid.x + t * t * to.x,
    u * u * from.y + 2 * u * t * mid.y + t * t * to.y,
  ];
}

/** A tail through these points, from `width` at the first to nothing. */
function tailPath(ctx, points, width) {
  const left = [];
  const right = [];
  const last = points.length - 1;
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(last, i + 1)];
    const far = Math.hypot(bx - ax, by - ay);
    if (far < 0.01) return;
    const wide = (width * (1 - i / last)) / far;
    left.push([x - (by - ay) * wide, y + (bx - ax) * wide]);
    right.push([x + (by - ay) * wide, y - (bx - ax) * wide]);
  });
  ctx.beginPath();
  for (const point of [...left, ...right.reverse()]) ctx.lineTo(...point);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/** Red, green and blue of any opaque CSS colour. */
const known = new Map();
let reader = null;
function rgb(color) {
  if (!known.has(color)) {
    reader ??= document.createElement('canvas').getContext('2d');
    reader.fillStyle = color; // comes back as #rrggbb, or rgba() if see-through
    const hex = reader.fillStyle;
    known.set(color, hex[0] === '#' ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : hex.match(/[\d.]+/g).slice(0, 3).map(Number));
  }
  return known.get(color);
}

function mix(a, b, t) {
  const to = rgb(b);
  return `rgb(${rgb(a).map((v, i) => Math.round(lerp(v, to[i], t))).join()})`;
}

const shade = (color) => SHADES[color] ?? mix(color, '#4a2a0a', 0.42);
const fade = (color, alpha) => `rgba(${rgb(color).join()},${alpha})`;
