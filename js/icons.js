// Every small picture in the menus, as SVG strings in currentColor. There are no
// ids in here (no gradients, clips or masks): Safari loses those when the first
// copy on the page is hidden. Depth comes from a second, softer tone instead.

import { PERKS } from './perks.js';

// ------------------------------------------------------------------ pieces
// Shapes are filled and also get a thin outline, which rounds their corners.

const n = (value) => +value.toFixed(2);
const shape = (d) => `<path fill-rule="evenodd" d="${d}"/>`;
const line = (d, width = 2.8) => `<path fill="none" stroke-width="${width}" d="${d}"/>`;
const disc = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" stroke="none"/>`;
const ring = (x, y, r, width = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke-width="${width}"/>`;
const soft = (art, opacity = 0.5) => `<g opacity="${opacity}">${art}</g>`;
const move = (how, art) => `<g transform="${how}">${art}</g>`;
/** Capital letters, centred on (x, y). */
const text = (letters, x, y, size, turn = 0) => `<text x="${x}" y="${n(y + size * 0.35)}" font-size="${size}" stroke="none" text-anchor="middle" font-family="Fredoka, ui-rounded, sans-serif" font-weight="700"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}>${letters}</text>`;

/** The outline of a star with so many points, or of a hexagon like the tiles. */
const starPath = (x, y, outer, inner, points = 5) => `M${Array.from({ length: points * 2 }, (_, i) => {
  const [r, a] = [i % 2 ? inner : outer, (i * Math.PI) / points - Math.PI / 2];
  return `${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`;
}).join(' ')}z`;
const hexPath = (x, y, r) => `M${[0, 1, 2, 3, 4, 5].map((i) => `${n(x + r * Math.cos((i * Math.PI) / 3))} ${n(y + r * Math.sin((i * Math.PI) / 3))}`).join(' ')}z`;
const dropPath = (x, y, r) => `M${x} ${n(y - 1.8 * r)}q${r} ${n(1.1 * r)} ${r} ${n(1.8 * r)}a${r} ${r} 0 0 1 ${-2 * r} 0q0 ${n(-0.7 * r)} ${r} ${n(-1.8 * r)}z`;

const star = (...at) => shape(starPath(...at));
const hex = (...at) => shape(hexPath(...at));
const drop = (...at) => shape(dropPath(...at));
/** Details on top of a solid shape. A badge sets --cut to its darkest colour. */
const cut = (art) => `<g style="color:var(--cut,#4a2a0a)">${art}</g>`;
const tile = (x, y, r, inside) => hex(x, y, r) + cut(inside);
/** Something crossed out. */
const no = (art, d = 'M3.4 20.6 20.6 3.4') => art + cut(line(d, 3.2));

const BOLT = 'M13.8 2 5.5 13.6h5L9 22 18.5 9.8h-5.4z';
const BURST = starPath(12, 12, 11.2, 7.8, 10);
/** A ragged explosion: big spikes with smaller ones between. */
const burst = (size) => star(12, 12, 11.2 * size, 5.4 * size) + move('rotate(36 12 12)', star(12, 12, 9.6 * size, 5.4 * size));
const bulb = disc(12, 9.3, 6.6) + shape('M9.2 14h5.6v3H9.2z');
const speaker = shape('M3 9.5h3.2L11.5 5v14l-5.3-4.5H3z');

// ------------------------------------------------------------------ icons

const ICONS = {
  // Good perks.
  slow: line('M21 19.8H7.6C4.8 19.8 4 18 4 15V9.5', 3.6) + line('M4 9 2.4 5.4M4.4 9l2.4-3', 1.7) + disc(14.4, 10.2, 7.2) + cut(line('M14.6 10.6a1.5 1.5 0 1 0-1.6-1.8c0 3.6 5.4 3.4 5.4-.6a5 5 0 0 0-9-1.2', 1.7)),
  duos: tile(12, 12, 11, text('TH', 12, 12, 12.5)),
  ings: text('ING', 12, 12, 14),
  jokers: soft(move('rotate(-16 9 13)', shape('M4 5h10v15H4z')), 0.6) + move('rotate(9 14 12)', shape('M8.5 3.5H20v17H8.5z') + cut(star(14.2, 12.2, 4.4, 2))),
  friendly: text('ABC', 12, 7.4, 11) + line('M4.8 14.6c2.4 6 12 6 14.4 0', 3),
  plural: text('S', 12, 12, 20) + soft(text('S', 3.6, 14.5, 12) + text('S', 20.4, 14.5, 12), 0.6),
  surge: move('translate(-4.6 1.2) scale(.9)', shape(BOLT)) + line('M14.4 12h2.4', 2.8) + text('1', 21, 12, 15),
  bigbombs: soft(shape(BURST), 0.5) + disc(11.2, 13.6, 6.6) + line('M15 9q1.2-3.4 4.2-2.8', 2.4) + cut(line('M7.4 13.2q.4-2.6 2.6-3.2', 1.6)),
  delivery: shape('M2.8 10.4a9.2 8 0 0 1 18.4 0q-2.3-2-4.6 0-2.3-2-4.6 0-2.3-2-4.6 0-2.3-2-4.6 0z') + line('M3.4 11 12 18l8.6-7M12 11v7', 1.4) + hex(12, 19, 3.6),
  queen: shape('M6 6.8 4.8 1l4 2.6L12 .2l3.2 3.4 4-2.6L18 6.8z') + shape('M3.8 15.6a8.2 6.6 0 1 1 16.4 0 8.2 6.6 0 1 1-16.4 0z') + cut(disc(8.6, 14.4, 1.7) + disc(15.4, 14.4, 1.7) + line('M10 18.4q2 1.6 4 0', 1.6)),
  storm: soft(shape('M6.6 13.6a4.6 4.6 0 0 1-.2-9.2 6.2 6.2 0 0 1 11.4.6 4.4 4.4 0 0 1-.2 8.6z'), 0.6) + shape('M13.8 8.5 8 16h3.8l-1.6 6.5 6.6-8.6h-4z'),
  tidy: move('rotate(40 12 12)', line('M12-1v11', 2.8) + shape('M8.6 11h6.8v1.6H8.6z') + soft(shape('M8.2 14h7.6l2 8.4H6.2z'), 0.65)) + star(5.6, 6, 4, 1.4, 4),
  leak: line('M9.4 2.8h5.2M6.4 7h11.2M4.4 11.2h15.2', 3.4) + drop(7, 18.4, 1.7) + drop(12.4, 20.6, 1.7) + drop(17.4, 17.8, 1.7),
  freeze: [0, 60, 120].map((a) => move(`rotate(${a} 12 12)`, line('M12 1v22M9 2.6 12 5.4l3-2.8M9 21.4l3-2.8 3 2.8', 2.4))).join('') + disc(12, 12, 6.2) + cut(text('5+', 12, 12, 9)),
  vowelblast: shape(BURST) + cut(text('A', 12, 12, 14)),
  doubleblast: shape(BURST) + cut(text('TT', 12, 12, 12)),
  streak: shape('M12.4 1c.8 5 7.4 6.6 7.4 13.6a7.8 7.8 0 0 1-15.6 0c0-3.4 1.6-5.6 3.4-7.4.2 1.8.9 2.8 2 3.2C9.4 7 10 3.4 12.4 1z') + cut(text('3', 12, 15.4, 12)),
  patient: ring(12, 13, 9.4) + line('M12 1.6v2', 3.4) + text('20', 12, 13, 10.5),
  second: shape('M12 21C5 16 2.4 12.6 2.4 8.6A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 9.6 2.6C21.6 12.6 19 16 12 21zM10.3 7.6v3H7.3v3.4h3v3h3.4v-3h3v-3.4h-3v-3z'),
  hints: shape('M9 12V4.4a1.7 1.7 0 0 1 3.4 0v5.2l5.8 1.2a2.4 2.4 0 0 1 1.9 2.8l-.9 5a3.2 3.2 0 0 1-3.2 2.7h-4.4a3.8 3.8 0 0 1-3-1.5l-4-5.2a1.5 1.5 0 0 1 2.3-1.9z') + line('M5.6 6.6 3.4 5.8M6.2 2.2 5 .9M15.6 5.8l2.2-1', 1.9),

  // Bad perks.
  fast: move('rotate(28 12 12)', tile(12, 16.4, 6.6, text('A', 12, 16.4, 8, -28)) + line('M12 0v6M6.6 3.5v4.5M17.4 3.5v4.5', 2.6)),
  snowball: soft(line('M9.6 2.6 12 4.4l2.4-1.8', 2.4), 0.6) + line('M7.6 8 12 11.4 16.4 8', 3) + line('M4.6 14.6 12 20.4l7.4-5.8', 4),
  short: soft(ring(12, 13, 9.4), 0.45) + line('M12 1.6v2M12 3.6a9.4 9.4 0 0 1 8.1 4.7', 3.4) + text('5', 12, 13, 14),
  vowels: text('AEI', 12, 6.4, 12.5) + text('OU', 12, 17.6, 12.5),
  dry: soft(text('AEI', 12, 5.6, 12), 0.7) + line('M12 12.6v7.6M7.4 16.6l4.6 4.4 4.6-4.4', 3.4),
  tricky: text('J', 6.5, 6.2, 13.5, -10) + text('K', 17.2, 6.4, 13.5, 10) + text('X', 6.8, 17.8, 13.5, 12) + text('Z', 17.6, 17.8, 13.5, -10),
  missing: (letter) => no(text(letter, 12, 12, 22)),
  four: text('4+', 12, 12, 18),
  five: text('5+', 12, 12, 18),
  single: move('rotate(-40 12 12) translate(-2.4 -2.4) scale(1.2)', line('M9.4 8H6.2a4 4 0 0 0 0 8h3.2M14.6 8h3.2a4 4 0 0 1 0 8h-3.2M8.6 12h6.8', 2.7)),
  noends: soft(line('M1.6 18.4h1.6M7 18.4h1.6', 3.2), 0.7) + no(text('S', 17, 11.6, 19), 'M11.4 20 22.6 3.6'),
  nopower: no(shape(BOLT)),
  low: line('M12 .8v4M8.4 2.6 12 6l3.6-3.4', 2.6) + line('M2.8 10.8h18.4', 3.6) + soft([4.2, 12, 19.8].map((x) => hex(x, 18, 3.2)).join(''), 0.7),
  narrow: line('M7.6 3v18M16.4 3v18', 2.8) + shape('M1.2 8.4v7.2L4.6 12zM22.8 8.4v7.2L19.4 12z') + soft([5.4, 12, 18.6].map((y) => hex(12, y, 1.9)).join(''), 0.7),
  crowded: soft(hex(12, 4.8, 3.2)) + [[18.2, 8.4], [18.2, 15.6], [12, 19.2], [5.8, 15.6], [5.8, 8.4], [12, 12]].map(([x, y]) => hex(x, y, 3.2)).join(''),
  rocks: shape('M7 20 5.6 14.5 8.2 7.5l6.3-4.2L20.8 7.5l2 7.5-2.3 5z') + shape('M1.8 20 1.4 16.8l2-1.6 1.8 1.8.4 3z') + cut(line('M14.4 3.5l-1.8 4.7 3.6 2.6-2.2 4.4M22 13.5l-2.6 1.4', 1.8)),
  ice: shape('M3 2h18v14.5l-1.7 4-2-5-1.8 2.5-1.5-2.5-2.5 7-2.5-7L7.5 18.5 6 15.5l-1.7 3L3 14z') + cut(text('A', 12, 8.4, 13)),
  goo: disc(11.5, 12, 6.8) + line('M11.5 12 5 7M12 12l7-4.5M12 12l5.5 6M11 12 6.5 18.5', 5.4) + disc(4.6, 6.6, 3.2) + disc(19.6, 7, 2.9) + disc(17.8, 18.4, 3.4) + disc(6, 19, 2.9) + disc(12.5, 2.6, 1.8) + disc(22, 13, 1.5),
  ticking: tile(12, 13.6, 9.8, line('M12 8.6v5.2l3.6 2.2', 2.6)) + line('M2.4 6.4 6 2.8M21.6 6.4 18 2.8', 3.4),
  rising: line('M12 13V4M6.6 8.6 12 3l5.4 5.6', 3.4) + soft([4.2, 12, 19.8].map((x) => hex(x, 19.6, 3)).join(''), 0.65),
  strict: line('M2.6 3l8 8M10.6 3l-8 8', 3.6) + text('+2', 14, 17, 14.5),
  sunset: shape('M5.6 11.6a6.4 6.4 0 0 1 12.8 0z') + line('M12 .8v1.4M3.4 4.4l1.2 1.2M20.6 4.4l-1.2 1.2', 2.6) + line('M1.8 14.8h4.8M17.4 14.8h4.8M12 14.6v6M8.2 17.8l3.8 3.6 3.8-3.6', 2.8),

  // Odd perks.
  turns: disc(12, 6.2, 4.6) + shape('M9.4 11.4h5.2l2 7H7.4z') + line('M5.6 20.6h12.8', 3.2),
  waves: line('M.8 13.5h7L10 5.5l3.6 13.5 3-15.5 2 10h4.6', 3),
  rows: [4.2, 12, 19.8].map((x) => hex(x, 6.6, 3.2)).join('') + line('M4.4 14.6 12 20.4l7.6-5.8', 3.6),
  windy: (side) => move(side === 'L' ? 'matrix(-1 0 0 1 24 0)' : 'translate(0 0)', line('M2 8.5h10.5a3.3 3.3 0 1 0-3.2-4M2 13.5h9', 2.6) + soft(line('M2 18.5h6', 2.6)) + hex(20, 20, 2.5) + hex(20, 13.5, 2.5) + hex(14.2, 19.8, 2.5)),
  messy: [[5, 6, 10], [14.5, 4.5, 40], [19.5, 12.5, 20], [10, 13.5, 50], [4.5, 20, 30], [16, 20.5, 5]].map(([x, y, a]) => move(`rotate(${a} ${x} ${y})`, hex(x, y, 2.8))).join(''),
  twins: tile(6.8, 7.6, 6.6, text('A', 6.8, 7.6, 9.5)) + tile(17.2, 16.4, 6.6, text('A', 17.2, 16.4, 9.5)),
  flood: (letter) => text(letter, 12, 7.6, 16) + line('M1.6 17.4q2.6-3.6 5.2 0t5.2 0 5.2 0 5.2 0', 2.8) + soft(line('M1.6 22q2.6-3.6 5.2 0t5.2 0 5.2 0 5.2 0', 2.6)),
  must: (letter) => text(letter, 12, 9, 18) + line('M9 20h6', 3) + soft(line('M2.4 20h3M18.6 20h3', 3)),
  odd: text('3', 12, 6, 12) + text('5', 6, 17.4, 12) + text('7', 18, 17.4, 12),
  even: text('4', 6.6, 6.4, 12) + text('6', 17.4, 6.4, 12) + text('8', 6.6, 17.8, 12) + text('10', 17.4, 17.8, 12),
  norepeat: no(line('M4 13v-2a4.5 4.5 0 0 1 4.5-4.5h10M15.5 2.5l4 4-4 4M20 11v2a4.5 4.5 0 0 1-4.5 4.5h-10M8.5 13.5l-4 4 4 4', 3), 'M5 21.5 19 2.5'),
  different: no(text('EE', 12, 12, 18)),
  fickle: text('A', 12, 12, 11) + line('M3 11a9 9 0 0 1 15.6-5M19.6 1.8v5h-5M21 13a9 9 0 0 1-15.6 5M4.4 22.2v-5h5', 2.5),
  mystery: tile(12, 12, 11, text('?', 12, 12, 17)),
  shuffle: line('M2 6.5h3c5.5 0 7.5 11 13 11h3M2 17.5h3c5.5 0 7.5-11 13-11h3M18.4 3l3.6 3.5-3.6 3.5M18.4 14l3.6 3.5-3.6 3.5', 2.7),
  carousel: move('matrix(-1 0 0 1 24 0)', line('M4.6 3.2v7M12 3.2v7M19.4 3.2v7', 4.8) + line('M19.6 14.6v1.2a3 3 0 0 1-3 3H4.6M8.6 14.8l-4.2 4 4.2 4', 2.9)),
  tumbled: tile(12, 12, 11, text('A', 12, 12, 16, 90)),
  upside: tile(12, 12, 11, text('R', 12, 12, 16, 180)),
  moon: shape('M13 3.2A9 9 0 1 0 20.8 15 8 8 0 0 1 13 3.2z') + hex(18.8, 6.4, 3.4),
  flicker: no(bulb + line('M10 21h4', 2.8), 'M4 18.5 20 2.5'),
  backwards: text('CBA', 12, 7, 12) + line('M20 18H5M9 14l-4.2 4L9 22', 3),
  thief: line('M9 5.5 7.4 1.2M15 5.5l1.6-4.3', 2.2) + shape('M1.8 5.5c3.7-1.2 6.7-.3 10.2.7 3.5-1 6.5-1.9 10.2-.7.5 5.2-1.8 8.5-5.6 8.5-2.6 0-3.1-1.8-4.6-1.8S10 14 7.4 14C3.6 14 1.3 10.7 1.8 5.5z') + cut(shape('M5.5 8.2l4 1.6q-3 1.8-4-1.6zM18.5 8.2l-4 1.6q3 1.8 4-1.6z')) + text('A', 12, 19.4, 10),

  // Goals.
  words: text('ABC', 12, 8.6, 12) + soft(line('M3 19h18', 3.4), 0.6),
  long: [3.4, 9.1, 14.9, 20.6].map((x) => hex(x, 6.4, 2.1)).join('') + line('M3 16h18M6.4 12.2 2.4 16l4 3.8M17.6 12.2l4 3.8-4 3.8', 3),
  score: shape('M7 3h10v6.5a5 5 0 0 1-10 0z') + soft(line('M6 5H3c0 3.8 1.4 6 4.4 6.3M18 5h3c0 3.8-1.4 6-4.4 6.3', 2.2), 0.6) + line('M12 14v5', 2.8) + line('M8 20.8h8', 3),
  spell: (letter) => line(hexPath(12, 12, 10.6), 2.4) + text(letter || 'A', 12, 12, 14.5),
  powers: shape(`${hexPath(12, 12, 10.6)}M13.5 4.5 7 13.2h3.8L9.6 19.5 17 10.6h-4z`),
  wax: line(hexPath(12, 12, 10.6), 2.4) + shape('M6.7 2.9h10.6l4.6 8.2c0 3-3 3-3.2.4-.3-2-2.7-2-2.7 0v4.3c0 2.6-3.6 2.6-3.6 0v-2.6c0-2-2.6-2-2.6 0 0 2.4-3.2 2.4-3.4-.4-.3-2-4-1.8-4.3-1.8z'),
  babies: line('M9.4 6 8 2.8M14.6 6 16 2.8', 2) + disc(7.6, 2.6, 1.8) + disc(16.4, 2.6, 1.8) + shape(`M3.2 14a8.8 8.4 0 1 1 17.6 0 8.8 8.4 0 1 1-17.6 0zM6.6 14.4a2 2.3 0 1 0 4 0 2 2.3 0 1 0-4 0zM13.4 14.4a2 2.3 0 1 0 4 0 2 2.3 0 1 0-4 0zM9.2 18.2h5.6q-.6 2.6-2.8 2.6t-2.8-2.6z`),
  hold: line('M5 2.8h14M5 21.2h14', 3) + soft(shape('M6.8 4h10.4c0 4.5-3.7 5.5-3.7 8s3.7 3.5 3.7 8H6.8c0-4.5 3.7-5.5 3.7-8S6.8 8.5 6.8 4z')) + shape('M9 7.5h6L12 11zM8.5 19.5q.5-3 3.5-4 3 1 3.5 4z'),

  // Buttons and the rest of the menus.
  play: `<path stroke-width="3" d="M7.5 5v14l11.5-7z"/>`,
  pause: line('M8 5.5v13M16 5.5v13', 5),
  sound: speaker + line('M15 9.5a3.6 3.6 0 0 1 0 5M18 6.2a8.2 8.2 0 0 1 0 11.6', 2.4),
  mute: speaker + line('M16 9.5l5 5M21 9.5l-5 5', 2.6),
  help: line('M7.8 8.2A4.3 4.3 0 1 1 14.6 11.5C12.8 12.8 12 13.4 12 15.2', 3.6) + disc(12, 20, 2.2),
  home: shape('M12 3 2.5 11.5H5V20h14v-8.5h2.5zM10 20v-6h4v6z'),
  map: shape('M2.8 5.8 8.2 3.5v14.7l-5.4 2.3zM15.8 5.8l5.4-2.3v14.7l-5.4 2.3z') + soft(shape('M9.7 3.5l4.6 2.3v14.7l-4.6-2.3z')),
  back: line('M20 12H5M11 5l-7 7 7 7', 3.6),
  close: line('M5.5 5.5l13 13M18.5 5.5l-13 13', 4),
  check: line('M4 12.8l5.4 5.4L20 6.5', 4),
  star: `<path stroke-width="2.4" d="${starPath(12, 12.8, 9.8, 5)}"/>`,
  lock: line('M7.5 11V7.8a4.5 4.5 0 0 1 9 0V11', 2.8) + shape('M5 11h14v9.5H5zM9.6 15.7a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 1 0-4.8 0z'),
  book: shape(`M7.5 3H19.5v14H7.5z${hexPath(13.5, 10, 4.6)}`) + soft(shape('M4 5.5Q4 3 5.5 3V17H19.5v4H6.5Q4 21 4 18.5z')),
  share: line('M12 14.5V3.5M7.8 7 12 2.8 16.2 7', 2.8) + line('M7 11H5v9.5h14V11h-2', 2.8),
  again: line('M19.5 13.5a7.7 7.7 0 1 1-2.5-7', 3.2) + shape('M19.8 2.5v6.5h-6.5z'),
  endless: line('M12 12C9.5 8.5 8 7.3 6.3 7.3a4.7 4.7 0 0 0 0 9.4C8 16.7 9.5 15.5 12 12s4-4.7 5.7-4.7a4.7 4.7 0 0 1 0 9.4C16 16.7 14.5 15.5 12 12z', 3.2),
  gift: line('M12 6.5C10 2 5.5 2 6 5c.2 1.5 3 1.7 6 1.5 3 .2 5.8 0 6-1.5.5-3-4-3-6 1.5z', 2.2) + shape('M3 8h7.3v3.5H3zM13.7 8H21v3.5h-7.3z') + soft(shape('M4.3 13.5h6V21h-6zM13.7 13.5h6V21h-6z'), 0.6),
  crown: shape('M4.5 17.5 2.5 7.5l5.5 4 4-7.5 4 7.5 5.5-4-2 10z') + soft(line('M5 21h14', 2.6)),
  clock: shape('M2.3 12a9.7 9.7 0 1 1 19.4 0 9.7 9.7 0 1 1-19.4 0zM10.3 6v7l4.5 3.2 2-2.7-3.1-2.2V6z'),
  boom: soft(burst(1), 0.55) + burst(0.6),
};

const svg = (kind, size, art) => `<svg class="${kind}" viewBox="0 0 ${size} ${size}" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;

