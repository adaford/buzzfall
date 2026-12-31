// The row at the top of the board: the goal on the left, the challenge on the
// right and, while a word is being spelled, the word. Drops of honey fly there
// from the letters that helped, and only then does the count go up.

import { play } from './audio.js';
import { quickWords } from './challenges.js';
import { POWERS } from './engine.js';
import { badge, icon } from './icons.js';
import { $, again, middle, number, starRow, tilePicture } from './pictures.js';
import { record } from './store.js';

let fx = null;
let game = null;
let score = 0; // what is on screen, which counts up
let have = 0; // the same for the goal
let filled = new Set(); // places of the goal's word with their letter
let shown = 0; // and for the stars
let hideTimer = 0;
const written = new Map();

/** Set the contents of an element, but only touch the page if they changed. */
function put(id, html) {
  if (written.get(id) === html) return false;
  written.set(id, html);
  $(id).innerHTML = html;
  return true;
}

export function setUp(effects) {
  fx = effects;
  $('pause').innerHTML = icon('pause');
}

/** Show a game that starts or goes on. */
export function begin(next) {
  game = next;
  const { s } = game;
  score = s.score;
  have = s.goal?.have ?? 0;
  filled = new Set(s.goal?.got?.flatMap((got, i) => (got ? [i] : [])));
  put('goal-icon', s.goal ? icon(s.goal.type, s.goal.word?.[0]) : '');
  for (const type of ['spell', 'score']) $('goal').classList.toggle(type, s.goal?.type === type);
  $('goal').classList.toggle('long', s.goal?.word?.length > 7);
  $('goal').classList.toggle('sunny', game.rules.sunset);
  $('goal').classList.remove('urgent');
  $('stars').hidden = !s.stage;
  shown = starsNow();
  written.delete('stars'); // some may have been lit since it was written
  put('stars', starRow(shown));
  labelStars();
  if (s.ask) ask(s.ask);
  else unask();
  hideWord();
  tick(0);
  paintLegend();
}

/** Stars so far. The last one is for finishing the level. */
const starsNow = () => Math.min(game.s.won ? 3 : 2, game.s.stars + (game.s.won ? 1 : 0));

const labelStars = () => $('stars').setAttribute('aria-label', `${starsNow()} of 3 stars`);

const short = (n) => (n < 1000 ? n : `${n / 1000}k`);

function goalNow() {
  const { goal } = game.s;
  if (!goal) return number(score);
  const { type, need, word } = goal;
  if (type === 'spell') return [...word].map((ch, i) => `<i${filled.has(i) ? ' class="on"' : ''}>${ch}</i>`).join('');
  if (type === 'hold') return `${Math.ceil(need - goal.have)}<small>s</small>`;
  return `${number(type === 'score' ? Math.min(score, need) : have)}<small>/${short(need)}</small>`;
}

function share() {
  const { goal, cleared, daylight, stage } = game.s;
  if (game.rules.sunset) return daylight / stage.sun;
  if (!goal) return cleared / game.goal;
  return (goal.type === 'score' ? score : goal.type === 'hold' ? goal.have : have) / goal.need;
}

/** Called every frame while the board shows. */
export function tick(dt) {
  const { s } = game;
  if (score < s.score) score = Math.min(s.score, score + Math.max(1, (s.score - score) * Math.min(1, dt * 9)));
  put('goal-text', goalNow());
  const full = Math.round(Math.min(1, share()) * 200) / 2;
  if (written.get('bar') !== full) {
    written.set('bar', full);
    $('goal-bar').style.transform = `scaleX(${full / 100})`;
  }
  if (!s.stage) put('ask-perks', `<p>Level ${s.level}<small>${record.best ? `Best ${number(Math.max(record.best, s.score))}` : ''}</small></p>`);
  if (!s.ask) return;
  let ring = s.ask.left / s.ask.time;
  if (s.ask.kind === 'quick') {
    // It counts the words, and the ring shows how long the first still counts,
    // or the time that is left for it all if that is less.
    const { n, seconds, text } = s.ask;
    const times = quickWords(s.ask, s);
    sayAsk(times.length ? `${n - times.length} more, quick!` : text);
    if (times.length) ring = Math.min(times[0] + seconds - s.time, s.ask.left) / seconds;
  }
  const left = Math.ceil(ring * 50) * 2;
  if (written.get('ring') === left) return;
  written.set('ring', left);
  $('ask-ring').style.strokeDashoffset = 100 - left;
  $('ask').classList.toggle('urgent', s.ask.left < 10);
}

