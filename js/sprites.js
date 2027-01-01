// All the artwork, drawn in code. Tiles, letters and bees are painted once at
// the current size and then stamped every frame. No emoji: Safari places them
// unpredictably on a canvas.

export const FONT = 'Fredoka, ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif';

// top, bottom: the face; edge: the side wall; ink: the letter; shine: how
// glossy it is; trim: an inlaid line, for the pieces that should look precious.
export const STYLES = {
  plain: { top: '#fff8e6', bottom: '#ffd88c', edge: '#c98425', ink: '#4a2a0a', shine: 0.95 },
  picked: { top: '#ffe37a', bottom: '#ffa410', edge: '#b86200', ink: '#4a2505', shine: 0.85 },
  valid: { top: '#dcfa9e', bottom: '#6cc52b', edge: '#33801a', ink: '#17350a', shine: 0.75 },
  wrong: { top: '#ffd3cb', bottom: '#f26a58', edge: '#a42c20', ink: '#4a0f08', shine: 0.65 },
  gone: { top: '#d9d3c9', bottom: '#a79f93', edge: '#6f675b', ink: '#4c463d', shine: 0.35 },
  honey: { top: '#ffdf6b', bottom: '#ff9405', edge: '#a34f00', ink: '#4a2505', shine: 0.9 },
  bomb: { top: '#85709a', bottom: '#2f2140', edge: '#1a0f26', ink: '#ffffff', shine: 0.3, trim: '#ff9a4d' },
  bolt: { top: '#4fb0ff', bottom: '#1152c8', edge: '#0a348a', ink: '#ffffff', shine: 0.7, trim: '#a6ecff' },
  queen: { top: '#f3a6ff', bottom: '#8d22d2', edge: '#4e0f82', ink: '#ffffff', shine: 0.7, trim: '#ffd95e' },
  joker: { top: '#ffffff', bottom: '#ff7ac0', edge: '#8a3fc4', ink: '#4a2a0a', shine: 0.8 },
  gold: { top: '#ffef8c', bottom: '#ffbb00', edge: '#a86a00', ink: '#5a2f00', shine: 1, trim: '#fffbe0' },
  hidden: { top: '#e9e0fb', bottom: '#a58fd6', edge: '#5f4a98', ink: '#ffffff', shine: 0.7 },
  fickle: { top: '#e6fffa', bottom: '#7fdcd6', edge: '#23848a', ink: '#0c3a44', shine: 0.85 },
  ticking: { top: '#ffe58a', bottom: '#ff6d3f', edge: '#ab3010', ink: '#4a1505', shine: 0.7, calm: true },
  rock: { top: '#c3b5a4', bottom: '#7b6b5e', edge: '#463a33', ink: '#3a2f29', shine: 0.4 },
  goo: { top: '#c9f04f', bottom: '#4fa81c', edge: '#266410', ink: '#1c3a0a', shine: 0.8 },
  baby: { top: '#ffe3ec', bottom: '#ff9dbd', edge: '#b84672', ink: '#4a2a0a', shine: 0.9 },
};

export const GLOW = { honey: '#ffc531', bomb: '#ff7a3c', bolt: '#6fd6ff', queen: '#e58bff' };

const SQRT3 = Math.sqrt(3);
const TAU = Math.PI * 2;
const DARK = '#4a2a0a';
const RAINBOW = ['#ff6b6b', '#ffa63d', '#ffe14a', '#7fdc4a', '#45c8f5', '#8a7bf7', '#f06bd0'];

// The build of a tile, in hexagon radii: a face, raised over a side wall.
const FACE = 0.92;
const FACE_Y = -0.085;
const WALL = 0.945;
const WALL_Y = 0.065;

/** Trace a flat-topped hexagon with rounded corners. */
export function hexPath(ctx, x, y, r, round = 0.2) {
  ctx.beginPath();
  addHex(ctx, x, y, r, round);
}

function addHex(ctx, x, y, r, round = 0.2) {
  const corner = (i) => [x + r * Math.cos((i * Math.PI) / 3), y + r * Math.sin((i * Math.PI) / 3)];
  const middle = (i) => {
    const [ax, ay] = corner(i);
    const [bx, by] = corner(i + 1);
    return [(ax + bx) / 2, (ay + by) / 2];
  };
  ctx.moveTo(...middle(5));
  for (let i = 0; i < 6; i++) ctx.arcTo(...corner(i), ...middle(i), r * round);
  ctx.closePath();
}

function newCanvas(width, height, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  return { canvas, ctx, width, height };
}

// ------------------------------------------------------------- small tools

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `a` turned `t` of the way into `b`; both are #rrggbb. */
function mix(a, b, t) {
  const to = parts(b);
  return `#${parts(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

const fade = (hex, alpha) => `rgba(${parts(hex).join()},${alpha})`;
const white = (alpha) => `rgba(255,255,255,${alpha})`;

/** A straight gradient from (x0, y0) to (x1, y1) through [place, color] stops. */
function ramp(ctx, x0, y0, x1, y1, stops) {
  const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

/** The same, from the middle of a circle outwards. */
function pool(ctx, x, y, r, stops) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

/** Paint with (0, 0) at a point and `size` as the unit of length. */
function within(ctx, x, y, size, paint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  paint(ctx);
  ctx.restore();
}

function dot(ctx, x, y, rx, ry, color, turn = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

/** Trace a closed shape through points, its corners rounded. */
function polyPath(ctx, points, round) {
  const n = points.length;
  const middle = (i) => {
    const [ax, ay] = points[i % n];
    const [bx, by] = points[(i + 1) % n];
    return [(ax + bx) / 2, (ay + by) / 2];
  };
  ctx.beginPath();
  ctx.moveTo(...middle(n - 1));
  for (let i = 0; i < n; i++) ctx.arcTo(...points[i], ...middle(i), round);
  ctx.closePath();
}

function starPath(ctx, x, y, outer, inner, points, turn = 0) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i * Math.PI) / points - Math.PI / 2 + turn;
    ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
}

function star(ctx, x, y, outer, inner, points, color) {
  ctx.fillStyle = color;
  starPath(ctx, x, y, outer, inner, points);
  ctx.fill();
}

/** A four-pointed twinkle. */
function twinkle(ctx, x, y, size, color = '#fff') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) ctx.quadraticCurveTo(x, y, x + dx * size * 0.8, y + dy * size);
  ctx.fill();
}

// ------------------------------------------------------------------- icons
// Each is drawn around (0, 0) inside a circle of radius 1.

export const ICONS = {
  honey(ctx) {
    ctx.fillStyle = '#5a2c00';
    ctx.font = `700 1.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('×2', 0, 0.52);
  },
  bomb(ctx) {
    ctx.strokeStyle = '#b8783a';
    ctx.lineWidth = 0.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.25, -0.35);
    ctx.quadraticCurveTo(0.4, -0.85, 0.72, -0.6);
    ctx.stroke();
    ctx.save();
    ctx.translate(0.22, -0.34);
    ctx.rotate(0.55);
    ctx.fillStyle = '#4b3a5c';
    ctx.fillRect(-0.22, -0.18, 0.44, 0.3);
    ctx.restore();
    ctx.fillStyle = pool(ctx, -0.32, -0.1, 0.95, [[0, '#6d5a82'], [0.45, '#33253f'], [1, '#120a19']]);
    ctx.beginPath();
    ctx.arc(-0.1, 0.18, 0.68, 0, 7);
    ctx.fill();
    dot(ctx, -0.36, -0.08, 0.13, 0.21, white(0.85), 0.6);
    star(ctx, 0.78, -0.6, 0.4, 0.17, 6, '#ff8a1f');
    star(ctx, 0.78, -0.6, 0.22, 0.1, 6, '#fff1a8');
  },
  bolt(ctx) {
    ctx.fillStyle = ramp(ctx, 0, -0.9, 0, 0.9, [[0, '#fff6a0'], [0.5, '#ffdf3d'], [1, '#ffac12']]);
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 0.13;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [x, y] of [[0.22, -0.92], [-0.62, 0.14], [-0.08, 0.14], [-0.26, 0.92], [0.62, -0.2], [0.08, -0.2], [0.44, -0.92]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  queen(ctx) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const crown = () => {
      ctx.beginPath();
      for (const [x, y] of [[-0.74, 0.62], [-0.9, -0.36], [-0.42, 0.06], [0, -0.68], [0.42, 0.06], [0.9, -0.36], [0.74, 0.62]]) ctx.lineTo(x, y);
      ctx.closePath();
    };
    ctx.strokeStyle = '#6b3a00';
    ctx.lineWidth = 0.2;
    crown();
    ctx.stroke();
    ctx.fillStyle = ramp(ctx, -0.6, -0.7, 0.5, 0.7, [[0, '#fff3a6'], [0.45, '#ffd13b'], [1, '#f29a00']]);
    crown();
    ctx.fill();
    ctx.save();
    crown();
    ctx.clip();
    ctx.fillStyle = '#e07f00'; // the band
    ctx.fillRect(-1, 0.32, 2, 0.4);
    ctx.fillStyle = '#ffe887';
    ctx.fillRect(-1, 0.28, 2, 0.07);
    ctx.restore();
    ctx.strokeStyle = '#6b3a00';
    ctx.lineWidth = 0.09;
    for (const [x, y, r, c] of [[-0.9, -0.42, 0.16, '#ff5d8f'], [0, -0.76, 0.18, '#5fdcff'], [0.9, -0.42, 0.16, '#ff5d8f'], [0, 0.46, 0.11, '#ff5d8f'], [-0.4, 0.46, 0.08, '#9ff0ff'], [0.4, 0.46, 0.08, '#9ff0ff']]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = c;
      if (y < 0) ctx.stroke();
      ctx.fill();
      dot(ctx, x - r * 0.3, y - r * 0.35, r * 0.32, r * 0.32, white(0.9));
    }
  },
};

