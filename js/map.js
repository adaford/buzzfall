// The level map: ten worlds one above the other, joined by a winding trail.
// Lengths are in units of 1/400 of the map's width, and y runs down from the
// top of each world, so the whole map simply scales with the screen.

import { ICONS, hexPath, paintBee, paintWings } from './sprites.js';
import { PROPS, WORLDS, box, fold, line, picture, prop, put, seeded, shape } from './worlds.js';

export const PER_WORLD = 15;
export const worldOf = (level) => Math.floor((level - 1) / PER_WORLD) % WORLDS.length;

const WIDE = 400;
const TALL = 1560;
const FOOT = 190; // room under the first level, where the trail starts at the hive
const FROM = 40; // the trail starts this far under it
const PAST = 14;
const HEAD = 130; // a glimpse beyond the last world
const NODE = 0.164; // a level's width as a part of the map's
const LEAST = 62; // and in pixels at the least

const cqw = (units) => `${Math.round(units * 25) / 100}cqw`;
const at = (list, i) => list[i % list.length];
const number = (n) => Math.round(n * 10) / 10;

// ------------------------------------------------------------------ trail

const trails = new Map();

/** World number w's trail: points every few units, and where its levels sit. */
function trailOf(w) {
  if (trails.has(w)) return trails.get(w);
  const random = seeded(w + 11);
  const bends = 4 + ((w * 2 + 1) % 3);
  const side = w % 2 ? -1 : 1;
  const stops = [[200, TALL]];
  for (let i = 0; i < bends; i++) {
    const reach = 98 + random() * 32;
    stops.push([200 + (i % 2 ? -side : side) * reach, TALL - 175 - ((TALL - 380) * i) / (bends - 1) + (random() - 0.5) * 36]);
  }
  stops.push([200, 0]);

  // It runs on a little past both ends, so that no round end shows where worlds meet.
  const points = [[200, TALL + (w ? PAST : FROM), w ? -PAST : -FROM]];
  let s = 0;
  let last = stops[0];
  for (let i = 1; i < stops.length; i++) {
    const [ax, ay] = stops[i - 1];
    const [bx, by] = stops[i];
    const pull = (ay - by) * 0.56; // straight up at every stop, so the bends join smoothly
    for (let k = i > 1 ? 1 : 0; k <= 40; k++) {
      const t = k / 40;
      const u = 1 - t;
      const x = u * u * u * ax + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * bx;
      const y = u * u * u * ay + 3 * u * u * t * (ay - pull) + 3 * u * t * t * (by + pull) + t * t * t * by;
      s += Math.hypot(x - last[0], y - last[1]);
      last = [x, y];
      points.push([x, y, s]);
    }
  }
  points.push([200, -PAST, s + PAST]);
  const trail = { points, length: s, side, gap: s / PER_WORLD };
  trail.levels = Array.from({ length: PER_WORLD }, (_, i) => spot(trail, (i + 0.5) * trail.gap));
  trails.set(w, trail);
  return trail;
}

/** The point `s` along the trail. */
function spot({ points }, s) {
  const i = Math.min(points.length - 1, Math.max(1, points.findIndex((point) => point[2] >= s)));
  const [ax, ay, as] = points[i - 1];
  const [bx, by, bs] = points[i];
  const t = Math.min(1, Math.max(0, (s - as) / (bs - as || 1)));
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, s };
}

const pathOf = (points) => `M${points.map(([x, y]) => `${number(x)} ${number(y)}`).join('L')}`;

/** The trail from one place to another, as a path. */
function stretch(trail, from, to) {
  const inside = trail.points.filter((point) => point[2] > from && point[2] < to);
  const ends = [spot(trail, from), spot(trail, to)].map(({ x, y }) => [x, y]);
  return [ends[0], ...inside, ends[1]];
}

/** Glossy honey poured along a path. */
const honey = (d) => put(0, 3, line(d, '#a85600', 20)) + line(d, '#ff9d0a', 18) + put(0, -1.5, line(d, '#ffc02e', 12)) + put(-2.5, -4.5, line(d, '#fff0a0', 3.5));

// ---------------------------------------------------------------- scenery

const near = (list, x1, y1, x2, y2, gap) => list.some(([x, y]) => x > x1 - gap && x < x2 + gap && y > y1 - gap && y < y2 + gap);

/** Finds free places beside the trail, the same ones every time. */
class Ground {
  constructor(trail, random) {
    this.road = trail.points.filter((_, i) => i % 3 === 0);
    this.levels = trail.levels.flatMap(({ x, y }, i) => (i < PER_WORLD - 1 ? [[x, y], [x, y + 22]] : [[x, y - 14], [x, y + 10], [x, y + 28]]));
    this.random = random;
    this.taken = [];
  }