/**
 * The goal has moved on. A drop flies there from each of these points.
 * @param {{x: number, y: number, place?: number}[]} points place: which letter
 *   of the goal's word it is
 */
export function collect(points, gained) {
  const mine = game;
  const { goal } = game.s;
  const from = have;
  const now = goal.have;
  points = points.slice(0, 9);
  points.forEach((point, i) => {
    const slot = $('goal-text').children[point.place];
    fx.fly(point, middle(slot ?? $('goal-icon')), { delay: i * 0.07, size: 10 }).then(() => {
      if (game !== mine) return;
      have = Math.max(have, i === points.length - 1 ? now : Math.round(from + (gained * (i + 1)) / points.length));
      if (slot) filled.add(point.place);
      again($('goal'), 'pop');
      play('goal', have / goal.need);
      tick(0);
    });
  });
}

// ----------------------------------------------------------- the challenge

function sayAsk(text) {
  if (put('ask-text', text)) $('ask-text').classList.toggle('long', text.length > 20);
}

export function ask({ text }) {
  const { s } = game;
  written.delete('ring');
  sayAsk(text);
  put('ask-icon', icon(s.stage && s.stars < 2 ? 'star' : 'boom')); // what it is good for
  $('ask').classList.remove('urgent');
  $('ask').classList.add('on');
  again($('ask'), 'in');
}

export function unask() {
  $('ask').classList.remove('on', 'in', 'urgent');
  if (game.s.stage) put('ask-perks', game.s.stage.perks.map(badge).join(''));
}

/** The sun is nearly down. */
export const hurry = () => $('goal').classList.add('urgent');

/** A star comes flying from where the challenge was done. */
export function addStar(from) {
  labelStars();
  if (shown >= starsNow()) return;
  const n = ++shown;
  const star = $('stars').children[n - 1];
  const mine = game;
  fx.fly(from, middle(star), { color: '#ffd34d', size: 13, life: 0.8 }).then(() => {
    if (game !== mine) return;
    star.classList.add('on', 'new');
    const { x, y } = middle(star);
    fx.burst(x, y, { count: 10, size: 6, power: 0.5 });
    play('star', n);
  });
}

// ---------------------------------------------------------------- the word

/** @param {object} look what Game.preview says about the letters so far */
export function showWord(look) {
  clearTimeout(hideTimer);
  $('word').textContent = look.text;
  $('points').textContent = look.ok ? `+${number(look.points * look.times)}` : '';
  if (look.power) $('gain').src = tilePicture('?', look.power, look.power);
  else $('gain').removeAttribute('src');
  put('boom', look.met ? icon('boom') : '');
  const bubble = $('bubble');
  bubble.className = look.met ? 'show ok met' : look.ok ? 'show ok' : 'show';
  bubble.classList.toggle('long', look.text.length > 7);
  $('legend').classList.add('dim');
}

/** The word was played: let it go green and fade. */
export function acceptWord() {
  $('bubble').classList.add('show', 'ok');
  hideWord(380);
}

/** It does not count. Say why. */
export function refuseWord(why) {
  $('points').textContent = why;
  $('bubble').classList.add('no', 'why');
  hideWord(1100);
}

/** Take the word away, after `wait` milliseconds. */
export function hideWord(wait) {
  clearTimeout(hideTimer);
  const away = () => {
    $('bubble').className = '';
    $('legend').classList.remove('dim');
  };
  if (wait) hideTimer = setTimeout(away, wait);
  else away();
}

/** Which lengths give which power, where there is room to say so. */
export function paintLegend() {
  if (!game) return;
  const { powers, sooner, min } = game.rules;
  const rules = POWERS.map(({ from, power }) => ({ from: from - sooner, power }));
  $('legend').innerHTML = (powers ? rules : []).reverse().filter(({ from }) => from >= min)
    .map(({ from, power }) => `<div>${from}${power === 'queen' ? '+' : ''}<img alt="" src="${tilePicture('s', power, power)}"></div>`).join('');
}