/** Two arrows chasing each other: this letter keeps changing. */
function paintArrows(ctx, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 0.27;
  ctx.lineCap = 'butt';
  for (const turn of [-0.35, Math.PI - 0.35]) {
    ctx.save();
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.arc(0, 0, 0.62, -2.5, -0.55);
    ctx.stroke();
    ctx.translate(0.62 * Math.cos(-0.5), 0.62 * Math.sin(-0.5));
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.moveTo(-0.4, -0.06);
    ctx.lineTo(0.4, -0.06);
    ctx.lineTo(0, 0.5);
    ctx.fill();
    ctx.restore();
  }
}

// ------------------------------------------------------------------- tiles
// From here to the end of the section everything is measured in hexagon radii
// around the middle of the cell, except the letters.

/** Trace a tile seen a little from below: the top of one hexagon, the bottom of a lower one. */
function slabPath(ctx, r, top, bottom) {
  const h = (r * SQRT3) / 2;
  polyPath(ctx, [[-r, top], [-r / 2, top - h], [r / 2, top - h], [r, top], [r, bottom], [r / 2, bottom + h], [-r / 2, bottom + h], [-r, bottom]], r * 0.17);
}

/** What is painted only on the face of a tile. */
function onFace(ctx, paint, r = FACE) {
  ctx.save();
  hexPath(ctx, 0, FACE_Y, r);
  ctx.clip();
  paint();
  ctx.restore();
}

/** The band between two hexagons, to fill by the 'evenodd' rule. */
function bandPath(ctx, outer, inner) {
  ctx.beginPath();
  addHex(ctx, 0, FACE_Y, outer);
  addHex(ctx, 0, FACE_Y, inner);
}

function paintShadow(ctx, y = 0) {
  for (const [r, alpha] of [[1, 0.07], [0.975, 0.09], [0.95, 0.13]]) {
    ctx.fillStyle = `rgba(56, 26, 0, ${alpha})`;
    hexPath(ctx, 0.01, WALL_Y + 0.07 + y, r);
    ctx.fill();
  }
}

/** The side wall, with the bright line where it meets the face. */
function paintWall(ctx, look, fill) {
  const low = WALL_Y + (WALL * SQRT3) / 2;
  slabPath(ctx, WALL, FACE_Y, WALL_Y);
  ctx.fillStyle = fill ?? ramp(ctx, 0, FACE_Y, 0, low, [[0, mix(look.edge, look.bottom, 0.45)], [0.72, look.edge], [1, mix(look.edge, '#1a0a00', 0.42)]]);
  ctx.fill();
  ctx.fillStyle = ramp(ctx, -WALL, 0, WALL, 0, [[0, white(0.24)], [0.3, white(0.06)], [0.7, 'rgba(30,10,0,.02)'], [1, 'rgba(30,10,0,.3)']]);
  ctx.fill();
  hexPath(ctx, 0, FACE_Y + 0.022, FACE + 0.008);
  ctx.fillStyle = mix(look.bottom, '#ffffff', 0.62);
  ctx.fill();
}

/** The rounded-off edge of the face: light at the upper left, dark at the lower right. */
function paintBevel(ctx, look) {
  const strong = look.calm ? 0.55 : 1;
  const light = look.shine * strong;
  for (const [inner, part] of [[0.77, 0.45], [0.84, 0.75]]) {
    bandPath(ctx, FACE, inner);
    ctx.fillStyle = ramp(ctx, -0.42, FACE_Y - 0.76, 0.42, FACE_Y + 0.76, [
      [0, white(light * part)], [0.42, white(light * part * 0.25)], [0.5, white(0)],
      [0.56, fade(look.edge, 0)], [1, fade(look.edge, 0.55 * part * strong)],
    ]);
    ctx.fill('evenodd');
  }
}

/** Light lying on the face: a curved sheen and one bright glint. */
function paintGloss(ctx, look) {
  onFace(ctx, () => {
    ctx.fillStyle = ramp(ctx, 0, FACE_Y - 0.75, 0, -0.12, [[0, white(look.shine * 0.6)], [1, white(look.shine * 0.14)]]);
    ctx.beginPath();
    ctx.moveTo(-1, -1);
    ctx.lineTo(-1, -0.2);
    ctx.quadraticCurveTo(-0.2, -0.42, 1, -0.36);
    ctx.lineTo(1, -1);
    ctx.fill();
  }, 0.79);
  ctx.strokeStyle = white(Math.min(1, look.shine * 1.05));
  ctx.lineWidth = 0.062;
  ctx.beginPath();
  ctx.moveTo(-0.735, FACE_Y - 0.2);
  ctx.lineTo(-0.56, FACE_Y - 0.505);
  ctx.stroke();
  dot(ctx, -0.485, FACE_Y - 0.632, 0.034, 0.034, ctx.strokeStyle);
}

/**
 * One blank tile. `under` paints on the face below the sheen and `over` above
 * it; `face` and `wall` replace the plain colours.
 */
function paintTile(ctx, look, { under, over, face, wall } = {}) {
  const h = (FACE * SQRT3) / 2;
  paintShadow(ctx);
  paintWall(ctx, look, wall);
  hexPath(ctx, 0, FACE_Y, FACE);
  ctx.fillStyle = face ?? ramp(ctx, 0, FACE_Y - h, 0, FACE_Y + h, [[0, look.top], [0.25, mix(look.top, look.bottom, 0.14)], [1, look.bottom]]);
  ctx.fill();
  ctx.fillStyle = pool(ctx, -0.42, FACE_Y - 0.5, 1.15, [[0, white(look.shine * 0.4)], [1, white(0)]]);
  ctx.fill();
  if (under) onFace(ctx, under);
  paintBevel(ctx, look);
  if (look.trim) {
    hexPath(ctx, 0, FACE_Y, 0.79);
    ctx.lineWidth = 0.035;
    ctx.strokeStyle = ramp(ctx, -0.4, -0.8, 0.4, 0.7, [[0, mix(look.trim, '#ffffff', 0.6)], [0.5, look.trim], [1, fade(look.trim, 0.55)]]);
    ctx.stroke();
  }
  paintGloss(ctx, look);
  if (over) onFace(ctx, over);
}

/** Honey running down from the top edge of a honey tile. */
function paintDrips(ctx) {
  const top = FACE_Y - (FACE * SQRT3) / 2;
  const flow = (grow) => {
    let x = -0.74;
    ctx.beginPath();
    ctx.moveTo(-1, top - 0.1);
    ctx.lineTo(-1, top + 0.3);
    ctx.lineTo(x, top + 0.08);
    for (const [width, drop] of [[0.3, 0.36], [0.24, 0.14], [0.3, 0.25], [0.26, 0.11], [0.38, 0.42]]) {
      ctx.bezierCurveTo(x, top + (drop + grow) * 1.5, x + width, top + (drop + grow) * 1.5, x + width, top + 0.08);
      x += width;
    }
    ctx.lineTo(1, top - 0.1);
    ctx.closePath();
  };
  ctx.fillStyle = 'rgba(140, 60, 0, .3)';
  flow(0.035);
  ctx.fill();
  ctx.fillStyle = ramp(ctx, 0, top, 0, top + 0.5, [[0, '#b85400'], [0.6, '#e88000'], [1, '#ffa826']]);
  flow(0);
  ctx.fill();
  for (const [x, y, size] of [[-0.63, 0.2, 0.09], [-0.08, 0.11, 0.055], [0.5, 0.2, 0.11]]) dot(ctx, x, top + y, 0.032, size, 'rgba(255,240,190,.9)');
}

