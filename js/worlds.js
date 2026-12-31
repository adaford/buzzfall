// The ten worlds: their colours, the scenery behind the board, and the props
// that stand on the map. Everything is SVG markup made from a few small shapes.
//
// A fill is a colour, or a gradient written in one string: 'a>b' runs down,
// 'a|b' runs left to right, 'a*b' is a ball lit from the top left, 'a@b' a glow.

let paints = null; // the gradients used by the picture being drawn
let prefix = '';

/** Draw something and put the gradients it used in front of it. `name` keeps the ids apart. */
export function picture(name, draw) {
  paints = new Map();
  prefix = name;
  const body = draw();
  return `<defs>${[...paints.values()].map((paint) => paint.markup).join('')}</defs>${body}`;
}

const round = (n) => Math.round(n * 10) / 10;

function ink(fill) {
  const kind = fill.match(/[>|*@]/)?.[0];
  if (!kind) return fill;
  if (!paints.has(fill)) {
    const id = `${prefix}-${paints.size}`;
    const colors = fill.split(kind);
    const stops = colors.map((color, i) => `<stop offset="${round(i / (colors.length - 1))}" stop-color="${color}"/>`).join('');
    const markup = kind === '*' || kind === '@'
      ? `<radialGradient id="${id}" ${kind === '*' ? 'cx=".34" cy=".26" r=".8"' : ''}>${stops}</radialGradient>`
      : `<linearGradient id="${id}" ${kind === '>' ? 'x2="0" y2="1"' : ''}>${stops}</linearGradient>`;
    paints.set(fill, { id, markup });
  }
  return `url(#${paints.get(fill).id})`;
}

export const disc = (x, y, r, fill) => `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${ink(fill)}"/>`;
export const oval = (x, y, rx, ry, fill, turn = 0) =>
  `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(rx)}" ry="${round(ry)}" fill="${ink(fill)}"${turn ? ` transform="rotate(${round(turn)} ${round(x)} ${round(y)})"` : ''}/>`;
export const shape = (d, fill) => `<path d="${d}" fill="${ink(fill)}"/>`;
export const line = (d, color, width = 3) =>
  `<path d="${d}" fill="none" stroke="${ink(color)}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const box = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${ink(fill)}"/>`;
export const put = (x, y, art, size = 1, turn = 0, flip = false) =>
  `<g transform="translate(${round(x)} ${round(y)})${turn ? ` rotate(${round(turn)})` : ''}${size !== 1 || flip ? ` scale(${flip ? -size : size} ${size})` : ''}">${art}</g>`;

/** Petals all round the middle, as one path. */
function petals(n, from, to, wide, turn = 0) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = ((i * 360) / n + turn) * (Math.PI / 180);
    const spot = (along, aside) => `${round(along * Math.sin(a) + aside * Math.cos(a))} ${round(aside * Math.sin(a) - along * Math.cos(a))}`;
    const middle = (from + to) / 2;
    d += `M${spot(from, 0)}Q${spot(middle, wide)} ${spot(to, 0)}Q${spot(middle, -wide)} ${spot(from, 0)}Z`;
  }
  return d;
}

const ring = (n, draw) => Array.from({ length: n }, (_, i) => draw((i * 360) / n, i)).join('');
const each = (list, draw) => list.map((item, i) => draw(...item, i)).join('');
const shine = (x, y, rx, ry, turn = -30) => oval(x, y, rx, ry, '#ffffff8c', turn);
const shadow = (w, x = 0) => oval(x, 1, w / 2, w / 10 + 1, '#1c1c4026');
const puffs = (fill, ...list) => each(list, (x, y, r) => disc(x, y, r, fill));

/** The same numbers every time, so that the map never changes. */
export function seeded(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------- land

/** A soft curve through the middles of the given points. */
function smooth(points) {
  let d = `M${points[0].map(round).join(' ')}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${round(x)} ${round(y)} ${round((x + nx) / 2)} ${round((y + ny) / 2)}`;
  }
  return d;
}

const CRESTS = {
  hill(y, random) {
    const points = [];
    for (let x = -90, up = random() < 0.5; x <= 640; x += 85 + random() * 30, up = !up) points.push([x, y + (up ? -1 : 1) * (10 + random() * 16)]);
    return smooth(points);
  },
  mesa(y, random) {
    let d = `M-20 ${round(y)}`;
    for (let x = -20, high = false; x < 440; high = !high) {
      const wide = 44 + random() * 60;
      const rise = high ? 24 + random() * 10 : -26 - random() * 8;
      d += `h${round(wide)}q5 0 7 ${round(rise * 0.4)}t8 ${round(rise * 0.6)}`;
      x += wide + 15;
    }
    return d;
  },
  cloud(y, random) {
    let d = `M-20 ${round(y)}`;
    for (let x = -20; x < 440;) {
      const wide = 42 + random() * 52;
      d += `a${round(wide * 0.52)} ${round(wide * (0.42 + random() * 0.12))} 0 0 1 ${round(wide)} 0`;
      x += wide;
    }
    return d;
  },
};

/** One fold of land: filled from its crest down to `foot`, with light along the top. */
export function fold(kind, y, foot, fill, rim, random, rows) {
  const crest = CRESTS[kind](y, random);
  let art = shape(`${crest}V${round(foot)}H-20Z`, fill);
  if (rows) for (let i = 1; i <= (kind === 'mesa' ? 2 : 4); i++) art += put(0, 10 + i * (18 + i * 3), line(crest, rows, 5 + i * 1.5));
  return art + put(0, 2.5, line(crest, rim, 5));
}

// ------------------------------------------------------------------ props
// name: [width, height, art]. Each stands on (0, 0) with its height above it.

const tree = (leaf, bark = '#b27a42|#6e4220') => [74, 88, () => shadow(56)
  + shape('M-7 1C-4 -12 -4 -22 -9 -36H9C4 -22 4 -12 7 1Z', bark)
  + puffs(leaf, [-19, -42, 18], [19, -41, 18], [0, -36, 19], [-10, -61, 19], [11, -62, 18])
  + shine(-16, -69, 7, 4)];
const bush = (leaf, dot) => [58, 34, () => shadow(56) + puffs(leaf, [-16, -11, 13], [16, -11, 13], [0, -17, 17])
  + each([[-15, -14], [-3, -25], [7, -12], [18, -15]], (x, y) => disc(x, y, 3.4, dot)) + shine(-7, -27, 5, 2.6)];
const fence = (light, dark) => [92, 32, () => line('M-42 -9H42M-42 -20H42', dark, 5)
  + ring(5, (_, i) => shape(`M${i * 20 - 45} 1v-26l5 -6l5 6v26z`, `${light}>${dark}`))];
const fir = (leaf, snow) => [72, 116, () => shadow(54) + box(-6, -16, 12, 17, 3, '#9a6a45|#5b3a2a')
  + each([[35, 74, 12], [28, 94, 38], [20, 114, 64]], (w, top, low) => {
    const edge = `Q${w * 0.35} ${-low - 14} ${w} ${-low}Q0 ${-low + 15} ${-w} ${-low}Q${-w * 0.35} ${-low - 14} 0 ${-top}Z`;
    const cap = w * 0.62;
    const lip = -low - (top - low) * 0.32;
    return shape(`M0 ${-top}${edge}`, leaf) + (snow ? shape(`M0 ${-top - 2}Q${cap * 0.4} ${lip - 12} ${cap} ${lip}${`q${-cap / 4} 9 ${-cap / 2} 0`.repeat(4)}Q${-cap * 0.4} ${lip - 12} 0 ${-top - 2}Z`, snow) : '');
  })];
const pumpkin = (face) => [58, 48, () => shadow(56)
  + each([[-17, 11], [17, 11], [-9, 13], [9, 13], [0, 12]], (x, w) => oval(x, -18, w, 18, '#ffc04d*#e2620f'))
  + shape('M-4 -33C-4 -40 -8 -43 -5 -46L3 -47C2 -42 4 -38 5 -33Z', '#8fae3c>#4f7a22') + line('M5 -36q9 -8 13 -1t8 -3', '#6d9a2e', 2.4)
  + (face ? shape('M-16 -20l6 -8l5 8zM5 -20l5 -8l6 8zM-17 -14q17 7 34 0q-4 12 -10 11l-2 -4l-5 5l-5 -5l-2 4q-6 1 -10 -11z', '#fff3a0>#ffb300') : shine(-13, -27, 6, 3.4, -50))];
const toadstool = (cap, spot, w = 72) => [w, w * 1.08, () => shadow(w * 0.6) + put(0, 0, shape('M-11 1C-8 -14 -8 -26 -12 -40H12C8 -26 8 -14 12 1Q0 6 -11 1Z', '#fff6df|#d9bf98')
  + oval(0, -39, 26, 7, '#e8cfa6>#b98f66') + shape('M-36 -38C-38 -62 -20 -78 0 -78S38 -62 36 -38Q30 -30 18 -34Q0 -40 -18 -34Q-30 -30 -36 -38Z', cap)
  + each([[-19, -52, 6.5, 5.5], [2, -64, 8, 6], [20, -48, 6, 5], [-3, -46, 4.5, 3.4]], (x, y, a, b) => oval(x, y, a, b, spot)) + shine(-19, -66, 8, 3.6, -38), w / 72)];
