// Small helpers for the parts of the page around the board.

import { icon } from './icons.js';
import { SpriteSheet } from './sprites.js';

export const $ = (id) => document.getElementById(id);
export const number = (n) => Math.round(n).toLocaleString('en-US');

/** Where the middle of something on the page is. */
export function middle(el) {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

/** Start a CSS animation, also when it has run before. */
export function again(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}

/**
 * Something to do on a level, with its star: a row of the panel on the board and
 * of the cards. `kind` is 'goal' or 'ask', as they have their own colours. With
 * `owned` the player has its star from an earlier game.
 */
export const task = (kind, text, { done = false, owned = false, count = '' } = {}) => (
  `<div class="task ${kind}${done ? ' done' : ''}${owned ? ' owned' : ''}"><i class="fill"></i><span class="mark">${icon('star')}</span><b>${text}</b><span class="count">${count}</span></div>`);

const STAR = 'M12 3 14.94 8.75 21.32 9.77 16.76 14.35 17.76 20.73 12 17.8 6.24 20.73 7.24 14.35 2.68 9.77 9.06 8.75z';

/** A star for the cards, which are big enough to show some gloss. */
export const BIG_STAR = `<svg class="star" viewBox="0 0 24 25" aria-hidden="true"><path class="edge-low" d="${STAR}" transform="translate(0 1.1)"/><path class="edge" d="${STAR}"/><path class="face" d="${STAR}"/><path class="low" d="M5.4 12.6 21.3 9.8 16.8 14.4 17.8 20.7 12 17.8 6.2 20.7 7.2 14.4z"/><path class="shine" d="M5.6 10.7 9.8 10 11.8 6.2"/></svg>`;

let sheet = null;
const pictures = new Map();

/** A tile as a picture for the page, painted just as on the board. */
export function tilePicture(ch, style, power = null) {
  const key = `${ch} ${style} ${power}`;
  sheet ??= new SpriteSheet(40, 2);
  if (!pictures.has(key)) pictures.set(key, sheet.tile(ch, style, power).toDataURL());
  return pictures.get(key);
}

/** Paint them afresh, now that the real font is here. */
export function forgetPictures() {
  sheet = null;
  pictures.clear();
}