/** What each kind of tile has on its face, below the sheen. */
const FACES = {
  bomb(ctx) {
    ctx.fillStyle = pool(ctx, 0.25, 0.85, 1.05, [[0, 'rgba(255,120,40,.8)'], [0.5, 'rgba(255,90,50,.28)'], [1, 'rgba(255,90,50,0)']]);
    ctx.fillRect(-1, -1, 2, 2);
    for (const [x, y, size] of [[-0.5, 0.44, 0.028], [-0.2, 0.58, 0.036], [0.02, 0.44, 0.02], [-0.64, 0.12, 0.018], [0.63, -0.08, 0.026], [0.5, -0.38, 0.018]]) dot(ctx, x, y, size, size, '#ffc36b');
  },
  bolt(ctx) {
    ctx.fillStyle = pool(ctx, 0, 0.1, 0.95, [[0, 'rgba(140,235,255,.0)'], [0.6, 'rgba(140,235,255,.05)'], [1, 'rgba(140,235,255,.45)']]);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.strokeStyle = 'rgba(190,245,255,.5)';
    ctx.lineWidth = 0.035;
    for (const line of [[[-0.9, 0.02], [-0.66, 0.1], [-0.7, 0.24], [-0.44, 0.36], [-0.46, 0.5], [-0.24, 0.72]], [[0.36, -0.9], [0.44, -0.66], [0.6, -0.6], [0.58, -0.4], [0.9, -0.2]]]) {
      ctx.beginPath();
      for (const [x, y] of line) ctx.lineTo(x, y);
      ctx.stroke();
    }
  },
  queen(ctx) {
    ctx.fillStyle = pool(ctx, 0, -0.05, 0.85, [[0, 'rgba(255,225,255,.75)'], [0.5, 'rgba(255,190,255,.25)'], [1, 'rgba(255,190,255,0)']]);
    ctx.fillRect(-1, -1, 2, 2);
  },
  gold(ctx) {
    // Broad bands of light, as on a polished bar.
    ctx.fillStyle = ramp(ctx, -0.75, -0.6, 0.75, 0.45, [
      [0, 'rgba(255,190,20,0)'], [0.3, 'rgba(240,160,0,.42)'], [0.42, white(0)], [0.43, white(0.75)],
      [0.55, white(0.6)], [0.56, white(0)], [0.62, white(0)], [0.63, white(0.6)], [0.67, white(0.6)], [0.68, white(0)], [1, 'rgba(225,130,0,.5)'],
    ]);
    ctx.fillRect(-1, -1, 2, 2);
  },
  hidden(ctx) {
    for (const [x, y, size, turn] of [[-0.55, 0.32, 0.3, -0.3], [0.56, 0.24, 0.26, 0.3], [0.5, -0.42, 0.24, 0.2], [-0.02, 0.64, 0.2, 0], [-0.6, -0.2, 0.2, -0.15]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.fillStyle = 'rgba(80,50,150,.2)';
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('?', 0, size * 0.35);
      ctx.restore();
    }
  },
};

/** The rim-to-rim rainbow of a wild card. */
function rainbowTile(ctx, look) {
  const wheel = ctx.createConicGradient(-Math.PI * 0.75, 0, FACE_Y);
  RAINBOW.concat(RAINBOW[0]).forEach((color, i) => wheel.addColorStop(i / RAINBOW.length, color));
  const wall = ramp(ctx, -WALL, 0, WALL, 0, ['#2a86b8', '#4a9a24', '#c09000', '#c96a10', '#b83a3a'].map((c, i) => [i / 4, c]));
  paintTile(ctx, look, { face: wheel, wall, under: () => {
    ctx.fillStyle = pool(ctx, 0, FACE_Y, 0.8, [[0, white(0.85)], [0.55, white(0.35)], [1, white(0)]]);
    ctx.fillRect(-1, -1, 2, 2);
  } });
}

/** The star that stands for any letter. */
function paintWild(ctx) {
  const y = FACE_Y + 0.03;
  ctx.fillStyle = 'rgba(74,30,10,.25)';
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 0.22;
  starPath(ctx, 0, y + 0.06, 0.5, 0.25, 5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = DARK;
  starPath(ctx, 0, y, 0.5, 0.25, 5);
  ctx.stroke();
  ctx.fillStyle = ramp(ctx, -0.2, y - 0.5, 0.2, y + 0.45, [[0, '#ffffff'], [0.5, '#fff6cf'], [1, '#ffd34d']]);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 0.1;
  ctx.fill();
  ctx.stroke();
  twinkle(ctx, 0.58, FACE_Y - 0.4, 0.17);
  twinkle(ctx, -0.6, FACE_Y + 0.34, 0.13);
}

/** A chunky boulder that fills the cell. */
function paintRock(ctx) {
  const look = STYLES.rock;
  const shape = [[-0.93, -0.02], [-0.74, -0.52], [-0.4, -0.84], [0.2, -0.88], [0.62, -0.66], [0.9, -0.1], [0.86, 0.3], [0.52, 0.84], [-0.1, 0.89], [-0.56, 0.8], [-0.88, 0.34]];
  const facet = (points, color) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  paintShadow(ctx, -0.02);
  polyPath(ctx, shape, 0.16);
  ctx.fillStyle = look.edge;
  ctx.fill();
  ctx.save();
  ctx.clip();
  facet([[-0.93, -0.02], [-0.74, -0.52], [-0.5, -0.36], [-0.56, 0.18], [-0.88, 0.3]], '#b3a493');
  facet([[-0.74, -0.52], [-0.4, -0.86], [0.2, -0.9], [0.16, -0.62], [-0.5, -0.36]], '#e6dbcb');
  facet([[0.2, -0.9], [0.62, -0.68], [0.9, -0.1], [0.56, -0.08], [0.16, -0.62]], '#b7a897');
  facet([[-0.5, -0.36], [0.16, -0.62], [0.56, -0.08], [0.44, 0.42], [-0.16, 0.56], [-0.56, 0.18]], '#c4b6a5');
  facet([[0.9, -0.1], [0.88, 0.28], [0.44, 0.42], [0.56, -0.08]], '#857566');
  facet([[-0.88, 0.3], [-0.56, 0.18], [-0.16, 0.56], [-0.2, 0.74], [-0.56, 0.68]], '#8d7d6e');
  facet([[-0.16, 0.56], [0.44, 0.42], [0.88, 0.28], [0.54, 0.72], [-0.1, 0.76]], '#6f6054');
  ctx.fillStyle = pool(ctx, -0.4, -0.5, 1.2, [[0, 'rgba(255,246,228,.5)'], [0.6, 'rgba(255,246,228,0)'], [1, 'rgba(40,22,14,.35)']]);
  ctx.fillRect(-1, -1, 2, 2);
  for (const [dx, dy, color] of [[0.025, 0.03, 'rgba(255,248,232,.75)'], [0, 0, '#3d3029']]) { // the crack
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of [[0.3, -0.9], [0.17, -0.56], [0.33, -0.33], [0.06, -0.04], [0.2, 0.16], [-0.04, 0.46], [0.09, 0.14], [-0.09, -0.04], [0.17, -0.31], [0.02, -0.55], [0.14, -0.9]]) ctx.lineTo(x + dx, y + dy);
    ctx.fill();
    ctx.beginPath();
    for (const [x, y] of [[-0.05, -0.08], [-0.24, -0.02], [-0.36, 0.14], [-0.21, 0.04], [-0.03, 0.02]]) ctx.lineTo(x + dx, y + dy);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = white(0.65);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.64, -0.46);
  ctx.lineTo(-0.38, -0.7);
  ctx.stroke();
  for (const [x, y, s] of [[-0.3, -0.24, 0.045], [-0.42, -0.06, 0.03], [0.38, 0.14, 0.04], [0.3, 0.28, 0.025]]) {
    dot(ctx, x, y, s * 1.2, s, 'rgba(70,55,45,.5)');
  }
}

/** A blob of slime, a bit grumpy at being disturbed. */
function paintGoo(ctx) {
  const look = STYLES.goo;
  const blob = (dy = 0) => {
    ctx.beginPath();
    ctx.moveTo(-0.9, 0.08 + dy);
    ctx.bezierCurveTo(-0.98, -0.42, -0.66, -0.52, -0.56, -0.68);
    ctx.bezierCurveTo(-0.42, -0.98, -0.1, -0.8, 0.02, -0.84);
    ctx.bezierCurveTo(0.24, -0.94, 0.52, -0.92, 0.6, -0.62);
    ctx.bezierCurveTo(0.68, -0.44, 0.98, -0.36, 0.91, 0.1 + dy);
    ctx.bezierCurveTo(0.9, 0.4 + dy, 0.72, 0.42 + dy, 0.66, 0.62 + dy);
    ctx.bezierCurveTo(0.58, 0.9 + dy, 0.36, 0.86 + dy, 0.28, 0.76 + dy);
    ctx.bezierCurveTo(0.12, 0.66 + dy, 0.02, 0.88 + dy, -0.16, 0.86 + dy);
    ctx.bezierCurveTo(-0.32, 0.84 + dy, -0.34, 0.74 + dy, -0.46, 0.74 + dy);
    ctx.bezierCurveTo(-0.76, 0.76 + dy, -0.84, 0.42 + dy, -0.9, 0.08 + dy);
    ctx.closePath();
  };
  paintShadow(ctx, -0.03);
  blob(0.05);
  ctx.fillStyle = ramp(ctx, 0, 0, 0, 0.9, [[0, look.edge], [1, mix(look.edge, '#0a2000', 0.45)]]);
  ctx.fill();
  blob(-0.05);
  ctx.fillStyle = ramp(ctx, -0.2, -0.85, 0.15, 0.8, [[0, '#d6f75c'], [0.45, '#8ed32c'], [1, '#43971a']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 0.16;
  ctx.strokeStyle = ramp(ctx, -0.5, -0.8, 0.5, 0.8, [[0, 'rgba(250,255,190,.85)'], [0.45, 'rgba(250,255,190,0)'], [0.55, 'rgba(20,80,0,0)'], [1, 'rgba(20,80,0,.5)']]);
  blob(-0.05);
  ctx.stroke();
  ctx.restore();
  for (const [x, y, s] of [[0.56, 0.34, 0.13], [-0.56, 0.4, 0.09], [0.33, 0.55, 0.06], [0.62, -0.22, 0.07]]) { // bubbles
    dot(ctx, x, y, s, s, 'rgba(225,255,140,.45)');
    ctx.strokeStyle = 'rgba(40,110,10,.45)';
    ctx.lineWidth = 0.022;
    ctx.stroke();
    dot(ctx, x - s * 0.35, y - s * 0.35, s * 0.3, s * 0.3, white(0.95));
  }
  dot(ctx, -0.6, -0.42, 0.07, 0.17, white(0.9), 0.62);
  dot(ctx, -0.42, -0.68, 0.045, 0.045, white(0.9));
  for (const [x, s] of [[-0.23, 0.2], [0.2, 0.22]]) { // eyes
    dot(ctx, x, -0.14, s + 0.035, s + 0.035, '#2b6a10');
    dot(ctx, x, -0.14, s, s, '#fbfff0');
    dot(ctx, x + 0.035, -0.1, s * 0.5, s * 0.56, '#1c3a0a');
    dot(ctx, x, -0.16, s * 0.18, s * 0.18, '#fff');
  }
  ctx.strokeStyle = '#1f5209';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-0.18, 0.26);
  ctx.quadraticCurveTo(-0.07, 0.19, 0.01, 0.26);
  ctx.quadraticCurveTo(0.09, 0.33, 0.2, 0.24);
  ctx.stroke();
}

/** A baby bee tucked up in its cell. */
function paintBaby(ctx) {
  paintTile(ctx, STYLES.baby);
  hexPath(ctx, 0, FACE_Y, 0.75);
  ctx.fillStyle = '#fff6fa';
  ctx.fill();
  hexPath(ctx, 0, FACE_Y - 0.01, 0.7);
  ctx.fillStyle = ramp(ctx, 0, -0.7, 0, 0.55, [[0, '#7c3a12'], [0.35, '#b8661c'], [1, '#eda53a']]);
  ctx.fill();
  onFace(ctx, () => {
    ctx.strokeStyle = 'rgba(60,20,0,.4)';
    ctx.lineWidth = 0.1;
    hexPath(ctx, 0, FACE_Y + 0.02, 0.74);
    ctx.stroke();
  }, 0.7);
  ctx.strokeStyle = DARK; // feelers, curled
  ctx.lineWidth = 0.05;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 0.13, -0.46);
    ctx.quadraticCurveTo(side * 0.17, -0.65, side * 0.3, -0.61);
    ctx.stroke();
    dot(ctx, side * 0.32, -0.59, 0.065, 0.065, DARK);
    dot(ctx, side * 0.32 - 0.015, -0.61, 0.024, 0.024, '#c98a4a');
  }
  dot(ctx, 0, -0.15, 0.465, 0.405, DARK);
  dot(ctx, 0, -0.15, 0.425, 0.365, pool(ctx, -0.14, -0.3, 0.64, [[0, '#fff3b0'], [0.5, '#ffdb5c'], [1, '#ffb42a']]));
  dot(ctx, -0.17, -0.38, 0.12, 0.05, white(0.75), -0.35);
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 0.052;
  for (const side of [-1, 1]) {
    ctx.beginPath(); // eyes shut
    ctx.arc(side * 0.19, -0.18, 0.09, 0.25, Math.PI - 0.25);
    ctx.stroke();
    dot(ctx, side * 0.29, -0.03, 0.085, 0.056, 'rgba(255,105,120,.65)');
  }
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.arc(0, -0.05, 0.075, 0.2, Math.PI - 0.2);
  ctx.stroke();
  onFace(ctx, () => { // a blanket, drawn up to the chin
    const edge = (y) => { ctx.moveTo(-0.8, y - 0.05); ctx.quadraticCurveTo(-0.3, y + 0.03, 0, y + 0.02); ctx.quadraticCurveTo(0.3, y + 0.03, 0.8, y - 0.05); };
    ctx.beginPath();
    edge(0.13);
    ctx.lineTo(0.8, 0.9);
    ctx.lineTo(-0.8, 0.9);
    ctx.fillStyle = ramp(ctx, 0, 0.15, 0, 0.55, [[0, '#9be0ff'], [1, '#3f9be6']]);
    ctx.fill();
    for (const [x, y, size] of [[-0.3, 0.38, 0.085], [0.02, 0.44, 0.095], [0.32, 0.37, 0.08]]) star(ctx, x, y, size, size * 0.45, 5, '#fff7c4');
    for (const [width, color] of [[0.16, '#4f93c4'], [0.115, '#f6fcff']]) { // its turned-down hem
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      edge(0.17);
      ctx.stroke();
    }
  }, 0.7);
}