const cloud = (fill) => [122, 54, () => puffs(fill, [-38, -16, 17], [38, -15, 16], [-16, -29, 22], [16, -25, 20]) + box(-56, -25, 112, 25, 12.5, fill.split('*').join('>')) + shine(-24, -41, 9, 4.5)];
const star = (r, fill) => `<path d="M0 -${r}${ring(4, (_, i) => { const a = ((i + 1) * 72 - 90) * (Math.PI / 180); const b = a - 36 * (Math.PI / 180); return `L${round(r * 0.52 * Math.cos(b))} ${round(r * 0.52 * Math.sin(b))}L${round(r * Math.cos(a))} ${round(r * Math.sin(a))}`; })}L${round(-r * 0.306)} ${round(-r * 0.42)}Z" fill="${ink(fill)}" stroke="${ink(fill)}" stroke-width="${round(r * 0.3)}" stroke-linejoin="round"/>`;
const hex = (r, fill, x = 0, y = 0) => shape(`M${ring(6, (a, i) => `${i ? 'L' : ''}${round(x + r * Math.cos((a * Math.PI) / 180))} ${round(y + r * Math.sin((a * Math.PI) / 180))}`)}Z`, fill);
const window_ = (x, y, w = 14, h = 16) => box(x - w / 2 - 2, y - 2, w + 4, h + 4, 5, '#7a4a22') + box(x - w / 2, y, w, h, 4, '#fff6b0>#ffc23d') + line(`M${x} ${y + 1}v${h - 2}M${x - w / 2 + 1} ${y + h / 2}h${w - 2}`, '#7a4a22', 2);
const door = (w, h, fill = '#a8642c|#74401a') => shape(`M${-w / 2} 0V${-h + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V0Z`, fill) + disc(w / 4, -h * 0.4, 1.8, '#ffd84a');
const palm = (lean) => line(`M0 0Q${lean * 0.2} -40 ${lean} -68`, '#c98a4c|#8a5527', 9) + each([[-34, 12], [-28, -12], [-6, -22], [22, -16], [33, 10]], (x, y) => shape(`M${lean} -70Q${lean + x * 0.5} ${-74 + y - 14} ${lean + x} ${-66 + y}Q${lean + x * 0.5} ${-66 + y} ${lean} -70Z`, '#a4e05a>#2f9150')) + puffs('#d79a5a*#7d4a20', [lean - 4, -66, 5], [lean + 5, -65, 5]);
const balloon = (a, b) => [74, 108, () => shape('M-9 -22L-14 -44H14L9 -22Z', '#00000018') + line('M-8 -20L-15 -46M8 -20L15 -46', '#8a5a2c', 1.8)
  + disc(0, -72, 34, a) + shape('M-26 -51Q0 -30 26 -51L12 -36H-12Z', a.split('*')[1]) + oval(0, -72, 17, 34, b) + oval(0, -72, 5, 34, a) + shine(-17, -89, 9, 5, -45)
  + box(-10, -20, 20, 16, 5, '#e0a35a>#96602a') + line('M-9 -15H9', '#ffd89a', 2.4)];
const flag = (x, y, fill) => line(`M${x} ${y}v-22`, '#b86200', 2.4) + shape(`M${x} ${y - 22}q8 -4 18 1l-6 5l6 6q-10 -4 -18 0z`, fill);
const planet = (r, fill, extra = '') => [r * 2, r * 2, () => put(0, -r, disc(0, 0, r, fill) + extra + shine(-r * 0.4, -r * 0.55, r * 0.24, r * 0.12, -40))];

