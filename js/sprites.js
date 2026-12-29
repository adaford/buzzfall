// All the artwork, drawn in code. Tiles, letters and bees are painted once at
// the current size and then stamped every frame. No emoji: Safari places them
// unpredictably on a canvas.

export const FONT = 'Fredoka, ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif';

export const STYLES = {
  plain: { top: '#fffaf0', bottom: '#ffe0a0', edge: '#cf8f2a', ink: '#4a2a0a', shine: 0.9 },
  picked: { top: '#fff0b8', bottom: '#ffb327', edge: '#b86200', ink: '#4a2a0a', shine: 0.8 },
  valid: { top: '#e4fbb4', bottom: '#79cc36', edge: '#3a861a', ink: '#17350a', shine: 0.7 },
  wrong: { top: '#ffd9d2', bottom: '#f27867', edge: '#a93226', ink: '#4a0f08', shine: 0.6 },
  gone: { top: '#d9d3c9', bottom: '#a79f93', edge: '#6f675b', ink: '#4c463d', shine: 0.35 },
  honey: { top: '#ffe98a', bottom: '#ff9d0a', edge: '#a85600', ink: '#4a2505', shine: 0.95 },
  bomb: { top: '#7d6b8c', bottom: '#30243c', edge: '#120a19', ink: '#ffffff', shine: 0.35 },
  bolt: { top: '#4aa8f7', bottom: '#1459cc', edge: '#0a3a94', ink: '#ffffff', shine: 0.6 },
  queen: { top: '#f7b4ff', bottom: '#9a2ddd', edge: '#54118a', ink: '#ffffff', shine: 0.6 },
};

export const GLOW = { honey: '#ffc531', bomb: '#ff7a3c', bolt: '#6fd6ff', queen: '#e58bff' };

const SQRT3 = Math.sqrt(3);