/** A little enamel button in the corner, for a power's icon. */
function paintBadge(ctx, x, y, size, look, icon) {
  within(ctx, x, y, size, () => {
    dot(ctx, 0.02, 0.14, 1.08, 1.08, 'rgba(40,15,0,.35)');
    dot(ctx, 0, 0, 1.08, 1.08, mix(look.edge, '#1a0a00', 0.15));
    dot(ctx, 0, -0.03, 0.95, 0.95, ramp(ctx, 0, -1, 0, 1, [[0, '#ffffff'], [1, '#ffe3a0']]));
    ctx.save();
    ctx.scale(0.8, 0.8);
    icon(ctx);
    ctx.restore();
  });
}

// ----------------------------------------------------------------- letters

/** A letter pressed into the tile: a hairline of light catches its lower edge. */
function paintLetter(ctx, text, x, y, size, color, edge) {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Sit every letter on the same line, centred on the height of a capital.
  const cap = ctx.measureText('H').actualBoundingBoxAscent || size * 0.7;
  const line = y + cap / 2;
  if (edge) { // pale letters are cut out in a darker shade instead
    ctx.lineJoin = 'round';
    ctx.strokeStyle = edge;
    ctx.fillStyle = edge;
    ctx.lineWidth = size * 0.1;
    ctx.strokeText(text, x, line + size * 0.02);
    ctx.fillText(text, x, line + size * 0.05);
  } else {
    ctx.fillStyle = white(0.8);
    ctx.fillText(text, x, line + size * 0.032);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, line);
}

