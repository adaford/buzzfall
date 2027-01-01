// The panel at the top of the board. On a level it lists what the three stars
// are for: the goal and the two challenges. It is always in sight, also while a
// word is being spelled, and then the rows that the word would help light up.
// Drops of honey fly there from the letters that helped, and only then does the
// count go up. In the endless game it has the score and the challenge on offer.

import { play } from './audio.js';
import { challengeText, quickWords } from './challenges.js';
import { POWERS, lettersFor } from './engine.js';
import { GOALS, clock, goalText } from './goals.js';
import { badge, icon } from './icons.js';
import { $, again, middle, number, task, tilePicture } from './pictures.js';
import { record } from './store.js';

let fx = null;
let game = null;
let rows = []; // { el, fill, mark, what, count, now: what they show }
let score = 0; // what is on screen, which counts up
let have = []; // the same for the goal and each challenge
let lit = []; // the stars that are
let coming = []; // and those that are flying there
let word = 0; // which of the goal's words is on show
let filled = new Set(); // places of it that have their letter
let hideTimer = 0;
const written = new Map();

/** Set the contents of an element, but only touch the page if they changed. */
function put(id, html) {
  if (written.get(id) === html) return;
  written.set(id, html);
  $(id).innerHTML = html;
}

/** True when this is not what it was. */
function isNews(key, value) {
  if (written.get(key) === value) return false;
  written.set(key, value);
  return true;
}

export function setUp(effects) {
  fx = effects;
  $('pause').innerHTML = icon('pause');
}

/** Show a game that starts or goes on. @param {boolean[]} owned the stars that the player has already */
export function begin(next, owned) {
  game = next;
  const { s, rules } = game;
  score = s.score;
  have = [s.goal?.have ?? 0, ...s.asks.map((ask) => ask.have)];
  lit = [false, ...s.asks.map(({ done }) => done)];
  coming = [...lit];
  word = s.goal?.at ?? 0;
  filled = new Set(s.goal?.got?.flatMap((got, i) => (got ? [i] : [])));

  const todo = $('todo');
  todo.innerHTML = (s.stage ? ['goal', 'ask', 'ask'] : ['goal', 'ask']).map((kind, i) => task(kind, '', { owned: owned[i] })).join('')
    + (rules.sunset ? `<div id="sun">${icon('sunset')}<div class="bar"><i></i></div><b></b></div>` : '');
  todo.className = s.stage ? '' : 'endless';
  rows = [...todo.querySelectorAll('.task')].map((el) => {
    const [fill, mark, what, count] = el.children;
    return { el, fill, mark, what, count, now: {} };
  });
  written.delete('sun');
  $('perks').innerHTML = (s.stage?.perks ?? []).map(badge).join('');
  $('side').classList.toggle('few', !s.stage || s.stage.perks.length < 3);
  if (s.time < 0.5) again(todo, 'deal');
  hideWord();
  tick(0);
  paintLegend();
}

// --------------------------------------------------------------- the rows

/** The letters of a word to collect, each in its own little box. */
const boxes = (letters) => [...letters].map((ch, i) => `<i${filled.has(i) ? ' class="on"' : ''}>${ch}</i>`).join('');

/**
 * What the row of the goal says: { text, count, widest, share }. `widest` is
 * the longest that the count can get, so that the text need not move for it.
 */
function goalRow() {
  const { goal } = game.s;
  const { type, need } = goal;
  const row = { text: goalText(goal), count: `${Math.floor(have[0])}/${need}`, widest: `${need}/${need}`, share: have[0] / need };
  if (type === 'score') return { ...row, count: number(Math.min(score, need)), widest: number(need), share: score / need };
  if (type === 'hold') return { ...row, count: clock(need - goal.have), widest: clock(need), share: goal.have / need };
  if (type !== 'spell') return row;
  const { words } = goal;
  const count = words.length > 1 ? `${word}/${words.length}` : ''; // how many are finished, as in the other rows
  return { ...row, text: boxes(words[word]), count, widest: count };
}

function askRow(ask, i) {
  const { kind, need, done } = ask;
  const row = { text: challengeText(ask), count: need > 1 ? `${have[i]}/${need}` : '', widest: need > 1 ? `${need}/${need}` : '', share: need > 1 ? have[i] / need : 0 };
  if (kind === 'score') return { ...row, count: number(Math.min(score, need)), widest: number(need), share: score / need };
  if (kind !== 'quick') return row;
  // It counts the words, and the bar shows how long the first of them still counts.
  const { n, seconds } = ask;
  if (done) return { ...row, count: `${n}/${n}`, share: 1 };
  const times = quickWords(ask, game.s);
  return { ...row, count: `${times.length}/${n}`, widest: `${n}/${n}`, share: times.length ? (times[0] + seconds - game.s.time) / seconds : 0 };
}