export const PROPS = {
  // Clover Meadow
  tree: tree('#c9f27c*#4fa833'),
  bush: bush('#b4ea6c*#469b34', '#ff7f9c'),
  daisy: [28, 40, () => line('M0 0Q-3 -14 0 -26', '#4b9a2f', 3) + oval(6, -9, 7, 3, '#63b53c', -30) + put(0, -28, shape(petals(9, 1, 16, 8.5), '#ffffff') + disc(0, 0, 5, '#ffe169*#ff9d0a'))],
  tulip: [22, 38, () => line('M0 0V-22', '#4b9a2f', 3) + shape('M0 0Q-11 -6 -10 -19Q-3 -12 0 0ZM0 0Q10 -4 11 -15Q3 -11 0 0Z', '#7dcb48>#3f8f2c') + shape('M-9 -35Q-4 -33 -3 -30L0 -38L3 -30Q5 -34 9 -35Q12 -18 0 -18T-9 -35Z', '#ff9db4>#ea3e6d')],
  clover: [44, 34, () => each([[-12, -14, -16, 0.9], [11, -13, 14, 0.8], [0, -22, 0, 1.15]], (x, y, turn, size) => line(`M0 0Q${x * 0.2} ${y * 0.6} ${x} ${y}`, '#3f8f2c', 2.6)
    + put(x, y, ring(4, (a) => put(0, 0, shape('M0 0C-3 -3 -9 -5 -7 -10C-5 -13 -1 -12 0 -9C1 -12 5 -13 7 -10C9 -5 3 -3 0 0Z', '#8fe05a>#2f9440'), 1, a + 45)), size, turn))],
  skep: [66, 68, () => shadow(70) + box(-32, -7, 64, 9, 4, '#c98a4c>#8a5527') + each([[-14, 29], [-27, 26], [-39, 21], [-50, 14], [-58, 7]], (y, w) => box(-w, y - 7, w * 2, 14, 7, '#ffe48a|#ffbe3c|#d98a17')) + shape('M-8 -7V-16a8 8 0 0 1 16 0v9z', '#5b2f0a') + shine(-13, -44, 7, 3)],
  cottage: [112, 108, () => shadow(108) + box(18, -98, 13, 32, 3, '#e08a62|#a9502f') + box(-42, -50, 84, 51, 6, '#fffaf0>#f3d9a4') + shape('M-56 -46Q-40 -66 -26 -88Q0 -96 26 -88Q40 -66 56 -46Q28 -38 0 -44T-56 -46Z', '#ff9070>#c8402e') + line('M-34 -64Q0 -76 34 -64M-27 -78Q0 -88 27 -78', '#ffffff40', 3) + door(18, 30) + window_(-26, -34) + window_(27, -34) + puffs('#b4ea6c*#469b34', [-42, -5, 9], [-31, -4, 7], [42, -5, 9])],
  fence: fence('#ffffff', '#e2d3b8'),
  pond: [150, 62, () => oval(0, -26, 74, 29, '#5fa83c') + oval(0, -28, 69, 25, '#e2c98c') + oval(0, -26, 64, 21, '#a5ecff>#2f9fe6') + oval(-20, -36, 26, 4, '#ffffff66') + each([[-26, -18, 11], [22, -26, 13], [40, -17, 8]], (x, y, r) => oval(x, y, r, r * 0.45, '#8fe05a>#3f9a3a')) + put(22, -29, ring(5, (_, i) => oval((i - 2) * 3.4, -4 + Math.abs(i - 2), 3, 6, '#ffd9ea>#ff7fae', (i - 2) * 24))) + line('M-62 -22Q-66 -44 -62 -54M-55 -19Q-55 -38 -51 -48', '#3f8f2c', 3) + line('M-62 -50v-9M-51 -44v-9', '#9a5f2a', 6)],
  ladybug: [22, 16, () => disc(7, -7, 5, '#3a2417') + shape('M-10 0a9.5 10 0 0 1 19 0z', '#ff8a6a>#d6301f') + each([[-4, -4], [2, -7], [4, -2]], (x, y) => disc(x, y, 1.7, '#3a2417'))],
  butterfly: [30, 26, () => put(0, -12, oval(-7, -4, 7, 8, '#ffd1ec>#e26bd0', -25) + oval(7, -4, 7, 8, '#ffd1ec>#e26bd0', 25) + oval(-6, 6, 5, 6, '#c86bf5', 20) + oval(6, 6, 5, 6, '#c86bf5', -20) + line('M0 -5V8', '#4a2a0a', 3))],
  // Sunflower Hill
  sunflower: [50, 96, () => line('M0 0Q-4 -34 0 -66', '#4f8f27', 5) + shape('M-1 -20Q-20 -40 -26 -24Q-18 -12 -1 -20ZM-1 -32Q18 -52 25 -36Q17 -24 -1 -32Z', '#94d04a>#4a8f2a') + put(0, -70, shape(petals(12, 6, 26, 9, 15), '#f58f00') + shape(petals(12, 6, 24.5, 8.5), '#ffe84d>#ffb91f') + disc(0, 0, 12.5, '#a8642c*#4a2208') + line(ring(7, (a) => `M${round(7 * Math.sin(a / 57.3))} ${round(7 * Math.cos(a / 57.3))}h0`), '#d89a4a', 2.6))],
  windmill: [84, 124, () => shadow(80) + shape('M-28 1L-18 -88H18L28 1Q0 8 -28 1Z', '#fffaf0|#e6c991') + line('M-22 -30H22M-20 -58H20', '#d8b678', 2.4) + shape('M-23 -86Q-18 -112 0 -114T23 -86Q0 -80 -23 -86Z', '#ff8a62|#b83a24') + door(16, 28) + window_(0, -70, 11, 13)],
  blades: [132, 132, () => put(0, -66, ring(4, (a) => put(0, 0, line('M0 0V-62', '#9a5f2a', 4) + box(2, -62, 17, 46, 3, '#fffaf0>#f0d9a6') + line('M2 -50H19M2 -38H19M2 -27H19', '#d8b678', 1.8), 1, a + 12)) + disc(0, 0, 7, '#ffd84a*#c26a00'))],
  barn: [128, 104, () => shadow(124) + shape('M-52 1V-54L-34 -84L0 -98L34 -84L52 -54V1Z', '#f2604a>#b52f24') + shape('M-62 -48L-40 -86L0 -104L40 -86L62 -48L53 -46L35 -78L0 -93L-35 -78L-53 -46Z', '#fff3dc>#d9b98a') + box(-22, -42, 44, 43, 3, '#fff3dc') + box(-18, -38, 36, 39, 2, '#a32a20') + line('M-18 -38L18 0M18 -38L-18 0', '#fff3dc', 4) + box(-10, -76, 20, 18, 9, '#fff3dc') + box(-7, -73, 14, 13, 6.5, '#5b2314')],
  bale: [54, 44, () => shadow(58) + box(-18, -42, 42, 42, 20, '#e8a92e>#b87414') + disc(-6, -21, 21, '#ffe58a*#e6a62c') + line('M-6 -21a5 5 0 0 1 9 -2a10 10 0 1 1 -18 -1a14 14 0 0 1 24 -9', '#c98a1c', 2.6)],
  wheat: [34, 50, () => each([[-10, -34], [-4, -42], [4, -44], [11, -35]], (x, y) => line(`M0 0Q${x * 0.3} ${y * 0.5} ${x} ${y}`, '#c9921f', 2.4) + oval(x, y, 3.6, 9, '#ffe27a>#dd9a1c', x * 1.6))],
  stall: [90, 88, () => shadow(88) + box(-38, -70, 6, 71, 2, '#b27a42') + box(32, -70, 6, 71, 2, '#8a5527') + box(-42, -32, 84, 33, 5, '#e0a35a>#a0662c') + each([[-24], [0], [24]], (x) => box(x - 8, -52, 16, 20, 5, '#ffd84a>#f08c00') + box(x - 7, -56, 14, 6, 3, '#fffaf0')) + ring(5, (_, i) => shape(`M${i * 19 - 47.5} -72h19v10a9.5 9 0 0 1 -19 0z`, i % 2 ? '#fffaf0' : '#ff7a5c')) + shape('M-47.5 -71L-40 -86H40L47.5 -71Z', '#ffb08f>#e85a40')],
  goldbush: bush('#eadb5e*#9ea326', '#ff9d0a'),
  // Pumpkin Patch
  pumpkin: pumpkin(false),
  lantern: pumpkin(true),
  maple: tree('#ffc35a*#dd5f1c'),
  redtree: tree('#ff9673*#b8322a'),
  scarecrow: [84, 116, () => shadow(40) + line('M0 0V-80M-34 -62H34', '#9a6a3a', 6) + shape('M-36 -68H36L38 -54L17 -52L20 -18Q0 -10 -20 -18L-17 -52L-38 -54Z', '#5f8fd6>#34539a') + box(-6, -40, 13, 12, 2, '#ffb52e') + line('M-38 -60l-7 5M-38 -57l-5 8M38 -60l7 5M38 -57l5 8M-12 -15l-2 8M2 -13v8M13 -15l2 8', '#f0c04a', 3) + disc(0, -82, 15, '#fff0c4*#dfb46c') + shape('M-24 -90Q0 -98 24 -90L14 -95Q8 -114 0 -114T-14 -95Z', '#c98a3c>#7d4a1a') + each([[-5], [5]], (x) => disc(x, -83, 2, '#4a2a0a')) + line('M-6 -76q6 5 12 0', '#4a2a0a', 2) + disc(0, -79, 2, '#ff7a3c')],
  corn: [52, 82, () => shadow(50) + shape('M-22 1Q-6 -36 -24 -76Q-10 -66 -4 -80Q2 -68 8 -80Q12 -66 24 -74Q8 -36 22 1Q0 7 -22 1Z', '#f3d06a>#b9842c') + line('M-10 -4Q-3 -36 -11 -66M10 -4Q3 -36 10 -66M0 -4V-70', '#a87426', 2.4) + box(-13, -42, 26, 9, 4, '#e2603a')],
  barrow: [96, 62, () => shadow(80) + put(-14, -26, PROPS.pumpkin[2](), 0.62) + put(12, -26, PROPS.pumpkin[2](), 0.7) + shape('M-38 -34H36L24 -9H-24Z', '#6fc0e8>#2f74b8') + line('M34 -32L48 -36M-24 -10L-30 0', '#8a5527', 5) + disc(22, -8, 9, '#5b4030') + disc(22, -8, 4, '#e8c48a')],
  crow: [32, 28, () => line('M-2 -5v5M4 -5v5', '#e8952a', 2) + shape('M-15 -9L-6 -14Q-2 -26 8 -25Q14 -23 13 -16Q12 -4 1 -4Q-9 -4 -15 -9Z', '#5f5a86>#2a2747') + shape('M12 -21l8 3l-8 3z', '#ffb52e') + disc(8, -19, 1.7, '#fff')],
  leaves: [60, 24, () => shadow(58) + puffs('#ffb84d*#d8621c', [-15, -7, 9], [14, -7, 10], [0, -12, 12]) + each([[-19, -11, '#e2412e', 20], [-4, -17, '#ffd84a', -30], [10, -13, '#e2412e', 50], [21, -5, '#ffd84a', 10], [-9, -5, '#c2401f', -10]], (x, y, c, turn) => oval(x, y, 5, 2.8, c, turn))],
  leaf: [16, 16, () => put(0, -8, shape('M-7 5Q-6 -6 7 -7Q6 6 -7 5Z', '#ffb03d>#dd4f26'))],
  oldfence: fence('#d8a066', '#8f5c30'),
  // Mushroom Wood
  toadstool: toadstool('#ff8f7a*#c4203a', '#fffaf0'),
  bluecap: toadstool('#9fe9ff*#2b6fd6', '#e8fbff', 52),
  goldcap: toadstool('#ffe48a*#e08312', '#fffaf0', 44),
  glowcaps: [50, 38, () => oval(0, -18, 25, 20, '#7dffe699@#7dffe600') + each([[-11, 22, 9], [10, 18, 8], [0, 32, 11]], (x, h, r) => line(`M${x * 0.5} 0Q${x} ${-h * 0.5} ${x} ${-h + 4}`, '#c8fff2', 3.6) + shape(`M${x - r} ${-h + 5}a${r} ${r} 0 0 1 ${r * 2} 0q${-r} 4 ${-r * 2} 0z`, '#e2fff6>#2fd0b4'))],
  shroomhouse: [128, 146, () => shadow(96) + shape('M-36 1C-30 -30 -30 -48 -36 -74H36C30 -48 30 -30 36 1Q0 10 -36 1Z', '#fff6df|#dcbf92') + shape('M-64 -70C-66 -112 -36 -144 0 -144S66 -112 64 -70Q54 -56 32 -64Q0 -74 -32 -64Q-54 -56 -64 -70Z', '#ff9db0*#b0246a') + each([[-36, -92, 11, 9], [4, -118, 13, 9], [38, -88, 10, 8], [-2, -86, 7, 5]], (x, y, a, b) => oval(x, y, a, b, '#fff3f6')) + shine(-34, -122, 13, 5, -38) + door(22, 36) + window_(-22, -50, 12, 13) + window_(22, -50, 12, 13)],
  darkfir: fir('#4fae92>#17566a'),
  fern: [60, 38, () => each([[-26, -14, -8], [-15, -29, -4], [0, -36, 0], [15, -29, 4], [26, -14, 8]], (x, y, b) => shape(`M0 0Q${x * 0.4 - b} ${y * 1.1} ${x} ${y}Q${x * 0.7 + b} ${y * 0.3} 0 0Z`, '#6fd68c>#1f7a62'))],
  stump: [58, 38, () => shadow(62) + shape('M-27 1Q-20 -8 -21 -26H21Q20 -8 27 1Q0 8 -27 1Z', '#a8744a|#5f3a34') + oval(0, -27, 21, 8, '#f0cf9a>#d6a566') + line('M-9 -27a9 3.5 0 1 0 9 -3.5', '#a8744a', 2) + put(20, -2, PROPS.goldcap[2](), 0.42)],
  snail: [38, 28, () => shape('M-17 1Q-14 -7 4 -6Q12 -7 12 -17Q18 -22 19 -14Q18 1 8 1Z', '#ffe0a8>#dfa25e') + line('M14 -18l-1 -7M17 -18l3 -6', '#dfa25e', 2) + disc(-3, -13, 11, '#e6a3ff*#7a34b8') + line('M-3 -13a4 4 0 0 1 7 -1a7 7 0 0 1 -13 3', '#f6dcff', 2.2) + disc(15, -15, 1.4, '#3a2417')],
  // Cactus Canyon
  saguaro: [66, 100, () => shadow(44) + line('M-24 -58V-46Q-24 -34 -8 -34M25 -72V-54Q25 -44 8 -44', '#6cc36a|#2c8350', 13) + box(-12, -98, 24, 99, 12, '#8fdc7a|#46a35a|#257048') + line('M-3 -88V-6M4 -88V-6', '#d8ffc04d', 2) + puffs('#ffb3cf*#ee4f86', [0, -98, 6], [-24, -62, 4.6], [25, -76, 4.6])],
  barrel: [46, 44, () => shadow(46) + oval(0, -17, 21, 18, '#8fdc7a*#2c8350') + line('M0 -34V0M-9 -33Q-15 -17 -9 -1M9 -33Q15 -17 9 -1', '#d8ffc070', 2) + put(0, -35, ring(5, (_, i) => oval((i - 2) * 4, -3 + Math.abs(i - 2) * 1.2, 3.4, 6, '#ffd06b>#ff6d5a', (i - 2) * 26)))],
  pear: [58, 60, () => shadow(40) + each([[0, -15, 13, 17, 0], [-14, -36, 11, 14, -26], [14, -34, 11, 15, 28], [2, -46, 9, 11, 4]], (x, y, a, b, turn) => oval(x, y, a, b, '#9fe07a*#37935a', turn)) + puffs('#ff9dc0*#d6336c', [-21, -48, 4.5], [21, -48, 4.5], [3, -58, 4.5])],
  mesa: [180, 112, () => shadow(180) + shape('M-88 1L-70 -34Q-60 -38 -58 -52L-52 -98Q-50 -108 -38 -108H30Q42 -108 44 -98L52 -52Q56 -38 68 -34L88 1Z', '#ffb574|#e2703f|#a83e34') + shape('M-52 -98Q-50 -108 -38 -108H30Q42 -108 44 -98Q-4 -92 -52 -98Z', '#ffdca0') + line('M-54 -78Q-4 -72 46 -78M-59 -52Q-4 -45 53 -52M-72 -30Q0 -22 72 -30', '#fff0c44d', 5) + shape('M12 -94L24 -96L38 1H8Z', '#7a24301f')],
  arch: [152, 108, () => shadow(150) + shape('M-74 1C-72 -60 -66 -106 -8 -106S72 -76 74 1H38C36 -34 26 -58 0 -58S-32 -34 -34 1Z', '#ffc07c|#e4733f|#a63c34') + line('M-66 -38Q-52 -34 -36 -40M-56 -74Q-6 -98 54 -72M42 -30Q56 -28 70 -34', '#fff0c44d', 5) + shine(-42, -88, 16, 4, -32)],
  oasis: [150, 104, () => oval(0, -14, 72, 17, '#7fbf4a') + oval(4, -13, 58, 11, '#a5f0ff>#2797d8') + oval(-8, -18, 22, 2.6, '#ffffff80') + put(-40, -14, palm(-10)) + put(-24, -10, palm(16), 0.74) + put(48, -10, PROPS.barrel[2](), 0.6)],
  rocks: [52, 32, () => shadow(54) + shape('M-25 1Q-26 -18 -13 -20T4 1Z', '#ffb988>#b0533c') + shape('M-6 1Q-7 -29 10 -29T26 1Z', '#ffc796>#b85a40') + shine(4, -22, 6, 2.6)],
  snake: [46, 34, () => shadow(42) + each([[0, -6, 20], [0, -13, 14]], (x, y, w) => oval(x, y, w, 6.5, '#c9ec6a>#5f9a38')) + line('M4 -16Q14 -20 11 -28', '#94c94f', 8) + oval(14, -29, 8, 5.6, '#c9ec6a>#7db03f') + disc(16, -31, 1.7, '#3a2417') + line('M22 -28l6 -1', '#ff5c5c', 1.8)],
  tumbleweed: [42, 42, () => put(0, -21, disc(0, 0, 18, '#c98f4a55') + each([[0], [36], [72], [108], [144]], (a) => `<ellipse rx="19" ry="9" fill="none" stroke="${a % 72 ? '#a86c34' : '#d9a05a'}" stroke-width="2.6" transform="rotate(${a})"/>`))],
  // Frosty Peak
  snowfir: fir('#7fcfc8>#2c7494', '#ffffff>#dcf0ff'),
  snowman: [68, 104, () => shadow(60) + line('M-12 -46L-33 -60M12 -46L33 -58', '#8a5a36', 4) + disc(0, -21, 23, '#ffffff*#b4d6f2') + disc(0, -50, 17, '#ffffff*#bcdcf5') + disc(0, -74, 13.5, '#ffffff*#c4e2f8') + box(-15, -66, 30, 8, 4, '#ff7a5c>#d03a2a') + box(6, -62, 8, 18, 4, '#e24a38') + shape('M-11 -82V-98Q0 -102 11 -98V-82Z', '#6a5a9a>#3a2f6a') + box(-17, -86, 34, 6, 3, '#4a3c82') + each([[-5, -77], [5, -77], [0, -52], [0, -44]], (x, y) => disc(x, y, 1.9, '#3a2f4a')) + shape('M0 -74l15 3l-15 2z', '#ff9d2e')],
  igloo: [116, 66, () => shadow(116) + shape('M-52 1C-52 -40 -28 -62 0 -62S52 -40 52 1Z', '#ffffff*#93c6ee') + line('M-49 -16H49M-41 -34H41M-24 -51H24M-18 -56V-51M4 -51V-34M-26 -51V-34M-38 -34V-16M30 -34V-16', '#7fb6e45c', 2.4) + shape('M-20 1V-14a20 20 0 0 1 40 0V1Z', '#f4fbff>#a8d2f2') + shape('M-13 1V-12a13 13 0 0 1 26 0V1Z', '#2c5a94') + shine(-26, -46, 11, 4, -36)],
  crystals: [56, 60, () => shadow(48) + each([[-12, 34, -20, 0.9], [13, 38, 18, 1], [0, 56, 0, 1.2]], (x, h, turn, size) => put(x, 0, shape(`M-7 1V${-h * 0.72}L0 ${-h}V1Z`, '#f2ffff>#7fd6f7') + shape(`M7 1V${-h * 0.72}L0 ${-h}V1Z`, '#a8e6ff>#3b8fdc'), size * 0.95, turn))],
  cabin: [124, 104, () => shadow(120) + box(22, -98, 15, 34, 3, '#b87a68|#7c4a48') + box(20, -102, 19, 8, 4, '#ffffff') + box(-46, -46, 92, 47, 5, '#c98652>#7f482c') + line('M-44 -34H44M-44 -22H44M-44 -10H44', '#5f32203d', 2.4) + shape('M-60 -42L-34 -82Q0 -90 34 -82L60 -42Q50 -34 40 -42Q30 -32 18 -41Q6 -32 -6 -41Q-18 -32 -30 -41Q-44 -32 -60 -42Z', '#ffffff>#c8e2f8') + put(-16, 0, door(18, 30, '#7a3b2a|#532216')) + window_(20, -34, 20, 18)],
  peak: [210, 158, () => shape('M-104 2Q-70 -40 -48 -84Q-38 -104 -28 -90L-14 -104L6 -146Q16 -162 26 -144Q60 -66 104 2Z', '#d6ecff|#7fb0e0|#5a86c4') + shape('M-66 -52Q-54 -74 -48 -84Q-38 -104 -28 -90L-14 -104L6 -146Q16 -162 26 -144L52 -88Q40 -92 34 -78Q26 -100 14 -82Q2 -100 -8 -78Q-18 -88 -26 -66Q-36 -80 -44 -60Q-56 -66 -66 -52Z', '#ffffff|#e2f1ff') + oval(0, 1, 110, 7, '#f1f8ff') + each([[-62, 1.1], [58, 1.2], [0, 1.35]], (x, size) => put(x, 6, PROPS.mound[2](), size))],
  icepond: [146, 54, () => oval(0, -22, 72, 25, '#ffffff>#cfe6fa') + oval(0, -21, 62, 18, '#e2f9ff>#7fcaf0') + line('M-34 -26q14 -7 26 -2M8 -14q16 5 30 -3', '#ffffffb0', 3) + put(26, -22, PROPS.penguin[2](), 0.9)],
  penguin: [30, 42, () => shadow(28) + oval(-6, 0, 5, 2.6, '#ff9d2e') + oval(6, 0, 5, 2.6, '#ff9d2e') + oval(0, -19, 13, 19, '#5a6a9e>#252f5c') + oval(1, -15, 8.5, 13, '#ffffff>#dcecfa') + oval(-3, -28, 4, 4, '#fff') + oval(5, -28, 4, 4, '#fff') + disc(-2, -28, 1.7, '#1c2040') + disc(5, -28, 1.7, '#1c2040') + shape('M-2 -25h7l-3 5z', '#ffb52e')],
  mound: [84, 24, () => shape('M-42 1Q-34 -14 -16 -14Q-4 -28 14 -20Q36 -16 42 1Z', '#ffffff>#ffffff>#c6e0f800')],
  // Cloud Nine
  cloud: cloud('#ffffff*#ffffff*#cbe0ff'),
  pinkcloud: cloud('#ffffff*#fff0f6*#ffbcd8'),
  rainbow: [230, 128, () => ring(6, (_, i) => line(`M${-96 + i * 9} -14A${96 - i * 9} ${96 - i * 9} 0 0 1 ${96 - i * 9} -14`, ['#ff7f8a', '#ffb45c', '#ffe56b', '#8fe08a', '#74c4ff', '#b893f5'][i], 9.6)) + put(-76, 4, PROPS.cloud[2](), 0.72) + put(76, 4, PROPS.cloud[2](), 0.72)],
  balloon: balloon('#ff9d86*#d83a4c', '#ffe48a'),
  blueballoon: balloon('#8fd0ff*#2a62d0', '#ffffff'),
  greenballoon: balloon('#b9ef7a*#3a9a4a', '#fff3b0'),
  island: [134, 128, () => shape('M-58 -46Q-42 -18 -22 -12Q-8 8 4 -4Q22 -10 30 -24Q50 -28 58 -46Z', '#c99468>#7a4a5e') + oval(0, -47, 62, 14, '#a4e05a>#4aa53a') + shape('M22 -44Q34 -44 36 -38V-8Q30 -2 26 -8Z', '#d8f6ff>#7fcdf8') + put(-24, -48, PROPS.tree[2](), 0.86) + put(14, -48, PROPS.bush[2](), 0.62)],
  castle: [134, 132, () => each([[-44, 62], [44, 62], [0, 92]], (x, h) => box(x - 13, -h - 8, 26, h, 4, '#ffffff|#d6cbf5') + shape(`M${x - 19} ${-h - 6}Q${x - 4} ${-h - 24} ${x} ${-h - 38}Q${x + 4} ${-h - 24} ${x + 19} ${-h - 6}Q${x} ${-h} ${x - 19} ${-h - 6}Z`, '#ffb0cc|#e0609c') + box(x - 4, -h + 8, 8, 13, 4, '#8f7fd0')) + box(-40, -52, 80, 50, 4, '#ffffff|#e0d6fa') + door(22, 42, '#b893f5>#7a5cc8') + put(-34, 6, PROPS.cloud[2](), 0.62) + put(34, 6, PROPS.pinkcloud[2](), 0.62)],
  kite: [54, 96, () => line('M0 -44Q-14 -30 2 -20T-4 0', '#ff8fb4', 2.6) + each([[-7, -30, 30], [3, -15, -30]], (x, y, turn) => oval(x, y, 7, 3, '#ffd84a', turn)) + shape('M0 -94L-24 -68H0Z', '#ffe169') + shape('M0 -94L24 -68H0Z', '#ff8a6a') + shape('M-24 -68L0 -42V-68Z', '#62c2ff') + shape('M24 -68L0 -42V-68Z', '#b87cf2')],
  bird: [42, 24, () => shape('M-19 -20Q-7 -24 0 -10Q7 -24 19 -20Q9 -16 5 -4Q0 1 -5 -4Q-9 -16 -19 -20Z', '#ffffff>#7fb0f2')],
  // Midnight Sky
  moon: [132, 132, () => put(0, -66, disc(0, 0, 76, '#fff6c899@#fff6c800') + disc(0, 0, 55, '#fffbe0*#f2c763') + each([[24, -26, 9], [34, 10, 6], [-32, 28, 8], [6, 38, 5]], (x, y, r) => disc(x, y, r, '#dfb05a70')) + line('M-24 -4q7 7 14 0M8 -4q7 7 14 0M-8 14q7 6 13 0', '#8a5a2c', 3.4) + oval(-25, 9, 7, 4, '#ff9d7a80') + oval(23, 9, 7, 4, '#ff9d7a80') + shine(-26, -34, 14, 6, -40))],
  nightcloud: cloud('#a8b2f6*#7c86dc*#474baa'),
  paperlantern: [46, 66, () => disc(0, -34, 32, '#ffd98a99@#ffb84700') + box(-9, -58, 18, 6, 3, '#8a3a2c') + shape('M-13 -52H13Q24 -34 13 -14H-13Q-24 -34 -13 -52Z', '#fff3b8>#ff9a3c>#f0602f') + line('M-6 -50Q-12 -34 -6 -16M6 -50Q12 -34 6 -16', '#ffffff66', 2) + box(-9, -15, 18, 5, 2.5, '#8a3a2c') + line('M0 -9V-1', '#ffc94a', 3)],
  bigstar: [30, 30, () => put(0, -15, star(12, '#fff8c4>#ffc93d'))],
  plough: [150, 96, () => { const dots = [[-66, -78], [-38, -86], [-14, -68], [10, -52], [16, -20], [58, -14], [66, -48]]; return line(`M${dots.map((dot) => dot.join(' ')).join('L')}L10 -52`, '#c8d2ff73', 2.4) + each(dots, (x, y) => put(x, y, star(5.5, '#ffffff'))); }],
  owl: [110, 74, () => line('M-52 -12Q0 -2 52 -16M26 -12Q34 -24 46 -30', '#7a5a72', 8) + each([[-44, -18], [48, -34], [40, -10]], (x, y) => oval(x, y, 10, 5, '#5f9a9a>#2f5a78', -24)) + shape('M-20 -58L-13 -52Q0 -58 13 -52L20 -58Q24 -10 0 -8T-20 -58Z', '#c79a78>#7a4f5c') + oval(0, -24, 11, 13, '#f3d8b0') + each([[-8], [8]], (x) => disc(x, -40, 8.5, '#fffaf0') + disc(x, -39, 4.6, '#3a2440') + disc(x - 1.5, -41, 1.5, '#fff')) + shape('M-3.5 -34h7l-3.5 6z', '#ffb52e') + line('M-6 -9v4M6 -9v4', '#ffb52e', 4)],
  dreamhouse: [122, 114, () => put(0, 0, PROPS.nightcloud[2](), 1) + box(12, -96, 11, 26, 3, '#8f6a9a') + box(-28, -70, 56, 46, 5, '#e6d2f5|#9a83c8') + shape('M-40 -64Q-18 -84 0 -104Q18 -84 40 -64Q0 -56 -40 -64Z', '#8f7ff0>#4a3aa8') + put(0, -24, door(15, 25, '#6a4a8a')) + window_(-17, -52, 11, 12) + window_(17, -52, 11, 12) + put(-34, 4, PROPS.nightcloud[2](), 0.5)],
  comet: [104, 46, () => shape('M-50 -40Q0 -34 40 -14L34 -2Q-10 -16 -50 -40Z', '#ffffff00|#bfe3ff') + shape('M-34 -40Q10 -30 40 -12L36 -6Q0 -18 -34 -40Z', '#ffffff00|#ffffff') + put(38, -9, star(9, '#ffffff>#ffe28a'))],
  // Outer Space
  ringed: [170, 104, () => put(0, -52, `<g transform="rotate(-16)">${line('M-80 0A80 20 0 0 1 80 0', '#c99cff', 9)}${disc(0, 0, 44, '#ffd9a0*#e0568a*#7a2a9a')}${line('M-40 -15Q0 -4 40 -15M-42 10Q0 22 42 10', '#ffffff2e', 7)}${line('M-80 0A80 20 0 0 0 80 0', '#f0dcff|#ffc0e6', 9)}${line('M-71 3A72 14 0 0 0 71 3', '#8f5fd0', 3)}</g>` + shine(-18, -28, 10, 5, -40))],
  jupiter: planet(42, '#fff0c4*#f0975a*#9a3f5e', line('M-34 -17Q0 -8 34 -17M-37 2Q0 12 37 2M-31 20Q0 30 31 20', '#a8485a59', 7) + oval(14, 9, 9, 5, '#ffdca8')),
  hiveworld: planet(48, '#ffe98a*#f59a14*#a04a10', each([[-15, -9], [-15, 17], [8, -22], [8, 4], [8, 30], [31, -9], [31, 17], [-37, 4]], (x, y) => hex(12, '#8a3f0838', x, y))),
  ocean: planet(36, '#a8f2ff*#2f8fe6*#23348f', shape('M-28 -12Q-14 -26 0 -18Q6 -6 -8 -2Q-20 6 -28 -12ZM4 8Q18 -2 28 6Q26 24 10 24Q0 18 4 8Z', '#8fe07a')),
  moonlet: planet(20, '#ffffff*#aab0dc*#5a5a9a', each([[5, -7, 4], [-7, 4, 5], [8, 8, 3]], (x, y, r) => disc(x, y, r, '#6a6aa873'))),
  rocket: [64, 124, () => shape('M-10 -26Q-14 -8 0 0Q14 -8 10 -26Z', '#ffe169>#ff5a2c') + shape('M-5 -26Q-6 -14 0 -9Q6 -14 5 -26Z', '#fffbd0') + shape('M-16 -58Q-32 -44 -28 -22L-12 -32ZM16 -58Q32 -44 28 -22L12 -32Z', '#ff8a6a>#c23b46') + shape('M0 -122Q24 -98 18 -52L12 -26H-12L-18 -52Q-24 -98 0 -122Z', '#ffffff|#eef0ff|#a9add8') + shape('M0 -122Q14 -108 17.5 -88Q0 -82 -17.5 -88Q-14 -108 0 -122Z', '#ff9a7a|#d03a4c') + disc(0, -68, 10, '#ffc531') + disc(0, -68, 7, '#a5f0ff*#2f6fd6') + box(-11, -31, 22, 7, 3, '#7a7fb8')],
  ufo: [100, 66, () => shape('M-26 -20L-40 2H40L26 -20Z', '#b8ffd000>#b8ffd040') + shape('M-24 -36A24 25 0 0 1 24 -36Z', '#e2fff6*#4fc8c0') + disc(0, -42, 8, '#a4e05a*#3f9a3a') + disc(-3, -43, 2, '#17350a') + disc(3.5, -43, 2, '#17350a') + oval(0, -29, 46, 13, '#f0e6ff>#8a6ad0') + oval(0, -33, 32, 6, '#6a4ab038') + each([[-32, -28], [-11, -22], [11, -22], [32, -28]], (x, y) => disc(x, y, 4, '#ffe169*#ff9d0a'))],
  satellite: [100, 58, () => put(0, -28, box(-46, -11, 30, 22, 3, '#7fc4ff>#2c56b8') + box(16, -11, 30, 22, 3, '#7fc4ff>#2c56b8') + line('M-36 -10V10M-26 -10V10M26 -10V10M36 -10V10M-45 0H-17M17 0H45', '#ffffff59', 1.8) + line('M-16 0H16', '#c8cbe8', 4) + box(-10, -15, 20, 30, 6, '#ffe9a0|#d08a2c') + line('M0 -15v-7', '#c8cbe8', 3) + disc(0, -24, 3.6, '#ff7a5c'), 1, -14)],
  asteroid: [46, 40, () => shape('M-20 -14Q-22 -32 -4 -36Q14 -40 20 -24Q26 -8 10 -2Q-12 4 -20 -14Z', '#cdb4e6*#6a4c94') + each([[-6, -24, 5], [9, -14, 4], [-8, -9, 3]], (x, y, r) => disc(x, y, r, '#4a30703d'))],
  spacebee: [66, 74, () => oval(-6, -24, 17, 14, '#ffe169>#ffb01f') + shape('M-13 -37h7v26h-7zM0 -37h7v26h-7z', '#4a2a0a') + oval(-12, -42, 8, 13, '#e8f6ffb3', -24) + disc(12, -44, 17, '#ffd34d') + disc(17, -46, 2.6, '#4a2a0a') + line('M14 -38q4 4 8 0', '#4a2a0a', 2) + `<circle cx="12" cy="-44" r="21" fill="#c8f0ff40" stroke="#ffffff" stroke-width="3.5"/>` + shine(3, -56, 6, 3, -40)],
  // The Queen's Palace
  palace: [236, 232, () => shadow(224) + each([[-88, 108], [88, 108], [-46, 146], [46, 146], [0, 176]], (x, h) => box(x - 18, -h, 36, h, 5, '#fff0b0|#ffc84a|#d98a17') + shape(`M${x - 25} ${-h + 3}Q${x - 6} ${-h - 18} ${x} ${-h - 36}Q${x + 6} ${-h - 18} ${x + 25} ${-h + 3}Q${x} ${-h + 11} ${x - 25} ${-h + 3}Z`, '#ffb3dc|#e65aa8|#a82a86') + flag(x, -h - 32, '#ff7a5c') + hex(8, '#8a3f08', x, -h + 28) + hex(5.5, '#fff6b0', x, -h + 28))
    + box(-72, -74, 144, 75, 6, '#fff3c4>#f5ae35') + each([[-52], [52], [-31, 0], [31, 0]], (x, y = 0) => hex(9, '#a8560c', x, -44 + (Math.abs(x) < 40 ? 16 : y)) + hex(6.5, '#ffe98a', x, -44 + (Math.abs(x) < 40 ? 16 : y))) + shape('M-76 -76H76V-66Q70 -52 62 -64Q54 -46 44 -62Q34 -54 26 -64Q12 -40 0 -62Q-10 -54 -20 -64Q-32 -44 -44 -62Q-54 -52 -62 -64Q-72 -52 -76 -66Z', '#ffd84a>#f08c00') + put(0, 0, door(36, 50, '#d8509a|#8a2470')) + shine(-58, -70, 13, 2.6, 0)],
  lollipop: [44, 84, () => shadow(20) + box(-2.5, -44, 5, 45, 2.5, '#ffffff|#e6c8dc') + disc(0, -60, 22, '#ffb8dc*#ea4f9a') + line('M0 -60a5 5 0 0 1 9 -2a11 11 0 0 1 -20 1a16 16 0 0 1 28 -9', '#ffffff', 4) + shine(-10, -73, 6, 3)],
  gumdrop: [40, 36, (random) => { const [a, b] = [['#b6f28a', '#3fa04a'], ['#ffd98a', '#f0861c'], ['#dcb0ff', '#8a3fd0'], ['#a0ecff', '#2f8fe0']][Math.floor(random() * 4)]; return shadow(38) + shape('M-18 -2C-16 -24 -8 -34 0 -34S16 -24 18 -2Q0 6 -18 -2Z', `${a}*${b}`) + shine(-7, -23, 4, 7, 22); }],
  cane: [38, 80, () => shadow(20) + line('M-8 0V-58A12 12 0 0 1 16 -58V-52', '#ffffff', 10) + `<path d="M-8 0V-58A12 12 0 0 1 16 -58V-52" fill="none" stroke="#ff5f7e" stroke-width="10" stroke-dasharray="8 9"/>` + line('M-11 -4V-56', '#ffffff73', 2)],
  cupcake: [60, 66, () => shadow(48) + shape('M-22 -28H22L16 1H-16Z', '#ffd98a>#e2922c') + line('M-11 -25L-8 -2M0 -25V-2M11 -25L8 -2', '#b8681c66', 2.6) + puffs('#fff0f8*#ff9ccc', [-15, -31, 12], [15, -31, 12], [0, -33, 14], [-7, -44, 11], [8, -44, 11], [0, -54, 9]) + disc(0, -64, 5, '#ff8a7a*#d0203a') + each([[-14, -36, 20], [6, -36, -30], [-4, -47, 50], [13, -46, 10]], (x, y, turn) => oval(x, y, 3.4, 1.4, x > 0 ? '#62c2ff' : '#ffd84a', turn))],
  honeypot: [64, 62, () => shadow(56) + shape('M-20 -48Q-34 -26 -24 -6Q-20 1 0 1T24 -6Q34 -26 20 -48Z', '#ffb98a|#e2703f|#a83e34') + box(-23, -56, 46, 12, 6, '#ffd0a0|#d8683c') + shape('M-20 -52H20V-40Q14 -30 9 -40Q3 -18 -4 -38Q-10 -30 -14 -40Q-18 -36 -20 -42Z', '#ffe169>#ff9d0a') + shine(-17, -26, 3.6, 9, 8)],
  fountain: [104, 104, () => shadow(98) + shape('M-48 -24H48Q46 1 22 1H-22Q-46 1 -48 -24Z', '#fff0f8|#e8a4d0') + oval(0, -25, 48, 10, '#ffffff>#f2c0de') + oval(0, -25, 41, 7, '#ffd84a>#f59300') + box(-6, -66, 12, 42, 4, '#ffffff|#e8a4d0') + line('M-10 -72Q-34 -76 -32 -30M10 -72Q34 -76 32 -30M0 -78V-60', '#ffcf4a>#ff9d0a', 7) + oval(0, -68, 24, 7, '#ffffff>#f2b4d8') + hex(11, '#ffe98a>#f08c00', 0, -86) + shine(-4, -90, 3, 2)],
  topiary: [48, 88, () => shadow(34) + shape('M-13 -18H13L10 1H-10Z', '#ffb3dc>#c23f94') + box(-3, -40, 6, 24, 3, '#a8642c') + hex(23, '#c8641a', 0, -58) + hex(22, '#fff0a0>#ffb327', 0, -61) + hex(13, '#ffcf4a>#fff3b0', 0, -61) + shine(-10, -73, 6, 2.6, -20)],
  // Seen in more than one world
  minibee: [30, 24, () => put(0, -11, oval(-3, -9, 4.5, 8, '#f2fbffd9', -24) + oval(5, -9, 4.5, 7, '#f2fbffd9', 20) + oval(0, 0, 11, 8, '#4a2a0a') + oval(0, 0, 9, 6.2, '#ffe169>#ffa71a') + line('M-2 -4V4M3 -4V4', '#4a2a0a', 2.6) + disc(-10, -1, 5.4, '#4a2a0a') + disc(-10, -1, 3.8, '#ffd34d') + disc(-11.5, -1.5, 1.2, '#4a2a0a'))],
  tuft: [20, 14, () => line('M-6 0Q-7 -6 -9 -9M0 0V-12M6 0Q7 -6 9 -9', '#2f8a3a73', 3)],
  tallcloud: [122, 54, () => `<g opacity=".7">${PROPS.cloud[2]()}</g>`],
  flake: [12, 12, () => disc(0, -6, 4.5, '#ffffffe6')],
  glow: [22, 22, () => disc(0, -11, 10, '#fff3a0@#ffe96a00') + disc(0, -11, 3, '#fffde0')],
  spark: [22, 22, () => put(0, -11, shape('M0 -10Q1.5 -1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5 -10 0Q-1.5 -1.5 0 -10Z', '#ffffff'))],
};