/** The largest size, up to `most`, at which the text is no wider than `room`. */
function fitText(ctx, text, most, room) {
  ctx.font = `700 ${most}px ${FONT}`;
  const { width } = ctx.measureText(text);
  return width > room ? (most * room) / width : most;
}

/** 'a' is shown as 'A', 'qu' as 'Qu', 'ing' as 'Ing'. */
export const letterLabel = (ch) => ch.charAt(0).toUpperCase() + ch.slice(1);

// ----------------------------------------------------------------- overlays

/** Ice over whatever is in the cell. The middle stays clear enough to read. */
function paintFrost(ctx) {
  slabPath(ctx, WALL + 0.02, FACE_Y - 0.01, WALL_Y);
  ctx.fillStyle = pool(ctx, 0, FACE_Y, 1, [[0, 'rgba(200,238,255,.04)'], [0.45, 'rgba(190,232,255,.14)'], [0.85, 'rgba(150,212,248,.7)'], [1, 'rgba(120,196,242,.8)']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  bandPath(ctx, 1.1, 0.77);
  ctx.fillStyle = ramp(ctx, -0.5, -0.8, 0.5, 0.8, [[0, 'rgba(248,253,255,.92)'], [0.5, 'rgba(190,232,252,.72)'], [1, 'rgba(110,188,238,.85)']]);
  ctx.fill('evenodd');
  // Crystals growing in from the corners.
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(0, FACE_Y);
    ctx.rotate((i * Math.PI) / 3);
    const deep = [0.6, 0.62, 0.56, 0.6, 0.58, 0.64][i];
    for (const [tip, wide, color] of [[deep, 0.3, 'rgba(205,238,255,.75)'], [deep + 0.11, 0.16, 'rgba(255,255,255,.85)']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(tip, 0.03);
      ctx.lineTo(0.8, -wide);
      ctx.lineTo(1, -wide);
      ctx.lineTo(1, wide);
      ctx.lineTo(0.76, wide * 0.8);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.strokeStyle = white(0.9); // cracks, kept to the edges
  ctx.lineWidth = 0.028;
  for (const line of [[[0.86, -0.3], [0.62, -0.34], [0.5, -0.5], [0.3, -0.52]], [[0.62, -0.34], [0.56, -0.2]], [[-0.7, 0.4], [-0.5, 0.34], [-0.44, 0.5], [-0.22, 0.53]], [[-0.5, 0.34], [-0.58, 0.16]]]) {
    ctx.beginPath();
    for (const [x, y] of line) ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.restore();
  slabPath(ctx, WALL + 0.01, FACE_Y - 0.01, WALL_Y);
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = ramp(ctx, -0.5, -0.9, 0.5, 0.9, [[0, '#ffffff'], [0.55, '#bfe8fc'], [1, '#4f9fd8']]);
  ctx.stroke();
  // Snow along the top.
  const top = FACE_Y - 0.8;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-0.6, top + 0.16);
  ctx.bezierCurveTo(-0.66, top - 0.02, -0.5, top - 0.1, -0.36, top - 0.07);
  ctx.bezierCurveTo(-0.2, top - 0.16, 0.02, top - 0.14, 0.12, top - 0.07);
  ctx.bezierCurveTo(0.26, top - 0.13, 0.52, top - 0.1, 0.58, top + 0.08);
  ctx.bezierCurveTo(0.58, top + 0.2, 0.42, top + 0.18, 0.38, top + 0.1);
  ctx.bezierCurveTo(0.32, top + 0.2, 0.16, top + 0.2, 0.1, top + 0.12);
  ctx.bezierCurveTo(0, top + 0.28, -0.18, top + 0.26, -0.22, top + 0.12);
  ctx.bezierCurveTo(-0.3, top + 0.18, -0.38, top + 0.16, -0.42, top + 0.14);
  ctx.bezierCurveTo(-0.46, top + 0.3, -0.58, top + 0.28, -0.6, top + 0.16);
  ctx.fill();
  twinkle(ctx, -0.6, FACE_Y - 0.26, 0.15);
  twinkle(ctx, 0.56, 0.36, 0.12);
}

/** Honey round the edge of a cell that has to be cleared. */
function paintWax(ctx, layers) {
  const glow = ctx.getTransform().a;
  ctx.save(); // a warm glow
  ctx.shadowColor = '#ffc22e';
  ctx.shadowBlur = glow * 0.16;
  ctx.strokeStyle = '#ffb31a';
  ctx.lineWidth = 0.14;
  hexPath(ctx, 0, 0, 0.95);
  ctx.stroke();
  ctx.restore();
  const rim = (width, color, y = 0, size = 0.95) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    hexPath(ctx, 0, y, size);
    ctx.stroke();
  };
  // Every further layer is another ring of honey further in, and the letter shines through more of it.
  for (let i = layers - 1; i > 0; i--) {
    hexPath(ctx, 0, 0, 0.95);
    ctx.fillStyle = 'rgba(255, 160, 10, .2)';
    ctx.fill();
    rim(0.17, '#8a4300', 0, 0.95 - i * 0.15);
    rim(0.11, '#ffb520', 0, 0.95 - i * 0.15);
    rim(0.03, 'rgba(255,252,220,.8)', -0.02, 0.95 - i * 0.15);
  }
  const h = (0.95 * SQRT3) / 2;
  const drips = [[-0.36, -h, 0.09, 0.2], [-0.12, -h, 0.065, 0.1], [0.34, -h, 0.085, 0.17], [-0.3, h, 0.075, 0.13], [0.06, h, 0.095, 0.2], [0.36, h, 0.06, 0.09], [-0.72, -0.4, 0.07, 0.13], [0.75, -0.34, 0.07, 0.16]];
  const run = (grow, color) => {
    ctx.strokeStyle = color;
    for (const [x, y, size, drop] of drips) {
      ctx.lineWidth = (size + grow) * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + drop);
      ctx.stroke();
    }
  };
  rim(0.23, '#8a4300');
  run(0.03, '#8a4300');
  const amber = ramp(ctx, -0.5, -0.9, 0.5, 0.9, [[0, '#ffe169'], [0.5, '#ffb520'], [1, '#f28c00']]);
  rim(0.17, amber);
  run(0, amber);
  ctx.setLineDash([0.5, 0.16, 0.12, 0.2]); // light broken up along the honey
  rim(0.045, 'rgba(255,252,220,.95)', -0.025);
  ctx.setLineDash([]);
  for (const [x, y, size, drop] of drips) dot(ctx, x - size * 0.3, y + drop * 0.85, size * 0.26, size * 0.5, 'rgba(255,252,225,.95)');
}

// ------------------------------------------------------------------ sprites

export class SpriteSheet {
  /** @param {number} r hexagon radius in CSS pixels */
  constructor(r, scale) {
    this.r = r;
    this.scale = scale;
    this.pad = r * 0.3;
    this.width = 2 * r + this.pad * 2;
    this.height = SQRT3 * r + this.pad * 2;
    this.cache = new Map();
  }

  #sprite(key, paint) {
    let sprite = this.cache.get(key);
    if (!sprite) {
      const { canvas, ctx } = newCanvas(this.width, this.height, this.scale);
      paint(ctx, this.width / 2, this.height / 2, this.r);
      this.cache.set(key, (sprite = canvas));
    }
    return sprite;
  }

  /**
   * A whole tile: `style` is a key of STYLES, `power` one of ICONS or null.
   * `ch` is a letter, a few letters ('qu', 'ing'), '*' for a wild card or ''.
   * `turn` lays the letter on its side: the number of quarter turns.
   */
  tile(ch, style, power, turn = 0) {
    if (style === 'rock' || style === 'goo' || style === 'baby' || style === 'hidden') ch = ''; // no letter shows
    if (!ch || ch === '*' || power === 'queen') turn = 0;
    return this.#sprite(`${ch}|${style}|${power}|${turn}`, (ctx, cx, cy, r) => {
      const look = STYLES[style];
      const unit = (paint) => within(ctx, cx, cy, r, paint);
      if (style === 'rock') return unit(paintRock);
      if (style === 'goo') return unit(paintGoo);
      if (style === 'baby') return unit(paintBaby);
      const wild = ch === '*' || style === 'joker';
      unit(() => {
        if (style === 'joker') rainbowTile(ctx, look);
        else paintTile(ctx, look, { under: FACES[style] && (() => FACES[style](ctx)), over: style === 'honey' && (() => paintDrips(ctx)) });
      });
      if (power === 'queen') {
        within(ctx, cx, cy + r * (FACE_Y + 0.04), r * 0.54, ICONS.queen);
        return;
      }
      if (wild) unit(paintWild);
      else if (style === 'hidden') paintLetter(ctx, '?', cx, cy + r * FACE_Y, r * 1.12, '#fdf9ff', '#7a63b8');
      else if (ch) this.#letter(ctx, letterLabel(ch), cx, cy, look, power || style === 'fickle', turn);
      const low = letterLabel(ch).length > 1 ? 0.41 : 0.34; // clear of a second letter
      if (power) unit(() => paintBadge(ctx, 0.46, low, 0.29, look, ICONS[power]));
      if (style === 'fickle') unit(() => paintBadge(ctx, 0.46, low, 0.25, look, () => paintArrows(ctx, '#14707a')));
      if (style === 'gold') unit(() => { twinkle(ctx, 0.62, FACE_Y - 0.34, 0.24); twinkle(ctx, -0.6, FACE_Y + 0.32, 0.17); });
    });
  }

  #letter(ctx, text, cx, cy, look, beside, turn) {
    const { r } = this;
    const pale = look.ink === '#ffffff' ? look.edge : null;
    const long = text.length > 1;
    const size = fitText(ctx, text, r * (long ? 0.92 : beside ? 1.02 : 1.1), r * (long ? (beside ? 1.08 : 1.3) : 1.2));
    const x = beside ? (long ? -0.1 : -0.17) : 0;
    const y = FACE_Y + (beside && long ? -0.13 : 0.01);
    ctx.save();
    ctx.translate(cx + r * x, cy + r * y);
    ctx.rotate((turn * Math.PI) / 2);
    paintLetter(ctx, text, 0, 0, size, look.ink, pale);
    if (turn && 'MNWZ'.includes(text)) { // which way up is it?
      ctx.fillStyle = look.ink;
      ctx.fillRect(size * -0.3, size * 0.42, size * 0.6, size * 0.09);
    }
    ctx.restore();
  }

  /** Ice, to stamp over a frozen tile. */
  frost() {
    return this.#sprite('frost', (ctx, cx, cy, r) => within(ctx, cx, cy, r, paintFrost));
  }

  /** A honey rim, to stamp over a cell that has to be cleared, full or empty. */
  wax(layers = 1) {
    return this.#sprite(`wax|${layers}`, (ctx, cx, cy, r) => within(ctx, cx, cy, r, () => paintWax(ctx, layers)));
  }

  /** A soft halo to pulse behind a charged or selected tile. */
  glow(color) {
    return this.#sprite(`glow|${color}`, (ctx, cx, cy, r) => {
      ctx.shadowColor = color;
      ctx.shadowBlur = r * 0.3 * this.scale;
      ctx.fillStyle = color;
      hexPath(ctx, cx, cy, r * 0.98);
      ctx.fill();
      ctx.fill();
    });
  }

  /** An outline that marks a charged tile as part of the word. */
  ring(color) {
    return this.#sprite(`ring|${color}`, (ctx, cx, cy, r) => {
      ctx.strokeStyle = 'rgba(60,25,0,.35)';
      ctx.lineWidth = r * 0.17;
      hexPath(ctx, cx, cy + r * FACE_Y, r * 0.88);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 0.12;
      ctx.stroke();
    });
  }

  /** `kind` is one of BEES. */
  bee(kind = 'worker') {
    return this.#sprite(`bee|${kind}`, (ctx, cx, cy, r) => paintBee(ctx, cx, cy, r * 0.95, kind));
  }
}