function art(name, letter) {
  if (!Object.hasOwn(ICONS, name)) throw new Error(`No icon called ${name}`);
  const drawn = ICONS[name];
  return typeof drawn === 'function' ? drawn(letter.toUpperCase()) : drawn;
}

/** An icon that takes the colour of the text around it. Some show a letter. */
export function icon(name, letter = '') {
  return svg('icon', 24, art(name, letter));
}

// ------------------------------------------------------------------ badges

const COLORS = {
  good: { light: '#7ccb3a', face: '#58ae2a', edge: '#2c7212' },
  bad: { light: '#fb7a5e', face: '#e4553b', edge: '#a32c1a' },
  odd: { light: '#be6cf0', face: '#9c49da', edge: '#5f1c9e' },
};

const layer = (d, color) => `<path d="${d}" fill="${color}" stroke="${color}" stroke-width="5"/>`;

/** The badge of a perk, written as on a level: 'fast' or 'missing:e'. */
export function badge(perk) {
  const [id, letter = ''] = perk.split(':');
  const { kind } = PERKS[id];
  const { light, face, edge } = COLORS[kind];
  const picture = art(id, letter);
  return svg(`badge ${kind}`, 48, layer('M3 22 13.5 3.8h21L45 22v4L34.5 44.2h-21L3 26z', edge)
    + layer(hexPath(24, 22, 21), face)
    + layer('M3 22 13.5 3.8h21L45 22q-21 7-42 0z', light)
    + '<path d="M4.5 18.5 13.5 3.2h21" fill="none" stroke="#fff" stroke-width="2.2" opacity=".6"/>'
    + `<g color="${edge}" style="--cut:${edge}" opacity=".45" transform="translate(7.4 7.2) scale(1.38)">${picture}</g>`
    + `<g color="#fff" style="--cut:${edge}" transform="translate(7.4 5.6) scale(1.38)">${picture}</g>`);
}