const nothing = () => 0.5;
export const prop = (name, random = nothing) => PROPS[name][2](random);

// ----------------------------------------------------------------- worlds

const WOOD = { board: '#f0b868>#b87532', edge: '#7d4a1c', post: '#a8703a|#6e4220', text: '#fffaf0' };

/** The picture behind the board: folds of land, then props as [name, x, y, size]. */
function scene(id, folds, props) {
  const down = 42; // room for the tallest landmarks
  return picture(`mapscene-${id}`, () => {
    const random = seeded(id.length * 7 + id.charCodeAt(0));
    const lands = folds.map(([kind, y, fill, rim, rows]) => [y, fold(kind, y + down, 262, fill, rim, random, rows)]);
    const things = props.map(([name, x, y, size = 1, flip = false], i) => [y - 0.5 + i / 100, put(x, y + down, prop(name, random), size, 0, flip)]);
    // Far things first: land and props in one order, by where they stand.
    return [...lands, ...things].sort((a, b) => a[0] - b[0]).map((item) => item[1]).join('');
  });
}

// `ground` is the colour at the foot of `scene`, to fill whatever lies below it.
// In `map`:
//   top       the ground colour at the upper edge, where the next world joins on
//   folds     the hills in turn, crest > foot; crest is their outline, rim its light, rows its furrows
//   back      what is behind the folds, or null
//   road      [its shadow, its surface, its dots]
//   big       landmarks, one for each bend; some: scattered props and how many
//   edge      what stands along the crest where the next world begins
//   sway      which of the scattered props move a little
//   air       things that move about: [prop, how, number, size]
export const WORLDS = [
  {
    id: 'clover', name: 'Clover Meadow',
    sky: { sky1: '#63bdff', sky2: '#d8f4ff', far: '#9fdc7a', near: '#58b046', sun: '#fff6c8', y: '14%', stars: 0, clouds: 0.75 },
    comb: { rim: '#e9a63c', edge: '#b8701c', top: '#7d430e', bottom: '#a9641c' },
    ground: '#4aa53a',
    scene: scene('clover', [['hill', 46, '#c8eec0>#8fd48a', '#e2f8d8'], ['hill', 92, '#b4e878>#6cc04a', '#d8f8a0'], ['hill', 156, '#94d858>#4aa53a', '#c4f27c']],
      [['tree', 38, 62, 0.7], ['tree', 78, 54, 0.5], ['cottage', 330, 66, 0.72], ['tree', 384, 70, 0.6], ['skep', 26, 122, 0.7], ['daisy', 58, 128], ['bush', 368, 126], ['tulip', 330, 128], ['clover', 14, 190, 1.2], ['daisy', 382, 196, 1.2]]),
    map: {
      top: '#86d052', crest: 'hill', rim: '#dcfaa0a0', rows: null, back: null,
      folds: ['#c2f07c>#6cc048', '#a4e264>#57b044', '#b6ec84>#5fba58', '#9ade62>#4ea83e'],
      road: ['#6b9a3566', '#f6e2a8', '#fffdf2'], sign: WOOD,
      big: ['skep', 'cottage', 'pond', 'tree', 'skep', 'cottage'], edge: 'tree',
      some: { tree: 9, bush: 8, fence: 3, clover: 12, daisy: 14, tulip: 11, ladybug: 4, tuft: 22 },
      sway: { daisy: 3, tulip: 3 }, air: [['butterfly', 'flit', 4, 1], ['minibee', 'flit', 3, 0.9]],
    },
  },
  {
    id: 'sunflower', name: 'Sunflower Hill',
    sky: { sky1: '#4ab4f8', sky2: '#fff0bc', far: '#e6cf5c', near: '#b8a432', sun: '#fffbe0', y: '10%', stars: 0, clouds: 0.6 },
    comb: { rim: '#ffbe3c', edge: '#b86a10', top: '#6e3d0c', bottom: '#9a5c16' },
    ground: '#849a30',
    scene: scene('sunflower', [['hill', 48, '#f8eaa0>#dccb62', '#fff6cc'], ['hill', 96, '#ffe270>#d6ac34', '#fff3b0', '#b88a1c33'], ['hill', 160, '#c8cc4a>#849a30', '#ecec84', '#5f7a1c33']],
      [['windmill', 52, 74, 0.62], ['blades', 52, 48, 0.5], ['barn', 338, 70, 0.62], ['wheat', 290, 62, 0.6], ['sunflower', 20, 142], ['sunflower', 52, 132, 0.72], ['bale', 344, 122, 0.8], ['sunflower', 384, 144, 1.05], ['sunflower', 22, 214, 1.2], ['sunflower', 380, 216, 1.15]]),
    map: {
      top: '#eec548', crest: 'hill', rim: '#fff6b8b0', rows: '#b8861c30', back: null,
      folds: ['#ffe77a>#dfb136', '#d6d65a>#93a838', '#ffdc62>#d9a02e', '#e8dc64>#b0ac38'],
      road: ['#9a6a1c59', '#fff1c0', '#ffffff'], sign: WOOD,
      big: ['windmill', 'barn', 'stall', 'windmill', 'bale', 'barn'], edge: 'sunflower',
      some: { goldbush: 7, sunflower: 24, bale: 6, wheat: 16, oldfence: 3, tree: 3, tuft: 16 },
      sway: { sunflower: 5 }, air: [['minibee', 'flit', 5, 0.9], ['butterfly', 'flit', 1, 0.9]],
    },
  },
  {
    id: 'pumpkin', name: 'Pumpkin Patch',
    sky: { sky1: '#ff9d56', sky2: '#ffe6ac', far: '#d8924a', near: '#a5622e', sun: '#fff0b0', y: '26%', stars: 0, clouds: 0.5 },
    comb: { rim: '#f08a34', edge: '#a34a14', top: '#5c2c12', bottom: '#86441a' },
    ground: '#8a4824',
    scene: scene('pumpkin', [['hill', 46, '#ffcf8a>#eba860', '#ffe4b0'], ['hill', 94, '#e8a04c>#b86a30', '#ffcc80', '#8a42182e'], ['hill', 158, '#c87a3a>#8a4824', '#f0ac64', '#6a30142e']],
      [['maple', 34, 66, 0.72], ['redtree', 78, 58, 0.54], ['scarecrow', 340, 74, 0.66], ['redtree', 386, 72, 0.7], ['pumpkin', 24, 124, 0.9], ['corn', 58, 116, 0.6], ['lantern', 366, 128, 0.9], ['pumpkin', 380, 200, 1.1], ['pumpkin', 16, 204, 1.2]]),
    map: {
      top: '#d08340', crest: 'hill', rim: '#ffdc98a0', rows: '#7a3a1430', back: null,
      folds: ['#f4b35e>#c47036', '#dc9a4e>#a85e30', '#eea654>#b4642e', '#c9a04a>#94642c'],
      road: ['#6a2e1259', '#ffe2ae', '#fffaf0'], sign: WOOD,
      big: ['scarecrow', 'barrow', 'maple', 'scarecrow', 'barn', 'lantern'], edge: 'maple',
      some: { maple: 8, redtree: 7, pumpkin: 18, lantern: 4, corn: 8, leaves: 9, crow: 4, oldfence: 4, barrow: 2 },
      sway: { corn: 2 }, air: [['leaf', 'fall', 8, 1.1]],
    },
  },
  {
    id: 'mushroom', name: 'Mushroom Wood',
    sky: { sky1: '#2f6f8c', sky2: '#a6e2c0', far: '#4a9a8c', near: '#2a6660', sun: '#f2ffd0', y: '18%', stars: 0.1, clouds: 0.25 },
    comb: { rim: '#c9925c', edge: '#6a4030', top: '#3a2430', bottom: '#5c3a3e' },
    ground: '#1f5a5a',
    scene: scene('mushroom', [['hill', 44, '#8fd4b8>#5fae9c', '#b8ecd0'], ['hill', 92, '#5cb494>#2f7a70', '#92dcb0'], ['hill', 156, '#3f9478>#1f5a5a', '#74c89c']],
      [['darkfir', 26, 74, 0.8], ['darkfir', 66, 62, 0.6], ['shroomhouse', 338, 78, 0.6], ['darkfir', 386, 76, 0.76], ['toadstool', 26, 134, 0.9], ['glowcaps', 64, 124, 0.9], ['bluecap', 372, 134], ['goldcap', 338, 124, 0.9], ['fern', 14, 206, 1.2], ['toadstool', 384, 212, 0.9]]),
    map: {
      top: '#3a8a78', crest: 'hill', rim: '#a8f0c08c', rows: null, back: null,
      folds: ['#6cc4a0>#2f7a72', '#4faa90>#26666a', '#5cb48c>#2a7064', '#4a9c98>#285e70'],
      road: ['#10383f73', '#cfe8c0', '#ffffff'], sign: { ...WOOD, board: '#c98f5e>#7d4c3a', edge: '#4a2a2c' },
      big: ['shroomhouse', 'toadstool', 'stump', 'shroomhouse', 'toadstool', 'toadstool'], edge: 'darkfir',
      some: { darkfir: 14, toadstool: 5, bluecap: 8, goldcap: 9, glowcaps: 11, fern: 12, stump: 4, snail: 4, tuft: 8 },
      sway: { fern: 2 }, air: [['glow', 'float', 8, 0.9]],
    },
  },
  {
    id: 'canyon', name: 'Cactus Canyon',
    sky: { sky1: '#ff8f5c', sky2: '#ffe2a0', far: '#e08a54', near: '#b85a3a', sun: '#fff3b8', y: '32%', stars: 0, clouds: 0.3 },
    comb: { rim: '#f09a5c', edge: '#9a3f24', top: '#5a2420', bottom: '#84392a' },
    ground: '#d9854a',
    scene: scene('canyon', [['mesa', 48, '#ffc890>#f0a06a', '#ffe2b4'], ['mesa', 100, '#f59a62>#d0663f', '#ffcf94', '#fff0c42e'], ['hill', 158, '#ffc47a>#d9854a', '#ffe4a8']],
      [['mesa', 60, 62, 0.62], ['arch', 344, 70, 0.6], ['saguaro', 26, 134, 0.84], ['rocks', 62, 126, 0.8], ['saguaro', 376, 138, 0.94, true], ['pear', 340, 126, 0.7], ['barrel', 20, 206, 1.1], ['rocks', 382, 208, 1.1]]),
    map: {
      top: '#e88f52', crest: 'mesa', rim: '#ffe8b8a0', rows: '#fff0c42b', back: null,
      folds: ['#ffc27c>#dd7844', '#f7a466>#c25a3c', '#ffd08a>#e28c50', '#f0935c>#bc5440'],
      road: ['#7a2a2059', '#ffe8bc', '#ffffff'], sign: WOOD,
      big: ['mesa', 'oasis', 'arch', 'mesa', 'oasis', 'arch'], edge: 'saguaro',
      some: { saguaro: 11, barrel: 9, pear: 9, rocks: 13, snake: 3 },
      sway: {}, air: [['tumbleweed', 'roll', 2, 1]],
    },
  },
  {
    id: 'frost', name: 'Frosty Peak',
    sky: { sky1: '#6aaef0', sky2: '#eef8ff', far: '#c4def6', near: '#94bee6', sun: '#ffffff', y: '16%', stars: 0, clouds: 0.8 },
    comb: { rim: '#c4e4fc', edge: '#5a90c8', top: '#254a80', bottom: '#3d6ca8' },
    ground: '#a4c8ea',
    scene: scene('frost', [['hill', 58, '#e6f4ff>#bcdaf4', '#ffffff'], ['hill', 100, '#f6fbff>#b4d4f0', '#ffffff'], ['hill', 160, '#ffffff>#a4c8ea', '#ffffff']],
      [['peak', 70, 70, 0.62], ['peak', 330, 74, 0.7, true], ['snowfir', 22, 110, 0.66], ['cabin', 356, 104, 0.56], ['snowman', 34, 150, 0.6], ['snowfir', 384, 158, 0.76], ['crystals', 16, 212, 1.1], ['snowfir', 386, 236, 0.9]]),
    map: {
      top: '#dceefc', crest: 'hill', rim: '#ffffff', rows: null, back: null,
      folds: ['#ffffff>#a6cbee', '#f6fbff>#98c0e8', '#ffffff>#b4c8f0', '#f2faff>#a0cfe8'],
      road: ['#4a7ab059', '#86b8e8', '#ffffff'], sign: { board: '#e6f8ff>#6cb4ea', edge: '#3a72b4', post: '#b8dcf5|#6a9ccc', text: '#ffffff' },
      big: ['peak', 'cabin', 'igloo', 'peak', 'icepond', 'cabin'], edge: 'snowfir',
      some: { snowfir: 17, snowman: 4, crystals: 9, penguin: 6, mound: 11, igloo: 1 },
      sway: {}, air: [['flake', 'fall', 9, 1]],
    },
  },
  {
    id: 'cloud', name: 'Cloud Nine',
    sky: { sky1: '#58b0ff', sky2: '#ffdcea', far: '#ffffff', near: '#dfeaff', sun: '#fffbe0', y: '12%', stars: 0, clouds: 1 },
    comb: { rim: '#ffd0e2', edge: '#a878c4', top: '#4a3f8c', bottom: '#6c5cae' },
    ground: '#bcd4fc',
    scene: scene('cloud', [['cloud', 62, '#ffffff>#ffd6e6', '#ffffff'], ['cloud', 112, '#ffffff>#cfe2ff', '#ffffff'], ['cloud', 172, '#ffffff>#bcd4fc', '#ffffff']],
      [['rainbow', 76, 72, 0.62], ['castle', 344, 78, 0.62], ['balloon', 292, 60, 0.5], ['cloud', 20, 122, 0.8], ['blueballoon', 26, 100, 0.52], ['pinkcloud', 376, 128, 0.8]]),
    map: {
      top: '#8fcbff', crest: 'cloud', rim: '#ffffff', rows: null, back: '#b8ddff>#ffe0ee',
      folds: ['#ffffff>#8ccaff', '#fffafd>#ffbcd8', '#ffffff>#a4c4ff', '#ffffff>#ffcfc4'],
      road: ['#4a6ac04d', '#7aa8f2', '#ffffff'], sign: { board: '#ffffff>#ffc4dc', edge: '#c86ba8', post: '#ffffff|#d8b8e8', text: '#b8409a', flat: true },
      big: ['rainbow', 'island', 'castle', 'rainbow', 'island', 'castle'], edge: 'pinkcloud',
      some: { cloud: 9, pinkcloud: 9, balloon: 3, blueballoon: 3, greenballoon: 3, kite: 4, bird: 9, bigstar: 5 },
      sway: { balloon: 2, blueballoon: 2, greenballoon: 1, kite: 2 }, air: [['tallcloud', 'drift', 3, 1.2]],
    },
  },
  {
    id: 'midnight', name: 'Midnight Sky',
    sky: { sky1: '#0f1948', sky2: '#4a5ab4', far: '#3a4a9c', near: '#232c70', sun: '#fff3c4', y: '14%', stars: 1, clouds: 0.18 },
    comb: { rim: '#f0c25c', edge: '#8a5a2c', top: '#1f2258', bottom: '#363a84' },
    ground: '#262e70',
    scene: scene('midnight', [['cloud', 60, '#6a78d0>#46529c', '#98a4f0'], ['cloud', 112, '#5662bc>#333c88', '#8490e4'], ['cloud', 172, '#444ea4>#262e70', '#6c78d0']],
      [['dreamhouse', 60, 74, 0.7], ['owl', 340, 74, 0.8], ['paperlantern', 290, 50, 0.6], ['paperlantern', 24, 118, 0.7], ['bigstar', 376, 104], ['nightcloud', 378, 140, 0.8], ['paperlantern', 376, 206]]),
    map: {
      top: '#2c3488', crest: 'cloud', rim: '#a8b4ff80', rows: null, back: '#1a2060>#3a3f9c',
      folds: ['#5f6ccc>#2a3284', '#6a5cc4>#2f2c80', '#4f64c0>#232c74', '#7462c4>#33307e'], tall: 330,
      road: ['#0a0f4073', '#8f9cf5', '#fffbe0'], sign: { ...WOOD, board: '#6a5cc4>#38307e', edge: '#1f1a54', post: '#6a5c9a|#38305e', text: '#ffe98a' },
      big: ['moon', 'dreamhouse', 'owl', 'moon', 'plough', 'dreamhouse'], edge: 'nightcloud',
      some: { nightcloud: 12, paperlantern: 13, bigstar: 20, owl: 1, comet: 3, plough: 1 },
      sway: { paperlantern: 6 }, air: [['glow', 'float', 7, 0.9]], stars: 150,
    },
  },
  {
    id: 'space', name: 'Outer Space',
    sky: { sky1: '#170b3c', sky2: '#6a2c94', far: '#4a2480', near: '#2a1458', sun: '#ffd9f0', y: '20%', stars: 1, clouds: 0 },
    comb: { rim: '#d08cff', edge: '#6a2ab0', top: '#22104c', bottom: '#3f2080' },
    ground: '#2a1658',
    scene: scene('space', [['hill', 84, '#8a5cc8>#4f2c8c', '#c49cf5'], ['hill', 132, '#6a40ac>#38206c', '#a478e0'], ['hill', 186, '#54308c>#2a1658', '#8458c4']],
      [['ringed', 66, 74, 0.7], ['rocket', 344, 96, 0.72], ['hiveworld', 300, 40, 0.42], ['asteroid', 24, 134, 0.8], ['moonlet', 380, 130, 0.9], ['ufo', 36, 110, 0.46], ['asteroid', 380, 208, 1.1], ['asteroid', 16, 214]]),
    map: {
      top: '#2a1258', crest: 'cloud', rim: '#ffffff00', rows: null, back: '#3a1a78>#241052>#4a1c78>#1c1048', folds: [],
      road: ['#0c043080', '#a06af0', '#ffffff'], sign: { board: '#8a7fe0>#4a3aa0', edge: '#251a60', post: '#b8b4e0|#5c5494', text: '#8ff4ff' },
      big: ['ringed', 'hiveworld', 'rocket', 'jupiter', 'ufo', 'ringed'], edge: 'asteroid',
      some: { jupiter: 1, ocean: 3, moonlet: 6, asteroid: 12, satellite: 3, comet: 5, spacebee: 3, ufo: 2, bigstar: 14, hiveworld: 1 },
      sway: { spacebee: 2, ufo: 2, satellite: 1 }, air: [['spark', 'twinkle', 8, 0.9]], stars: 260, nebula: ['#ff6ac84d', '#5a8cff4d', '#b46aff59', '#ff9a5c33'],
    },
  },
  {
    id: 'palace', name: 'The Queen’s Palace',
    sky: { sky1: '#ff9cd0', sky2: '#fff0c0', far: '#ffc46a', near: '#f09aa8', sun: '#fffbe0', y: '12%', stars: 0.15, clouds: 0.8 },
    comb: { rim: '#ffd35c', edge: '#c2621c', top: '#6e1f58', bottom: '#9a3478' },
    ground: '#ee86b8',
    scene: scene('palace', [['cloud', 62, '#fff6fb>#ffc8e2', '#ffffff'], ['hill', 104, '#ffe9a0>#ffb95c', '#fffbd0'], ['hill', 164, '#ffc2e0>#ee86b8', '#ffe6f4']],
      [['palace', 72, 82, 0.52], ['fountain', 340, 84, 0.62], ['topiary', 384, 90, 0.7], ['lollipop', 18, 140, 0.9], ['gumdrop', 48, 130, 0.9], ['cupcake', 372, 140, 0.84], ['cane', 340, 128, 0.7], ['honeypot', 20, 212, 1.1], ['gumdrop', 382, 212, 1.2]]),
    map: {
      top: '#ffb8d8', crest: 'hill', rim: '#ffffffc0', rows: null, back: null, bank: '#ffffff00>#ffffff>#ffb8dc',
      folds: ['#ffe9a4>#ffbe62', '#ffd0e8>#f58fc0', '#fff0c0>#ffc878', '#f4d0ff>#cf94f0'],
      road: ['#a83a7a4d', '#fffaf0', '#ffb347'], sign: { board: '#fff0a0>#f5a21c', edge: '#a85600', post: '#ffe98a|#d98a17', text: '#ffffff' },
      big: ['palace', 'fountain', 'cupcake', 'honeypot', 'fountain', 'palace'], edge: 'gumdrop',
      some: { lollipop: 11, gumdrop: 16, cane: 9, cupcake: 7, honeypot: 6, topiary: 10, bigstar: 5 },
      sway: { lollipop: 4 }, air: [['spark', 'twinkle', 7, 1]],
    },
  },
];