  free(x, y, w, h) {
    const [x1, x2, y1, y2] = [x - w / 2, x + w / 2, y - h, y + 5];
    if (near(this.road, x1, y1, x2, y2, 21) || near(this.levels, x1, y1, x2, y2, 38)) return false;
    // Things may stand a little in front of one another.
    return !this.taken.some(([a1, b1, a2, b2]) => x1 + w * 0.12 < a2 && x2 - w * 0.12 > a1 && y1 + h * 0.2 < b2 && y2 > b1 + (b2 - b1) * 0.2);
  }

  take(x, y, w, h) {
    this.taken.push([x - w / 2, y - h, x + w / 2, y + 4]);
    return [x, y];
  }

  /** A free place between two heights; for landmarks the roomiest of many. */
  find(w, h, top, bottom, roomy) {
    let best = null;
    for (let i = 0; i < (roomy ? 260 : 26); i++) {
      const out = roomy ? -w * 0.3 : -w * 0.1; // how far it may hang over the edge of the screen
      const x = w / 2 + out + this.random() * (WIDE - w - out * 2);
      const y = top + this.random() * (bottom - top);
      if (!this.free(x, y, w, h)) continue;
      if (!roomy) return this.take(x, y, w, h);
      const hidden = Math.max(0, w / 2 - x, x + w / 2 - WIDE);
      const score = -hidden - Math.abs(y - (top + bottom) / 2) * 0.1;
      if (!best || score > best.score) best = { x, y, score };
    }
    return best && this.take(best.x, best.y, w, h);
  }
}

/** A prop that moves: a small picture of its own that the browser can slide about cheaply. */
function mover(name, how, x, y, size, random) {
  const [w, h] = PROPS[name];
  const [wide, high] = [w + 8, h + 14];
  const time = { sway: 4, bob: 5, drift: 70, flit: 9, fall: 11, float: 6, twinkle: 3.2, roll: 17, spin: 16 }[how] * (0.8 + random() * 0.5);
  return `<i class="map-m map-${how}" style="left:${cqw(x - (wide * size) / 2)};top:${cqw(y - (h + 6) * size)};width:${cqw(wide * size)};height:${cqw(high * size)};animation-duration:${number(time)}s;animation-delay:-${number(time * random())}s">`
    + `<svg viewBox="${-wide / 2} ${-h - 6} ${wide} ${high}">${prop(name, random)}</svg></i>`;
}

function sign(w, x, y) {
  const { name, map } = WORLDS[w % WORLDS.length];
  const { board, edge, post, text, flat } = map.sign;
  const cut = name.lastIndexOf(' ');
  const words = (dy, color) => `<g fill="${color}" font-size="${cut > 9 ? 22 : 25}"><text y="${-70 + dy}">${name.slice(0, cut)}</text><text y="${-45 + dy}">${name.slice(cut + 1)}</text></g>`;
  return put(x, y, box(-52, -40, 11, 42, 4, post) + box(41, -40, 11, 42, 4, post)
    + box(-84, -101, 168, 72, 17, edge) + box(-84, -106, 168, 71, 17, board) + box(-78, -103, 156, 7, 3.5, '#ffffff59')
    + line('M-70 -86v0M70 -86v0M-70 -52v0M70 -52v0', `${edge}99`, 7)
    + `<g class="map-sign">${flat ? '' : words(2, edge)}${words(0, text)}<g fill="${edge}"><rect x="-37" y="-119" width="74" height="22" rx="11"/><text y="-103" font-size="14" fill="#fffaf0">World ${w + 1}</text></g></g>`);
}