/** Trace a flat-topped hexagon with rounded corners. */
export function hexPath(ctx, x, y, r, round = 0.2) {
  const corner = (i) => [x + r * Math.cos((i * Math.PI) / 3), y + r * Math.sin((i * Math.PI) / 3)];
  const middle = (i) => {
    const [ax, ay] = corner(i);
    const [bx, by] = corner(i + 1);
    return [(ax + bx) / 2, (ay + by) / 2];
  };
  ctx.beginPath();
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
    ctx.strokeStyle = '#e8c48a';
    ctx.lineWidth = 0.17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.25, -0.35);
    ctx.quadraticCurveTo(0.4, -0.85, 0.72, -0.6);
    ctx.stroke();
    ctx.fillStyle = '#1b1320';
    ctx.beginPath();
    ctx.arc(-0.1, 0.18, 0.66, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.translate(0.22, -0.34);
    ctx.rotate(0.55);
    ctx.fillRect(-0.2, -0.16, 0.4, 0.26);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.ellipse(-0.34, -0.06, 0.13, 0.2, 0.6, 0, 7);
    ctx.fill();
    star(ctx, 0.78, -0.6, 0.36, 0.15, 6, '#ffb52e');
    star(ctx, 0.78, -0.6, 0.18, 0.08, 6, '#fff6c9');
  },
  bolt(ctx) {
    ctx.fillStyle = '#ffe14d';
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
    ctx.fillStyle = '#ffd84a';
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 0.11;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [x, y] of [[-0.74, 0.6], [-0.9, -0.36], [-0.42, 0.06], [0, -0.68], [0.42, 0.06], [0.9, -0.36], [0.74, 0.6]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const [x, y, c] of [[-0.9, -0.42, '#ff5d8f'], [0, -0.74, '#6fe3ff'], [0.9, -0.42, '#ff5d8f']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, 0.15, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
  },
};

function star(ctx, x, y, outer, inner, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i * Math.PI) / points - Math.PI / 2;
    ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------------- tiles

/** One blank tile, with its thickness and shadow, centred in the sprite. */
function paintTile(ctx, cx, cy, r, style) {
  const h = (r * SQRT3) / 2;
  const depth = r * 0.12;
  ctx.fillStyle = 'rgba(50, 25, 0, .28)';
  hexPath(ctx, cx, cy + depth * 1.35, r * 0.97);
  ctx.fill();
  ctx.fillStyle = style.edge;
  hexPath(ctx, cx, cy + depth * 0.5, r * 0.96);
  ctx.fill();

  const face = ctx.createLinearGradient(0, cy - h, 0, cy + h * 0.9);
  face.addColorStop(0, style.top);
  face.addColorStop(1, style.bottom);
  ctx.fillStyle = face;
  hexPath(ctx, cx, cy - depth * 0.45, r * 0.94);
  ctx.fill();

  // A soft light along the upper edges.
  ctx.save();
  hexPath(ctx, cx, cy - depth * 0.45, r * 0.94);
  ctx.clip();
  ctx.strokeStyle = `rgba(255,255,255,${style.shine})`;
  ctx.lineWidth = r * 0.1;
  hexPath(ctx, cx, cy - depth * 0.45 + r * 0.05, r * 0.95);
  ctx.stroke();
  ctx.restore();
}

/** Honey running down from the top edge of a honey tile. */
function paintDrips(ctx, cx, cy, r) {
  const h = (r * SQRT3) / 2;
  ctx.save();
  hexPath(ctx, cx, cy - r * 0.054, r * 0.94);
  ctx.clip();
  const flow = ctx.createLinearGradient(0, cy - h, 0, cy);
  flow.addColorStop(0, '#c96a00');
  flow.addColorStop(1, '#f59300');
  ctx.fillStyle = flow;
  ctx.beginPath();
  const top = cy - h;
  ctx.moveTo(cx - r, top - 2);
  let x = cx - r * 0.72;
  ctx.lineTo(x, top);
  for (const [w, drop] of [[0.3, 0.34], [0.24, 0.16], [0.3, 0.27], [0.24, 0.12], [0.36, 0.38]]) {
    const width = w * r;
    ctx.bezierCurveTo(x, top + drop * r * 1.5, x + width, top + drop * r * 1.5, x + width, top + r * 0.1);
    x += width;
  }
  ctx.lineTo(cx + r, top - 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintLetter(ctx, text, x, y, size, color) {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Sit every letter on the same line, centred on the height of a capital.
  const cap = ctx.measureText('H').actualBoundingBoxAscent || size * 0.7;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + cap / 2);
}

export const letterLabel = (ch) => (ch === 'qu' ? 'Qu' : ch.toUpperCase());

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

  /** A whole tile: `style` is a key of STYLES, `power` one of ICONS or null. */
  tile(ch, style, power) {
    return this.#sprite(`${ch}|${style}|${power}`, (ctx, cx, cy, r) => {
      const look = STYLES[style];
      paintTile(ctx, cx, cy, r, look);
      if (power === 'honey' && style === 'honey') paintDrips(ctx, cx, cy, r);
      if (power === 'queen') {
        ctx.save();
        ctx.translate(cx, cy - r * 0.03);
        ctx.scale(r * 0.52, r * 0.52);
        ICONS.queen(ctx);
        ctx.restore();
        return;
      }
      const wide = ch === 'qu' ? 0.76 : 1;
      if (!power) {
        paintLetter(ctx, letterLabel(ch), cx, cy - r * 0.05, r * 1.04 * wide, look.ink);
        return;
      }
      paintLetter(ctx, letterLabel(ch), cx - r * 0.17, cy - r * 0.05, r * 0.98 * wide, look.ink);
      const bx = cx + r * 0.46;
      const by = cy + r * 0.36;
      ctx.fillStyle = power === 'honey' ? '#fff3c4' : 'rgba(255,255,255,.94)';
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.3, 0, 7);
      ctx.fill();
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(r * 0.235, r * 0.235);
      ICONS[power](ctx);
      ctx.restore();
    });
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
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 0.13;
      hexPath(ctx, cx, cy - r * 0.05, r * 0.9);
      ctx.stroke();
    });
  }

  bee() {
    return this.#sprite('bee', (ctx, cx, cy, r) => paintBee(ctx, cx, cy, r * 0.95));
  }
}