/** In the endless game: the level and the score, and the challenge on offer. */
function endlessRows() {
  const { s } = game;
  const [ask] = s.asks;
  const top = { text: `Level ${s.level}`, count: number(score), widest: '', share: s.cleared / game.goal };
  if (!ask) return [top, { text: record.best ? 'Best score' : 'Longer words score more', count: record.best ? number(Math.max(record.best, s.score)) : '', widest: '', share: 0, quiet: true }];
  const row = askRow(ask, 1);
  const quick = ask.kind === 'quick' && quickWords(ask, s).length;
  return [top, { ...row, ...(!quick && { count: Math.ceil(ask.left), share: ask.left / ask.time }), widest: '00', hurry: ask.left < 10 }];
}

/** Make a row show this. Only what has changed is touched. */
function paint({ el, fill, what, count, now }, next) {
  const { text, share, widest, done = false, quiet = false, hurry = false } = next;
  const said = done ? icon('check') : String(next.count);
  const full = Math.round(Math.min(1, Math.max(0, done ? 1 : share)) * 200) / 2;
  if (now.full !== full) fill.style.transform = `scaleX(${full / 100})`;
  if (now.said !== said) count.innerHTML = said;
  if (now.text !== text) what.innerHTML = text;
  if (now.done !== done) el.classList.toggle('done', done);
  if (now.quiet !== quiet) el.classList.toggle('quiet', quiet);
  if (now.hurry !== hurry) el.classList.toggle('hurry', hurry);
  const isNew = now.text !== text || now.widest !== widest || now.done !== done;
  Object.assign(now, { full, said, text, done, quiet, hurry, widest });
  if (isNew) fit({ what, count, now });
}