/** Everything in world number w that never changes, and the few things that move. */
function paintWorld(w) {
  const { map } = WORLDS[w % WORLDS.length];
  const before = w ? WORLDS[(w - 1) % WORLDS.length].map : null;
  const random = seeded(w * 31 + 5);
  const trail = trailOf(w);
  const tall = w ? TALL : TALL + FOOT;
  const ground = new Ground(trail, random);
  let movers = '';

  const art = picture(`mapw${w}`, () => {
    let land = '';
    const step = map.tall ?? 215;
    if (map.back) land += box(0, 0, WIDE, tall, 0, `${map.top}>${map.back}`);
    for (const [i, color] of (map.nebula ?? []).entries()) {
      for (const y of [180, 860]) land += `<g transform="translate(${number(random() * WIDE)} ${number(y + i * 180)}) rotate(-24) scale(1.7 1)">${shape('M-150 0a150 150 0 1 0 300 0a150 150 0 1 0 -300 0', `${color}@${color.slice(0, 7)}00`)}</g>`;
    }
    for (let i = map.back ? 1 : 0; map.folds.length && i * step < tall; i++) {
      const fill = at(map.folds, i);
      const y = i * step - 20;
      // The highest one starts in exactly the colour the next world goes on from.
      land += i ? fold(map.crest, y, y + step + 90, fill, map.rim, random, map.rows) : box(0, 0, WIDE, step + 60, 0, `${map.top}>${fill.split('>')[1]}`);
    }

    if (map.stars) land += stars(map.stars, random);

    // The top of the world below, with mist behind it.
    const things = [];
    if (before) {
      const base = TALL - 60;
      land += box(0, base - 130, WIDE, 192, 0, '#ffffff00>#ffffff5c');
      if (map.bank) {
        land += box(0, base - 6, WIDE, 70, 0, before.top) + stars(26, random, base, TALL)
          + [[26, 0.55], [10, 1]].map(([down, solid]) => `<g transform="translate(0 ${base + down}) scale(1 -1)" opacity="${solid}">${fold('cloud', 0, 110, map.bank.split('>').reverse().join('>'), '#ffffff', random)}</g>`).join('');
      } else {
        const crest = before.folds[0]?.split('>')[0] ?? before.top;
        land += `<g opacity=".55">${fold(before.crest, base - 34, TALL + 10, `${crest}>${before.top}`, before.rim, random)}</g>`;
        land += fold(before.crest, base, TALL + 2, `${crest}>${before.top}`, before.rim, random);
        for (const x of [14, 62, 108, 292, 340, 388]) {
          const size = 0.62 + random() * 0.24;
          things.push([base + 20 + random() * 22, x + (random() - 0.5) * 16, before.edge, size]);
        }
      }
    }

    const [bed, surface, dots] = map.road;
    const d = pathOf(trail.points);
    // The road takes its colour from the world below at first.
    const start = before && pathOf(stretch(trail, -PAST, 90));
    const blend = (i, width) => (before ? line(start, `${before.road[i].slice(0, 7)}00>${before.road[i]}>${before.road[i]}`, width) : '');
    const beat = trail.gap / 7; // so that the dots of two worlds meet evenly
    const road = put(0, 5, line(d, bed, 37) + blend(0, 37)) + line(d, surface, 31) + blend(1, 31) + put(0, -2, line(d, '#ffffff40', 23))
      + `<path d="${d}" fill="none" stroke="${dots}" stroke-width="10" stroke-linecap="round" stroke-dasharray=".1 ${beat - 0.1}" stroke-dashoffset="${-beat / 2 + trail.points[0][2]}"/>`;

    // The name where the world begins, then landmarks, then whatever fits between.
    const board = [200 - trail.side * 108, TALL - 128];
    ground.take(...board, 172, 122);
    if (!w) {
      ground.take(200, TALL + 100, 76, 76);
      things.push([TALL + 100, 200, 'skep', 1.12]);
    }
    const marks = map.big.length;
    map.big.forEach((name, i) => {
      const [wide, high] = PROPS[name];
      const size = (wide > 140 ? 0.92 : 1.12) + random() * 0.12;
      const slot = (TALL - 190) / marks;
      const bottom = TALL - 210 - i * slot;
      const place = ground.find(wide * size, high * size, Math.max(high * size + 8, bottom - slot), bottom + 40, true);
      if (!place) return;
      things.push([place[1], place[0], name, size]);
      if (name === 'windmill') movers += mover('blades', 'spin', place[0], place[1] - 30 * size, size, random);
    });
    const loose = Object.entries(map.some).flatMap(([name, count]) => Array.from({ length: count + (w ? 0 : Math.ceil(count / 9)) }, (_, i) => [name, i]));
    loose.sort((a, b) => PROPS[b[0]][0] * PROPS[b[0]][1] - PROPS[a[0]][0] * PROPS[a[0]][1]);
    for (const [name, i] of loose) {
      const [wide, high] = PROPS[name];
      const size = 0.72 + random() * 0.5;
      const place = ground.find(wide * size, high * size, high * size, before ? TALL - 116 : tall - 6);
      if (!place) continue;
      if (i < (map.sway[name] ?? 0)) movers += mover(name, map.crest === 'cloud' ? 'bob' : 'sway', ...place, size, random);
      else things.push([place[1], place[0], name, size, random() < 0.5]);
    }
    for (const [name, how, count, size] of map.air) {
      for (let i = 0; i < count; i++) {
        const y = 60 + ((i + random()) / count) * (TALL - 220);
        movers += mover(name, how, how === 'drift' || how === 'roll' ? 0 : 24 + random() * 352, y, size * (0.75 + random() * 0.5), random);
      }
    }
    things.sort((a, b) => a[0] - b[0]);
    return land + road + things.map(([y, x, name, size, flip]) => put(x, y, prop(name, random), size, 0, flip)).join('') + sign(w, ...board);
  });
  return `<svg class="map-art" viewBox="0 0 ${WIDE} ${tall}">${art}</svg>${movers}`;
}

function stars(count, random, top = 0, bottom = TALL) {
  const dots = (n) => Array.from({ length: n }, () => `M${number(random() * WIDE)} ${number(top + random() * (bottom - top))}h0`).join('');
  return line(dots(count * 0.7), '#ffffff8c', 1.8) + line(dots(count * 0.25), '#ffffffd9', 2.8) + line(dots(count * 0.05), '#fff3c4', 4.4);
}