// -------------------------------------------------------------------- comb

const COMB = { rim: '#e29a34', edge: '#b8701c', top: '#7d430e', bottom: '#a9641c' };

/**
 * The empty honeycomb behind the letters, as one picture. `closed` goes
 * alongside `centres`: true for a cell that is sealed and cannot be used.
 * Here and there a cell has a little honey left in it, unless it is `dry`.
 */
export function paintComb(centres, r, width, height, scale, { colors, closed, dry } = {}) {
  const { canvas, ctx } = newCanvas(width, height, scale);
  const { rim, edge, top, bottom } = { ...COMB, ...colors };
  const light = mix(rim, '#fff3cf', 0.6);
  const dark = mix(edge, '#1a0a00', 0.35);
  const slab = (y, size, color) => { // every cell in one path, so that they join up
    ctx.beginPath();
    for (const [cx, cy] of centres) addHex(ctx, cx, cy + y * r, size * r);
    ctx.fillStyle = color;
    ctx.fill();
  };

  // The slab of wax, from its shadow up to its lit top.
  slab(0.26, 1.13, 'rgba(50, 24, 0, .14)');
  slab(0.2, 1.13, 'rgba(50, 24, 0, .22)');
  slab(0.12, 1.13, dark);
  slab(0.06, 1.13, edge);
  slab(-0.03, 1.13, light);
  slab(0.005, 1.115, rim);
  ctx.beginPath(); // where three walls meet the wax stands a little proud
  for (const [cx, cy] of centres) {
    for (let i = 0; i < 6; i++) {
      const x = cx + r * Math.cos((i * Math.PI) / 3);
      const y = cy + r * (Math.sin((i * Math.PI) / 3) - 0.015);
      ctx.moveTo(x + r * 0.06, y);
      ctx.ellipse(x, y, r * 0.06, r * 0.05, 0, 0, TAU);
    }
  }
  ctx.fillStyle = fade(light, 0.8);
  ctx.fill();

  centres.forEach(([x, y], i) => within(ctx, x, y, r, () => {
    if (closed?.[i]) paintCap(ctx, rim, edge, light);
    else paintCell(ctx, top, bottom, light, !dry && glints([x, y], r));
  }));
  return canvas;
}

/** Whether a cell has honey left in it: the same ones each time it is painted. */
function glints([x, y], r) {
  const n = Math.sin(Math.round((x / r) * 2) * 12.99 + Math.round((y / r) * 2) * 78.23) * 43758.5;
  return n - Math.floor(n) < 0.2;
}