/** The empty honeycomb behind the letters, as one picture. */
export function paintComb(centres, r, width, height, scale) {
  const { canvas, ctx } = newCanvas(width, height, scale);
  const grow = r * 1.13;
  ctx.fillStyle = 'rgba(60, 30, 0, .3)';
  for (const [x, y] of centres) { hexPath(ctx, x, y + r * 0.16, grow); ctx.fill(); }
  ctx.fillStyle = '#b8701c';
  for (const [x, y] of centres) { hexPath(ctx, x, y + r * 0.05, grow); ctx.fill(); }
  ctx.fillStyle = '#e29a34';
  for (const [x, y] of centres) { hexPath(ctx, x, y - r * 0.02, grow * 0.985); ctx.fill(); }
  for (const [x, y] of centres) {
    const cell = ctx.createLinearGradient(0, y - r, 0, y + r);
    cell.addColorStop(0, '#7d430e');
    cell.addColorStop(1, '#a9641c');
    ctx.fillStyle = cell;
    hexPath(ctx, x, y, r * 0.93);
    ctx.fill();
  }
  return canvas;
}

// --------------------------------------------------------------------- bee

/** A bee facing right, without wings (those are drawn live so they can beat). */
export function paintBee(ctx, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size, size);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const dark = '#4a2a0a';

  ctx.fillStyle = dark; // stinger
  ctx.beginPath();
  ctx.moveTo(-0.5, -0.08);
  ctx.lineTo(-0.7, 0.02);
  ctx.lineTo(-0.5, 0.12);
  ctx.fill();

  const body = () => { ctx.beginPath(); ctx.ellipse(-0.08, 0, 0.5, 0.36, 0, 0, 7); };
  const fur = ctx.createLinearGradient(0, -0.36, 0, 0.36);
  fur.addColorStop(0, '#ffe169');
  fur.addColorStop(1, '#ffb01f');
  ctx.fillStyle = fur;
  body();
  ctx.fill();
  ctx.save();
  body();
  ctx.clip();
  ctx.fillStyle = dark;
  ctx.fillRect(-0.44, -0.5, 0.15, 1);
  ctx.fillRect(-0.15, -0.5, 0.16, 1);
  ctx.restore();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.055;
  body();
  ctx.stroke();

  ctx.beginPath(); // head
  ctx.arc(0.36, -0.03, 0.27, 0, 7);
  ctx.fillStyle = '#ffd34d';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // feelers
  ctx.moveTo(0.36, -0.28);
  ctx.quadraticCurveTo(0.38, -0.5, 0.52, -0.52);
  ctx.moveTo(0.46, -0.26);
  ctx.quadraticCurveTo(0.56, -0.42, 0.7, -0.38);
  ctx.stroke();
  ctx.fillStyle = dark;
  for (const [x, y] of [[0.53, -0.53], [0.71, -0.38]]) { ctx.beginPath(); ctx.arc(x, y, 0.055, 0, 7); ctx.fill(); }

  ctx.beginPath(); // eye
  ctx.ellipse(0.43, -0.07, 0.07, 0.1, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0.455, -0.11, 0.032, 0, 7);
  ctx.fill();
  ctx.strokeStyle = dark; // smile
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.arc(0.45, 0.04, 0.085, 0.15, 1.9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,110,80,.45)'; // cheek
  ctx.beginPath();
  ctx.arc(0.31, 0.06, 0.055, 0, 7);
  ctx.fill();
  ctx.restore();
}

/** Beating wings for a bee of the given size, drawn behind its body. */
export function paintWings(ctx, x, y, size, beat) {
  ctx.save();
  ctx.translate(x, y - size * 0.3);
  ctx.fillStyle = 'rgba(240, 250, 255, .82)';
  ctx.strokeStyle = 'rgba(90, 120, 150, .55)';
  ctx.lineWidth = size * 0.035;
  for (const [lean, length] of [[-0.75, 0.52], [0.05, 0.6]]) {
    ctx.save();
    ctx.rotate(lean + beat * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, -size * length * 0.62, size * 0.21, size * length * 0.62, 0, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