/** What shows above the last world: its far edge, and haze. */
function paintHead(w) {
  const { map } = WORLDS[w % WORLDS.length];
  const next = WORLDS[(w + 1) % WORLDS.length].map;
  const random = seeded(w + 3);
  return `<svg class="map-art" viewBox="0 0 ${WIDE} ${HEAD}">${picture('maphead', () => box(0, 0, WIDE, HEAD, 0, `${next.top}>#ffffff`)
    + fold(map.crest, HEAD - 50, HEAD + 2, `${(map.folds[0] ?? map.top).split('>')[0]}>${map.top}`, map.rim, random)
    + put(0, 5, line(`M200 ${HEAD + 20}V72`, map.road[0], 37)) + line(`M200 ${HEAD + 20}V72`, map.road[1], 31)
    + [[60, 88, 1.2], [338, 92, 1.3], [200, 96, 1.7]].map(([x, y, size]) => put(x, y, prop('cloud'), size)).join(''))}</svg>`;
}

// ----------------------------------------------------------- painted once

const FACES = {
  done: { rim: ['#fff6c4', '#ffc93a'], edge: '#a85600', top: '#ffe677', bottom: '#ff9606', glow: '#ffd84a' },
  now: { rim: ['#ffffff', '#d8f0ff'], edge: '#0a3a94', top: '#6fc4ff', bottom: '#1459cc', glow: '#5ac8ff' },
  hard: { rim: ['#fff0ff', '#e9b8ff'], edge: '#4a1184', top: '#d98aff', bottom: '#7a28c4', glow: '#d07aff' },
  harddone: { rim: ['#fff6c4', '#ffc93a'], edge: '#4a1184', top: '#d07af8', bottom: '#7a28c4', glow: '#d07aff' },
  lock: { rim: ['#fffdf6', '#e9ddc6'], edge: '#a8957a', top: '#f4ebd8', bottom: '#d3c3a6', glow: '#ffffff', quiet: true },
  hardlock: { rim: ['#fdf6ff', '#e0cdf0'], edge: '#8c74ac', top: '#ecdcf8', bottom: '#c0a4dc', glow: '#ffffff', quiet: true },
};

function canvasOf(width, height, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  return { canvas, ctx };
}

/** A short address for a picture: a long data: one would slow down every style that holds it. */
function addressOf(canvas) {
  const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (letter) => letter.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
}

const down = (ctx, y1, y2, ...colors) => {
  const paint = ctx.createLinearGradient(0, y1, 0, y2);
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
  return paint;
};

/** A level's button, on a square 1.6 times its width. `top` is 'horns', 'crown' or ''. */
function paintFace(look, top, size) {
  const { canvas, ctx } = canvasOf(1.6, 1.6, size);
  const hex = (y, r, fill) => { hexPath(ctx, 0, y, r, 0.26); ctx.fillStyle = fill; ctx.fill(); };
  ctx.translate(0.8, 0.8);

  const dark = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 0.62);
  dark.addColorStop(0.6, 'rgba(40, 18, 30, .3)');
  dark.addColorStop(1, 'rgba(30, 15, 40, 0)');
  ctx.save();
  ctx.translate(0.02, 0.17);
  ctx.scale(1, 0.84);
  ctx.fillStyle = dark;
  ctx.fillRect(-0.7, -0.7, 1.4, 1.4);
  ctx.restore();

  if (top === 'horns') {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(0.14, -0.36);
      ctx.bezierCurveTo(0.2, -0.5, 0.36, -0.5, 0.36, -0.7);
      ctx.bezierCurveTo(0.54, -0.54, 0.5, -0.32, 0.36, -0.24);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = look.edge;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      ctx.fillStyle = down(ctx, -0.7, -0.3, '#fffaf0', '#ffd9a0', look.bottom);
      ctx.fill();
      ctx.restore();
    }
  }
  hex(0.075, 0.5, look.edge);
  hex(-0.012, 0.5, down(ctx, -0.45, 0.45, ...look.rim));
  hex(0, 0.415, look.edge);
  hex(0.018, 0.4, down(ctx, -0.36, 0.38, look.top, look.bottom));

  // A bright band across the top and light coming up from below, as in a boiled sweet.
  ctx.save();
  hexPath(ctx, 0, 0.018, 0.4, 0.26);
  ctx.clip();
  const lit = ctx.createRadialGradient(0, 0.42, 0, 0, 0.42, 0.42);
  lit.addColorStop(0, look.glow);
  lit.addColorStop(1, `${look.glow}00`);
  ctx.fillStyle = lit;
  ctx.fillRect(-0.5, 0, 1, 0.5);
  ctx.fillStyle = down(ctx, -0.36, -0.02, `rgba(255,255,255,${look.quiet ? 0.6 : 0.75})`, 'rgba(255,255,255,.12)');
  ctx.beginPath();
  ctx.ellipse(0, -0.24, 0.36, 0.2, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  if (!look.quiet) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-0.235, -0.235, 0.055, 0.03, -0.9, 0, 7);
    ctx.fill();
  }

  if (top === 'crown') {
    ctx.save();
    ctx.translate(0, -0.53);
    ctx.scale(0.235, 0.21);
    ICONS.queen(ctx);
    ctx.restore();
  }
  return addressOf(canvas);
}

/** Three stars in an arc, the earned ones shining and the rest empty sockets. */
function paintStars(earned, size) {
  const { canvas, ctx } = canvasOf(1.1, 0.46, size);
  ctx.lineJoin = 'round';
  for (const [i, x, y, r] of [[0, 0.21, 0.17, 0.125], [2, 0.89, 0.17, 0.125], [1, 0.55, 0.23, 0.155]]) {
    const path = (grow, dy = 0) => {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const reach = r * grow * (k % 2 ? 0.52 : 1);
        ctx.lineTo(x + reach * Math.sin((k * Math.PI) / 5), y + dy - reach * Math.cos((k * Math.PI) / 5));
      }
      ctx.closePath();
    };
    const lit = i < earned;
    path(1, 0.012);
    ctx.lineWidth = r * 0.72;
    ctx.strokeStyle = ctx.fillStyle = lit ? '#7a3c00' : 'rgba(74, 42, 10, .62)';
    ctx.stroke();
    ctx.fill();
    path(0.86);
    ctx.lineWidth = r * 0.3;
    ctx.strokeStyle = ctx.fillStyle = lit ? down(ctx, y - r, y + r, '#fffbd0', '#ffd93a', '#ffab0f') : 'rgba(255, 240, 214, .3)';
    ctx.stroke();
    ctx.fill();
  }
  return addressOf(canvas);
}

function paintHalo(size) {
  const { canvas, ctx } = canvasOf(2, 2, size);
  const light = ctx.createRadialGradient(1, 1, 0.3, 1, 1, 1);
  light.addColorStop(0, 'rgba(255, 252, 214, 1)');
  light.addColorStop(0.5, 'rgba(255, 240, 150, .72)');
  light.addColorStop(1, 'rgba(255, 226, 90, 0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 2, 2);
  return addressOf(canvas);
}

// -------------------------------------------------------------------- map

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hang = (level) => (level % PER_WORLD ? 53 : 60); // how high the bee flies over a level, in pixels
const plural = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;

export class MapView {
  #root;
  #land;
  #over;
  #bee;
  #options;
  #worlds = []; // { el, honey, painted }
  #levels = []; // the buttons, level 1 first
  #stars = [];
  #current = 1;
  #turn = 0; // goes up whenever a running advance must give way
  #width = 0;
  #place = null; // what to bring into view once the map has a size: a level, or how far down it was
  #seen = null; // how far down the map is scrolled, from 0 to 1
  #painted = new Set();
  #timer = 0;

  /** @param {HTMLElement} root an empty element that this scrolls */
  constructor(root, { onPick, isHard = () => false, calm = false, onLocked = () => {} }) {
    this.#root = root;
    this.#options = { onPick, isHard, calm, onLocked };
    root.classList.add('map-root');
    root.classList.toggle('map-calm', calm);
    root.innerHTML = '<div class="map-land"><div class="map-worlds"></div><div class="map-over" aria-hidden="true"><div class="map-bee"><div class="map-hover"></div></div></div></div>';
    this.#land = root.querySelector('.map-worlds');
    this.#over = root.querySelector('.map-over');
    this.#bee = root.querySelector('.map-bee');
    this.#paintBee();

    root.addEventListener('click', (event) => {
      const button = event.target.closest('.map-level');
      if (button) this.#tap(Number(button.dataset.level), button);
    });
    root.addEventListener('scroll', () => {
      if (!this.#width || root.clientWidth !== this.#width) return; // the phone is being turned
      if (this.#place === null) this.#seen = root.scrollTop / this.#tall;
      this.#paintNear();
    }, { passive: true });
    // A hidden map has no size and forgets how far it was scrolled.
    new ResizeObserver(() => this.#resized()).observe(root);
    new IntersectionObserver(([entry]) => root.classList.toggle('map-away', !entry.isIntersecting)).observe(root);
  }

  /** stars[i] is 0 to 3 for level i + 1; `current` is the first level not finished yet. */
  update({ stars, current }) {
    this.#turn++;
    this.#stars = [...stars];
    this.#current = current;
    this.#build(Math.max(WORLDS.length, Math.ceil(current / PER_WORLD) + 1));
    this.#show(current);
  }

  /** Bring a level to a little below the middle. */
  goTo(level, smooth = false) {
    const root = this.#root;
    if (!root.clientWidth) {
      this.#place = level;
      requestAnimationFrame(() => this.#resized()); // in case it is shown before anyone could see that it was hidden
      return;
    }
    this.#width = root.clientWidth;
    this.#place = null;
    const top = this.#tall - (this.#height(level) * this.#width) / WIDE - root.clientHeight * 0.57;
    this.#paintNear(top);
    root.scrollTo({ top, behavior: smooth && !this.#options.calm ? 'smooth' : 'instant' });
    this.#seen = Math.max(0, top) / this.#tall;
    this.#paintRest();
  }

  /** Paint the bee again, in case Safari has lost its picture. */
  repaint() {
    this.#bee.firstElementChild.replaceChildren();
    this.#paintBee();
  }

  /** Stop everything that moves while something covers the map, or let it go on. */
  rest(on) {
    this.#root.classList.toggle('map-rest', on);
  }

  /** That level has just been won for the first time: honey, bee and all go on to the next one. */
  async advance(level) {
    const next = level + 1;
    if (this.#current < next) this.#current = next;
    this.#build(Math.max(WORLDS.length, Math.ceil(this.#current / PER_WORLD) + 1));
    const turn = ++this.#turn;
    const { calm } = this.#options;
    if (calm || !this.#root.clientWidth) {
      this.#show(this.#current);
      this.goTo(next);
      if (calm) await wait(300);
      return;
    }

    // Back to how it was before the win, whatever update() has said since.
    this.#show(level);
    this.#dress(level, level + 1);
    this.goTo(level);
    const from = this.#levels[level - 1];
    const to = this.#levels[next - 1];
    this.#animate(from, [{ transform: 'scale(1)' }, { transform: 'scale(1.32, 1.2)' }, { transform: 'scale(.94)' }, { transform: 'scale(1)' }], 420);
    this.#burst(level, 8);
    await wait(260);
    if (turn !== this.#turn) return;

    this.goTo(next, true);
    const pour = this.#pour(level);
    this.#fly(level, 1050);
    await wait(900);
    pour.remove(); // the trail itself has it from here
    if (turn === this.#turn) {
      this.#show(this.#current);
      this.#animate(to, [{ transform: 'scale(.75)' }, { transform: 'scale(1.38)', offset: 0.4 }, { transform: 'scale(.92)', offset: 0.7 }, { transform: 'scale(1)' }], 480);
      this.#burst(next, 12);
      await wait(440);
    }
  }

  // ------------------------------------------------------------- building

  #build(count) {
    const root = this.#root;
    const have = this.#worlds.length;
    if (count <= have) return;
    const below = root.scrollHeight - root.scrollTop; // the map grows at the top, so hold on to the bottom
    for (let w = have; w < count; w++) {
      const tall = w ? TALL : TALL + FOOT;
      const el = document.createElement('section');
      el.className = 'map-world';
      el.setAttribute('aria-label', WORLDS[w % WORLDS.length].name);
      el.style.setProperty('--tall', cqw(tall));
      const { map } = WORLDS[w % WORLDS.length];
      el.style.background = map.folds[0]?.split('>')[1] ?? map.top;
      el.innerHTML = `<div class="map-scenery" aria-hidden="true"></div><svg class="map-honey" viewBox="0 0 ${WIDE} ${tall}" aria-hidden="true"></svg>${this.#buttons(w)}`;
      this.#land.append(el);
      this.#worlds.push({ el, scenery: el.children[0], honey: el.children[1], poured: null });
      this.#levels.push(...el.querySelectorAll('.map-level'));
    }
    this.#land.querySelector('.map-head')?.remove();
    const head = document.createElement('div');
    head.className = 'map-head';
    head.innerHTML = paintHead(count - 1);
    this.#land.append(head);
    if (have && root.clientWidth) root.scrollTop = root.scrollHeight - below;
    if (have) this.#paintRest();
  }

  #buttons(w) {
    const tall = w ? TALL : TALL + FOOT;
    return trailOf(w).levels.map(({ x, y }, i) => {
      const level = w * PER_WORLD + i + 1;
      const size = i === PER_WORLD - 1 ? ' map-last' : '';
      return `<button type="button" class="map-level${size}" data-level="${level}" style="left:${number(x / 4)}%;top:${Math.round((y / tall) * 1e5) / 1e3}%"><b${level > 99 ? ' class="map-long"' : ''}>${level}</b><i></i></button>`;
    }).join('');
  }

  #paint(w) {
    if (this.#painted.has(w)) return;
    this.#painted.add(w);
    this.#worlds[w].scenery.innerHTML = paintWorld(w);
  }

  /** The height of the whole map in pixels. */
  get #tall() {
    return ((this.#worlds.length * TALL + FOOT + HEAD) * this.#width) / WIDE;
  }

  /** Paint the worlds on screen, or that would be if scrolled to `top`. */
  #paintNear(top = this.#root.scrollTop) {
    if (this.#painted.size === this.#worlds.length) return;
    const root = this.#root;
    const world = (TALL * this.#width) / WIDE;
    const up = this.#tall - top; // how far the top of the screen is above the bottom of the map
    const first = Math.floor((up - root.clientHeight * 1.5) / world);
    const last = Math.floor((up + root.clientHeight * 0.5) / world);
    for (let w = Math.max(0, first); w <= Math.min(last, this.#worlds.length - 1); w++) this.#paint(w);
  }

  /** The other worlds one at a time, so that the map opens at once and scrolls without a hitch. */
  #paintRest() {
    clearTimeout(this.#timer);
    const here = Math.floor((this.#current - 1) / PER_WORLD);
    const left = this.#worlds.map((_, w) => w).filter((w) => !this.#painted.has(w)).sort((a, b) => Math.abs(a - here) - Math.abs(b - here));
    if (!left.length) return;
    this.#timer = setTimeout(() => {
      this.#paint(left[0]);
      this.#paintRest();
    }, 90);
  }

  #resized() {
    const width = this.#root.clientWidth;
    if (!width) {
      this.#width = 0;
      return;
    }
    if (this.#place !== null) {
      this.goTo(this.#place);
      return;
    }
    if (width === this.#width) return;
    this.#width = width;
    if (this.#seen !== null) this.#root.scrollTop = this.#seen * this.#tall;
  }

  // --------------------------------------------------------------- levels

  /** A level's height above the bottom of the map. */
  #height(level) {
    const { w, y } = this.#spot(level);
    return FOOT + w * TALL + TALL - y;
  }

  #spot(level) {
    const w = Math.floor((level - 1) / PER_WORLD);
    return { w, ...trailOf(w).levels[(level - 1) % PER_WORLD] };
  }

  /** Dress every level and the trail as they are while `current` is the next to play. */
  #show(current) {
    for (let level = 1; level <= this.#levels.length; level++) this.#dress(level, current);
    this.#worlds.forEach((world, w) => {
      const trail = trailOf(w);
      const past = current - 1 - w * PER_WORLD;
      const to = past < 0 ? null : past >= PER_WORLD ? trail.length + PAST : trail.levels[past].s;
      if (world.poured === to) return;
      world.poured = to;
      world.honey.innerHTML = to === null ? '' : honey(pathOf(stretch(trail, trail.points[0][2], to)));
    });
    this.#perch(current);
  }

  #dress(level, current) {
    const button = this.#levels[level - 1];
    const state = level < current ? 'done' : level === current ? 'now' : 'locked';
    const stars = state === 'done' ? Math.min(3, this.#stars[level - 1] ?? 0) : 0;
    const key = state + stars;
    if (button.dataset.key === key) return;
    button.dataset.key = key;
    const hard = this.#options.isHard(level);
    const face = state === 'locked' ? (hard ? 'hardlock' : 'lock') : hard ? (state === 'done' ? 'harddone' : 'hard') : state;
    const top = level % PER_WORLD === 0 ? 'crown' : hard ? 'horns' : '';
    button.style.setProperty('--face', this.#image(face + top, (size) => paintFace(FACES[face], top, size)));
    button.classList.toggle('map-now', state === 'now');
    button.classList.toggle('map-shut', state === 'locked');
    button.classList.toggle('map-done', state === 'done');
    button.classList.toggle('map-hard', hard);
    button.lastElementChild.style.backgroundImage = state === 'done' ? this.#image(`stars${stars}`, (size) => paintStars(stars, size)) : '';
    button.setAttribute('aria-disabled', state === 'locked');
    button.setAttribute('aria-label', `Level ${level}, ${state === 'done' ? plural(stars) : state === 'now' ? 'next to play' : 'locked'}${hard ? ', hard' : ''}`);
  }

  /** A picture painted the first time it is needed and shared from then on. */
  #image(name, paint) {
    const property = `--map-${name}`;
    const { style } = this.#root;
    if (!style.getPropertyValue(property)) {
      const width = Math.min(560, this.#root.clientWidth || innerWidth);
      style.setProperty(property, `url(${paint(Math.max(LEAST, width * NODE) * 1.25 * Math.min(3, devicePixelRatio))})`);
    }
    return `var(${property})`;
  }

  #tap(level, button) {
    if (level <= this.#current) {
      this.#options.onPick(level);
      return;
    }
    const frames = this.#options.calm
      ? [{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }]
      : [0, -11, 9, -6, 4, 0].map((turn) => ({ transform: `rotate(${turn}deg)` }));
    this.#animate(button, frames, 380);
    this.#options.onLocked(level);
  }

  // ------------------------------------------------------ bee and honey

  #paintBee() {
    this.#over.style.setProperty('--map-halo', this.#image('halo', (size) => paintHalo(size)));
    const hover = this.#bee.firstElementChild;
    for (const [name, paint] of [['map-wings', (ctx) => paintWings(ctx, 34, 40, 31, 0)], ['map-body', (ctx) => paintBee(ctx, 34, 40, 31)]]) {
      const { canvas, ctx } = canvasOf(68, 68, Math.min(3, devicePixelRatio) * 1.2);
      paint(ctx);
      canvas.className = name;
      hover.append(canvas);
    }
  }

  /** The bee rests in the air above a level, looking the way the trail goes. */
  #perch(level) {
    const { x } = this.#spot(level);
    this.#bee.style.transform = `translate(${cqw(x)}, calc(-1 * ${cqw(this.#height(level))} - ${hang(level)}px))`;
    this.#face(level < this.#levels.length ? this.#spot(level + 1).x - x : 1);
  }

  #face(dx) {
    this.#bee.classList.toggle('map-left', dx < 0);
  }

  /** The trail between two levels, as [x, height above the bottom]. */
  #between(level) {
    const from = this.#spot(level);
    const to = this.#spot(level + 1);
    const lift = (w) => ([x, y]) => [x, FOOT + w * TALL + TALL - y];
    const trail = trailOf(from.w);
    if (from.w === to.w) return stretch(trail, from.s, to.s).map(lift(from.w));
    return [...stretch(trail, from.s, trail.length).map(lift(from.w)), ...stretch(trailOf(to.w), 0, to.s).map(lift(to.w))];
  }

  #fly(level, ms) {
    const points = this.#between(level);
    const unit = this.#width / WIDE;
    const steps = 24;
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const place = (1 - Math.cos(t * Math.PI)) / 2 * (points.length - 1);
      const k = Math.min(points.length - 2, Math.floor(place));
      const [ax, ay] = points[k];
      const [bx, by] = points[k + 1];
      const above = hang(level) * (1 - t) + hang(level + 1) * t;
      const hop = Math.sin(t * Math.PI) * 26 + Math.sin(t * Math.PI * 4) * 4;
      return { transform: `translate(${(ax + (bx - ax) * (place - k)) * unit}px, ${-(ay + (by - ay) * (place - k)) * unit - above - hop}px)` };
    });
    this.#face(points.at(-1)[0] - points[0][0]);
    this.#animate(this.#bee, frames, ms, 'linear');
  }

  /** Honey runs from one level to the next, over the trail, on a small picture of its own. */
  #pour(level) {
    const points = this.#between(level).map(([x, h]) => [x, -h]);
    // Start and stop at the edges of the two levels, as this lies above them.
    const far = ([x, y], [a, b], clear) => Math.hypot(x - a, y - b) > clear;
    const open = points.filter((point) => far(point, points[0], level % PER_WORLD ? 31 : 56) && far(point, points.at(-1), 31));
    const xs = open.map((point) => point[0]);
    const ys = open.map((point) => point[1]);
    const [left, top] = [Math.min(...xs) - 16, Math.min(...ys) - 16];
    const [wide, high] = [Math.max(...xs) + 16 - left, Math.max(...ys) + 16 - top];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'map-pour');
    svg.setAttribute('viewBox', `${left} ${top} ${wide} ${high}`);
    svg.style.cssText = `left:${cqw(left)};bottom:${cqw(-top - high)};width:${cqw(wide)};height:${cqw(high)}`;
    svg.innerHTML = honey(pathOf(open));
    this.#over.prepend(svg);
    for (const path of svg.querySelectorAll('path')) {
      const length = path.getTotalLength();
      path.setAttribute('stroke-dasharray', `${length} ${length + 60}`);
      this.#animate(path, [{ strokeDashoffset: length + 24 }, { strokeDashoffset: 0 }], 860, 'cubic-bezier(.45, .05, .5, 1)');
    }
    return svg;
  }

  /** Drops of honey and light flying out of a level. */
  #burst(level, count) {
    const { x } = this.#spot(level);
    const reach = 48 + count * 2.5;
    for (let i = 0; i < count; i++) {
      const drop = document.createElement('i');
      drop.className = `map-drop map-drop${i % 3}`;
      drop.style.left = cqw(x);
      drop.style.bottom = cqw(this.#height(level));
      this.#over.append(drop);
      const angle = ((i + (i % 2) * 0.3) * 2 * Math.PI) / count;
      const [dx, dy] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
      this.#animate(drop, [
        { transform: 'scale(.4)', opacity: 1 },
        { transform: `translate(${dx * 0.8}px, ${dy * 0.8 - 8}px) scale(1.1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy + 16}px) scale(.2)`, opacity: 0 },
      ], 560 + (i % 3) * 70, 'ease-out').onfinish = () => drop.remove();
    }
  }

  #animate(el, frames, duration, easing = 'ease-out') {
    return el.animate(frames, { duration, easing });
  }
}