function paintCell(ctx, top, bottom, light, honey) {
  hexPath(ctx, 0, 0.035, 0.945); // the lit lower lip
  ctx.fillStyle = ramp(ctx, 0, -0.2, 0, 0.85, [[0, fade(light, 0)], [1, light]]);
  ctx.fill();
  hexPath(ctx, 0, 0, 0.93);
  ctx.fillStyle = ramp(ctx, 0, -0.8, 0, 0.8, [[0, mix(top, '#1a0800', 0.25)], [0.3, top], [1, bottom]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The floor of the cell, further back and catching less light.
  hexPath(ctx, 0.02, 0.09, 0.7);
  ctx.fillStyle = ramp(ctx, 0, -0.6, 0, 0.7, [[0, mix(top, '#1a0800', 0.42)], [1, mix(bottom, top, 0.55)]]);
  ctx.fill();
  if (honey) {
    ctx.beginPath();
    ctx.moveTo(-1, 0.42);
    ctx.quadraticCurveTo(-0.3, 0.3, 0.1, 0.42);
    ctx.quadraticCurveTo(0.5, 0.52, 1, 0.36);
    ctx.lineTo(1, 1);
    ctx.lineTo(-1, 1);
    ctx.fillStyle = ramp(ctx, 0, 0.35, 0, 0.82, [[0, 'rgba(255,186,40,.95)'], [1, 'rgba(226,120,0,.9)']]);
    ctx.fill();
    dot(ctx, -0.3, 0.46, 0.13, 0.035, 'rgba(255,246,200,.9)', -0.12);
    dot(ctx, -0.09, 0.47, 0.03, 0.025, 'rgba(255,246,200,.9)');
  }
  for (const [width, alpha] of [[0.34, 0.16], [0.2, 0.2], [0.09, 0.22]]) { // shade under the upper edge
    ctx.strokeStyle = `rgba(30, 10, 0, ${alpha})`;
    ctx.lineWidth = width;
    hexPath(ctx, 0, 0.06, 0.97);
    ctx.stroke();
  }
  ctx.restore();
}

/** A lid of wax over a cell. */
function paintCap(ctx, rim, edge, light) {
  hexPath(ctx, 0, 0.02, 0.95);
  ctx.fillStyle = mix(edge, '#1a0a00', 0.2);
  ctx.fill();
  hexPath(ctx, 0, -0.03, 0.9);
  ctx.fillStyle = pool(ctx, -0.3, -0.45, 1.5, [[0, mix(light, '#ffffff', 0.35)], [0.4, mix(rim, light, 0.55)], [1, mix(rim, edge, 0.5)]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (const [dy, color] of [[0.045, fade(mix(light, '#ffffff', 0.3), 0.95)], [0, mix(edge, '#1a0a00', 0.25)]]) { // pressed shut, corner to corner
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    for (const turn of [0.62, Math.PI - 0.62]) {
      ctx.moveTo(-0.5 * Math.cos(turn), -0.03 + dy - 0.5 * Math.sin(turn));
      ctx.lineTo(0.5 * Math.cos(turn), -0.03 + dy + 0.5 * Math.sin(turn));
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = white(0.6);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.72, -0.14);
  ctx.lineTo(-0.46, -0.6);
  ctx.stroke();
}

// --------------------------------------------------------------------- bee

export const BEES = ['worker', 'sleepy', 'speedy', 'helper', 'wasp'];

/** A bee facing right, without wings (those are drawn live so they can beat). */
export function paintBee(ctx, cx, cy, size, kind = 'worker') {
  within(ctx, cx, cy, size, () => {
    if (kind === 'wasp') paintWasp(ctx);
    else paintHoneybee(ctx, kind);
  });
}

function outlined(ctx, path, fill, width = 0.055) {
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  path();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = width;
  ctx.stroke();
}

function paintFeelers(ctx, lean = 0) {
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 0.055;
  ctx.beginPath();
  ctx.moveTo(0.34, -0.28);
  ctx.quadraticCurveTo(0.36, -0.5, 0.5 - lean, -0.54);
  ctx.moveTo(0.46, -0.26);
  ctx.quadraticCurveTo(0.56, -0.43, 0.7 - lean, -0.4);
  ctx.stroke();
  for (const [x, y] of [[0.515 - lean, -0.55], [0.715 - lean, -0.4]]) {
    dot(ctx, x, y, 0.062, 0.062, DARK);
    dot(ctx, x - 0.015, y - 0.02, 0.02, 0.02, '#b98348');
  }
}

function paintHoneybee(ctx, kind) {
  ctx.fillStyle = DARK; // stinger
  ctx.beginPath();
  ctx.moveTo(-0.5, -0.09);
  ctx.lineTo(-0.72, 0.02);
  ctx.lineTo(-0.5, 0.13);
  ctx.fill();
  ctx.strokeStyle = DARK; // feet
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  for (const x of [-0.24, -0.04, 0.15]) { ctx.moveTo(x, 0.3); ctx.lineTo(x - 0.04, 0.42); }
  ctx.stroke();

  const body = () => { ctx.beginPath(); ctx.ellipse(-0.08, 0, 0.5, 0.36, 0, 0, TAU); };
  body();
  ctx.fillStyle = ramp(ctx, 0, -0.36, 0, 0.36, [[0, '#ffec8a'], [0.5, '#ffc935'], [1, '#ff9f12']]);
  ctx.fill();
  ctx.save();
  body();
  ctx.clip();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 0.15;
  for (const x of [-0.42, -0.12]) { // stripes bend round the body
    ctx.beginPath();
    ctx.moveTo(x + 0.02, -0.42);
    ctx.quadraticCurveTo(x - 0.09, 0, x + 0.02, 0.42);
    ctx.stroke();
  }
  ctx.fillStyle = ramp(ctx, 0, 0.02, 0, 0.36, [[0, 'rgba(150,60,0,0)'], [1, 'rgba(150,60,0,.45)']]);
  ctx.fillRect(-0.7, 0, 1.3, 0.4);
  ctx.restore();
  dot(ctx, -0.14, -0.22, 0.26, 0.055, white(0.6), -0.05);
  body();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 0.055;
  ctx.stroke();

  if (kind === 'speedy') { // a scarf in the wind
    for (const [y, end] of [[0.12, 0.2], [0.06, -0.02]]) {
      outlined(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(0.14, y - 0.04);
        ctx.quadraticCurveTo(-0.04, y - 0.12, -0.16, end - 0.02);
        ctx.quadraticCurveTo(-0.24, end + 0.04, -0.34, end - 0.05);
        ctx.lineTo(-0.32, end + 0.09);
        ctx.quadraticCurveTo(-0.2, end + 0.17, -0.1, end + 0.1);
        ctx.quadraticCurveTo(0, y + 0.02, 0.16, y + 0.1);
        ctx.closePath();
      }, end > 0.1 ? '#d63a2c' : '#ff5f48', 0.04);
    }
    outlined(ctx, () => { ctx.beginPath(); ctx.arc(0.32, 0.01, 0.31, 0, TAU); }, '#ff5f48', 0.045);
  }
  if (kind !== 'sleepy') paintFeelers(ctx, kind === 'speedy' ? 0.12 : 0);
  outlined(ctx, () => { ctx.beginPath(); ctx.arc(0.36, -0.03, 0.29, 0, TAU); },
    pool(ctx, 0.28, -0.16, 0.5, [[0, '#fff0a0'], [0.5, '#ffd64a'], [1, '#ffaf24']]));
  dot(ctx, 0.26, 0.09, 0.07, 0.05, 'rgba(255,100,80,.6)'); // cheek
  if (kind !== 'speedy') dot(ctx, 0.26, -0.2, 0.09, 0.04, white(0.75), -0.5);
  ctx.strokeStyle = DARK; // smile
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  if (kind === 'sleepy') ctx.ellipse(0.49, 0.12, 0.035, 0.03, 0, 0, TAU);
  else ctx.arc(0.45, 0.05, 0.095, 0.1, 2);
  ctx.stroke();

  if (kind === 'speedy') paintGoggles(ctx);
  else paintEye(ctx, kind === 'sleepy');
  if (kind === 'sleepy') paintNightcap(ctx);
  if (kind === 'helper') paintHelperKit(ctx);
}

function paintEye(ctx, drowsy) {
  dot(ctx, 0.44, -0.08, 0.1, 0.135, '#2f1804');
  if (drowsy) { // a heavy lid over the upper half
    ctx.beginPath();
    ctx.ellipse(0.44, -0.07, 0.115, 0.125, 0, Math.PI - 0.1, TAU + 0.1);
    ctx.closePath();
    ctx.fillStyle = '#ffd95c';
    ctx.fill();
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 0.042;
    ctx.stroke();
    dot(ctx, 0.47, -0.015, 0.026, 0.022, '#fff');
    return;
  }
  dot(ctx, 0.475, -0.135, 0.044, 0.05, '#fff');
  dot(ctx, 0.41, -0.02, 0.022, 0.024, white(0.9));
}

function paintNightcap(ctx) {
  outlined(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(0.6, -0.25);
    ctx.quadraticCurveTo(0.5, -0.66, 0.14, -0.66);
    ctx.quadraticCurveTo(-0.12, -0.66, -0.16, -0.4);
    ctx.quadraticCurveTo(0, -0.46, 0.09, -0.16);
    ctx.closePath();
  }, ramp(ctx, 0, -0.66, 0, -0.16, [[0, '#8fc6ff'], [1, '#3f78dd']]), 0.05);
  for (const [x, y] of [[0.16, -0.5], [0.33, -0.38], [0.4, -0.52]]) star(ctx, x, y, 0.055, 0.025, 5, '#fff3b0');
  outlined(ctx, () => { // the turned-up brim
    ctx.beginPath();
    ctx.moveTo(0.08, -0.1);
    ctx.quadraticCurveTo(0.28, -0.31, 0.6, -0.2);
    ctx.quadraticCurveTo(0.68, -0.26, 0.61, -0.32);
    ctx.quadraticCurveTo(0.27, -0.44, 0.03, -0.2);
    ctx.quadraticCurveTo(0, -0.12, 0.08, -0.1);
  }, '#f6fbff', 0.045);
  outlined(ctx, () => { ctx.beginPath(); ctx.arc(-0.17, -0.34, 0.085, 0, TAU); }, '#ffffff', 0.045);
}

function paintGoggles(ctx) {
  ctx.strokeStyle = DARK; // the strap
  ctx.lineWidth = 0.13;
  const strap = () => { ctx.beginPath(); ctx.moveTo(0.09, -0.12); ctx.quadraticCurveTo(0.22, -0.16, 0.36, -0.1); ctx.stroke(); };
  strap();
  ctx.strokeStyle = '#b5482c';
  ctx.lineWidth = 0.065;
  strap();
  dot(ctx, 0.625, -0.1, 0.085, 0.145, DARK); // the far lens
  dot(ctx, 0.63, -0.1, 0.05, 0.105, '#a8e4fb');
  dot(ctx, 0.46, -0.09, 0.185, 0.185, DARK);
  dot(ctx, 0.46, -0.09, 0.155, 0.155, ramp(ctx, 0.36, -0.24, 0.56, 0.06, [[0, '#fff0b0'], [1, '#e08a12']]));
  dot(ctx, 0.465, -0.09, 0.118, 0.118, '#6b3a08');
  dot(ctx, 0.465, -0.09, 0.105, 0.105, ramp(ctx, 0.38, -0.2, 0.55, 0.02, [[0, '#d8f8ff'], [1, '#48b4ee']]));
  dot(ctx, 0.49, -0.08, 0.05, 0.068, '#2f1804');
  dot(ctx, 0.42, -0.14, 0.03, 0.045, white(0.95), 0.6);
}

function paintHelperKit(ctx) {
  outlined(ctx, () => { // headscarf
    ctx.beginPath();
    ctx.moveTo(0.58, -0.25);
    ctx.quadraticCurveTo(0.4, -0.42, 0.2, -0.33);
    ctx.quadraticCurveTo(0.06, -0.26, 0.07, -0.04);
    ctx.quadraticCurveTo(0.26, -0.22, 0.58, -0.25);
  }, ramp(ctx, 0, -0.4, 0, 0, [[0, '#a6ea62'], [1, '#4fa826']]), 0.045);
  for (const [y, turn] of [[-0.15, 0.5], [0, -0.35]]) { // its bow
    outlined(ctx, () => { ctx.beginPath(); ctx.ellipse(-0.02, y, 0.1, 0.055, turn, 0, TAU); }, '#8fdc4a', 0.04);
  }
  outlined(ctx, () => { ctx.beginPath(); ctx.arc(0.07, -0.08, 0.045, 0, TAU); }, '#5fb52e', 0.04);
  for (const [x, y] of [[0.2, -0.24], [0.36, -0.3]]) dot(ctx, x, y, 0.026, 0.026, '#f4ffe0');
  ctx.strokeStyle = DARK; // bucket: handle, tin, honey
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.ellipse(0.2, 0.44, 0.14, 0.17, 0, Math.PI, TAU);
  ctx.stroke();
  outlined(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(0.04, 0.44);
    ctx.lineTo(0.09, 0.7);
    ctx.quadraticCurveTo(0.2, 0.74, 0.31, 0.7);
    ctx.lineTo(0.36, 0.44);
    ctx.closePath();
  }, ramp(ctx, 0.04, 0, 0.36, 0, [[0, '#dff2ff'], [0.4, '#8fc8ee'], [1, '#4a86b8']]), 0.045);
  outlined(ctx, () => { ctx.beginPath(); ctx.ellipse(0.2, 0.44, 0.16, 0.05, 0, 0, TAU); }, '#ffb520', 0.04);
}

/** A thief: long, sharp and masked, and very pleased with itself. */
function paintWasp(ctx) {
  ctx.fillStyle = DARK; // a long stinger
  ctx.beginPath();
  ctx.moveTo(-0.56, -0.06);
  ctx.lineTo(-0.94, 0.12);
  ctx.lineTo(-0.52, 0.1);
  ctx.fill();
  ctx.strokeStyle = DARK; // dangling legs
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (const x of [-0.16, 0.02, 0.14]) { ctx.moveTo(x, 0.12); ctx.lineTo(x + 0.03, 0.3); ctx.lineTo(x - 0.06, 0.42); }
  ctx.stroke();

  const tail = () => {
    ctx.beginPath();
    ctx.moveTo(0.06, -0.02);
    ctx.bezierCurveTo(-0.08, -0.36, -0.44, -0.34, -0.72, 0.06);
    ctx.bezierCurveTo(-0.46, 0.3, -0.1, 0.28, 0.06, -0.02);
    ctx.closePath();
  };
  tail();
  ctx.fillStyle = ramp(ctx, 0, -0.3, 0, 0.26, [[0, '#fff58a'], [0.5, '#ffe01f'], [1, '#e8a800']]);
  ctx.fill();
  ctx.save();
  tail();
  ctx.clip();
  ctx.fillStyle = '#2a1626';
  for (const x of [-0.6, -0.36, -0.12]) { // jagged stripes
    ctx.beginPath();
    for (const [dx, y] of [[-0.04, -0.4], [0.08, -0.4], [0.13, -0.2], [0.05, -0.02], [0.13, 0.12], [0.06, 0.4], [-0.05, 0.4], [0, 0.12], [-0.07, -0.02], [0, -0.2]]) ctx.lineTo(x + dx, y);
    ctx.fill();
  }
  ctx.restore();
  dot(ctx, -0.26, -0.2, 0.16, 0.035, white(0.65), -0.08);
  tail();
  ctx.lineWidth = 0.05;
  ctx.stroke();
  outlined(ctx, () => { ctx.beginPath(); ctx.ellipse(0.13, -0.03, 0.15, 0.17, 0, 0, TAU); }, '#3d2438', 0.05); // chest

  ctx.lineWidth = 0.05; // feelers, sharp and swept back
  ctx.beginPath();
  ctx.moveTo(0.34, -0.26);
  ctx.lineTo(0.32, -0.46);
  ctx.lineTo(0.17, -0.56);
  ctx.moveTo(0.44, -0.26);
  ctx.lineTo(0.5, -0.48);
  ctx.lineTo(0.38, -0.64);
  ctx.stroke();

  ctx.fillStyle = '#2a1626'; // tails of the mask
  for (const [x, y] of [[-0.02, -0.3], [-0.06, -0.12]]) {
    ctx.beginPath();
    ctx.moveTo(0.16, -0.15);
    ctx.lineTo(x, y - 0.05);
    ctx.lineTo(x + 0.04, y + 0.03);
    ctx.lineTo(x - 0.01, y + 0.09);
    ctx.lineTo(0.17, -0.05);
    ctx.fill();
  }
  const head = () => { // a pointed chin
    ctx.beginPath();
    ctx.moveTo(0.13, -0.08);
    ctx.bezierCurveTo(0.13, -0.34, 0.54, -0.38, 0.62, -0.12);
    ctx.bezierCurveTo(0.66, 0.04, 0.6, 0.12, 0.52, 0.22);
    ctx.bezierCurveTo(0.32, 0.2, 0.14, 0.12, 0.13, -0.08);
    ctx.closePath();
  };
  head();
  ctx.fillStyle = ramp(ctx, 0, -0.3, 0, 0.2, [[0, '#fff27a'], [1, '#f7b80a']]);
  ctx.fill();
  ctx.save();
  head();
  ctx.clip();
  ctx.strokeStyle = '#2a1626';
  ctx.lineWidth = 0.21;
  ctx.beginPath();
  ctx.moveTo(0.05, -0.1);
  ctx.quadraticCurveTo(0.4, -0.13, 0.7, -0.06);
  ctx.stroke();
  ctx.restore();
  head();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.fillStyle = '#fffdf2'; // a sly eye
  ctx.beginPath();
  ctx.moveTo(0.32, -0.17);
  ctx.quadraticCurveTo(0.45, -0.14, 0.56, -0.07);
  ctx.quadraticCurveTo(0.44, 0.02, 0.34, -0.05);
  ctx.closePath();
  ctx.fill();
  dot(ctx, 0.465, -0.075, 0.042, 0.05, '#2a1626');
  ctx.strokeStyle = DARK; // smirk
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(0.33, 0.09);
  ctx.quadraticCurveTo(0.46, 0.15, 0.55, 0.06);
  ctx.stroke();
}

/** Beating wings for a bee of the given size, drawn behind its body. */
export function paintWings(ctx, x, y, size, beat) {
  ctx.save();
  ctx.translate(x, y - size * 0.3);
  ctx.lineWidth = size * 0.035;
  for (const [lean, length] of [[-0.75, 0.52], [0.05, 0.6]]) {
    ctx.save();
    ctx.rotate(lean + beat * 0.5);
    ctx.fillStyle = 'rgba(236, 249, 255, .84)';
    ctx.strokeStyle = 'rgba(80, 115, 150, .6)';
    ctx.beginPath();
    ctx.ellipse(0, -size * length * 0.62, size * 0.21, size * length * 0.62, 0, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, .8)'; // a pane of light
    ctx.beginPath();
    ctx.ellipse(-size * 0.05, -size * length * 0.8, size * 0.075, size * length * 0.3, 0.08, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