/** Make the text as large as there is room for, beside the longest count there will be. */
function fit({ what, count, now }) {
  what.style.fontSize = '';
  count.style.minWidth = '';
  if (now.widest && !now.done) {
    count.textContent = now.widest;
    count.style.minWidth = `${Math.ceil(count.getBoundingClientRect().width)}px`;
    count.innerHTML = now.said;
  }
  const room = what.clientWidth / what.scrollWidth;
  if (room < 1) what.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(what).fontSize) * room * 10) / 10}px`;
}

/** The panel has another width. */
export const refit = () => rows.forEach(fit);

/** Called every frame while the board shows. */
export function tick(dt) {
  const { s, rules } = game;
  if (score < s.score) score = Math.min(s.score, score + Math.max(1, (s.score - score) * Math.min(1, dt * 9)));
  const next = s.stage ? [goalRow(), ...s.asks.map((ask, i) => askRow(ask, i + 1))] : endlessRows();
  rows.forEach((row, i) => paint(row, { ...next[i], done: Boolean(s.stage && lit[i]) }));
  // The word being spelled may lie over the bees, which show how long a full hive still has.
  const time = s.full ? Math.round(Math.max(0, s.grace / rules.grace) * 100) / 100 : 0;
  if (isNews('time', time)) $('bubble').style.setProperty('--left', time);
  if (!rules.sunset) return;
  const full = Math.round((s.daylight / s.stage.sun) * 200) / 2;
  const left = clock(s.daylight);
  if (!isNews('sun', left + full)) return;
  const [, bar, text] = $('sun').children;
  bar.firstElementChild.style.transform = `scaleX(${full / 100})`;
  text.textContent = left;
  $('sun').classList.toggle('hurry', s.daylight < 15);
}

/** Light up the rows that this word would help, or none. */
function light(look) {
  const { goal } = game.s;
  const helps = look?.ok && goal && goal.type !== 'score' && GOALS[goal.type].helps?.(goal, look, game);
  rows.forEach(({ el }, i) => el.classList.toggle('lit', Boolean(look?.ok && (i ? look.asks[i - 1] : helps))));
}

// ----------------------------------------------------------- getting there

/**
 * The goal has moved on. A drop flies there from each of these points.
 * @param {{x: number, y: number, place?: number}[]} points place: which letter
 *   of the word on show it is
 */
export function collect(points, gained) {
  const mine = game;
  const { goal } = game.s;
  const [row] = rows;
  const from = have[0];
  const now = goal.have;
  const shown = word; // the next one may be on show by the time the drops land
  points = points.slice(0, 9);
  points.forEach((point, i) => {
    const box = goal.type === 'spell' ? row.what.children[point.place] : null;
    fx.fly(point, middle(box ?? row.mark), { delay: i * 0.06, size: 10 }).then(() => {
      if (game !== mine) return;
      have[0] = Math.max(have[0], i === points.length - 1 ? now : Math.round(from + (gained * (i + 1)) / points.length));
      if (box && word === shown) filled.add(point.place);
      again(row.el, 'pop');
      play('goal', have[0] / goal.need);
      if (goal.type === 'spell' && i === points.length - 1) setTimeout(nextWord, 350, mine);
      tick(0);
    });
  });
}

/** Once the last letter has landed: on to the next word to collect. */
function nextWord(mine) {
  const { at, got } = mine.s.goal;
  if (game !== mine || at === word) return;
  word = at;
  filled = new Set(got.flatMap((has, i) => (has ? [i] : [])));
  tick(0);
  again(rows[0].el, 'pop');
}

/**
 * A word has done something for a challenge. What is done flies there from this
 * point. `helped` is how much it did for each.
 */
export function advance(from, delay = 0, helped = [1, 1]) {
  const mine = game;
  const { s } = game;
  if (!s.stage) return;
  s.asks.forEach((ask, k) => {
    const i = k + 1;
    if (ask.done) {
      earn(i, from, delay);
      return;
    }
    const now = ask.have;
    if (!helped[k] || now <= have[i] || ask.kind === 'score') return;
    fx.fly(from, middle(rows[i].mark), { delay, size: 11, color: '#c86bf5' }).then(() => {
      if (game !== mine) return;
      have[i] = Math.max(have[i], now);
      again(rows[i].el, 'pop');
      play('goal', now / ask.need);
      tick(0);
    });
  });
}

/** Row i has earned its star. It comes flying from a point, if there is one. */
export function earn(i, from = null, delay = 0) {
  if (coming[i]) return;
  coming[i] = true;
  const mine = game;
  const row = rows[i];
  const flight = from ? fx.fly(from, middle(row.mark), { color: '#ffd34d', size: 13, life: 0.7, delay }) : Promise.resolve();
  flight.then(() => {
    if (game !== mine) return;
    lit[i] = true;
    if (i) have[i] = mine.s.asks[i - 1].have;
    const { x, y } = middle(row.mark);
    fx.burst(x, y, { count: 14, size: 7, power: 0.6 });
    play('star', lit.filter(Boolean).length);
    tick(0);
    again(row.el, 'won');
  });
}

/** The endless game has a new challenge, or is without one again. */
export function offer() {
  const [, row] = rows;
  tick(0);
  row.el.classList.toggle('on', Boolean(game.s.asks.length));
  $('todo').classList.remove('deal'); // or that would win
  if (game.s.asks.length) again(row.el, 'arrive');
}

/** Where a hint about the challenges should point. */
export const challengeSpot = () => middle(rows.at(-1).what);

// ---------------------------------------------------------------- the word

/** @param {object} look what Game.preview says about the letters so far */
export function showWord(look) {
  clearTimeout(hideTimer);
  const helps = look.ok && look.asks.some(Boolean);
  $('word').textContent = look.text;
  $('points').textContent = look.ok ? `+${number(look.points * look.times)}` : '';
  if (look.power) $('gain').src = tilePicture('?', look.power, look.power);
  else $('gain').removeAttribute('src');
  put('boom', look.done?.length ? icon('boom') : '');
  const bubble = $('bubble');
  bubble.className = helps ? 'show ok met' : look.ok ? 'show ok' : 'show';
  bubble.classList.toggle('long', look.text.length > 7);
  $('legend').classList.add('dim');
  light(look);
}

/** The word was played: let it go green and fade. */
export function acceptWord() {
  $('bubble').classList.add('show', 'ok');
  hideWord(300);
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
  light(null);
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
  const { rules } = game;
  const made = (rules.powers ? POWERS : []).map(({ power }) => ({ from: lettersFor(power, rules), power }));
  $('legend').innerHTML = made.reverse().filter(({ from }) => from >= rules.min)
    .map(({ from, power }) => `<div>${from}${power === 'queen' ? '+' : ''}<img alt="" src="${tilePicture('s', power, power)}"></div>`).join('');
}
