// The page: screens, touch, sound cues and the frame loop. Rules live in
// engine.js and drawing in render.js.

import { Drag } from './drag.js';
import { Game, MIN_WORD, POWERS, TUNING } from './engine.js';
import { Lexicon } from './lexicon.js';
import { LANE, Renderer } from './render.js';
import { SpriteSheet } from './sprites.js';
import { hush, play, setSound, unlock } from './audio.js';
import { loadGame, record, remember, saveGame } from './store.js';

const $ = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString('en-US');

const PRAISE = { 5: 'Sweet!', 6: 'Bee-autiful!', 7: 'Un-bee-lievable!' };
const POWER_TEXT = {
  honey: ['4 letters', 'Honey: double points'],
  bomb: ['5 letters', 'Bomb: pops the letters around it'],
  bolt: ['6 letters', 'Lightning: clears three lines'],
  queen: ['7 or more', 'Queen: any letter you like, and clears the hive'],
};

// A new time of day for each level.
const SKIES = [
  { sky1: '#7cc8ff', sky2: '#dff4ff', far: '#9fd68a', near: '#5fb04f', sun: '#fff6c8', y: '16%', stars: 0 },
  { sky1: '#48b1ff', sky2: '#c4ecff', far: '#86cc66', near: '#46a03a', sun: '#fffbe6', y: '9%', stars: 0 },
  { sky1: '#ffb35c', sky2: '#ffeab8', far: '#c6b452', near: '#8b9b3c', sun: '#fff1b0', y: '26%', stars: 0 },
  { sky1: '#e4567c', sky2: '#ffc585', far: '#a5566e', near: '#6d3f5e', sun: '#ffd98a', y: '42%', stars: 0 },
  { sky1: '#443a8a', sky2: '#e08ba6', far: '#594a88', near: '#352f63', sun: '#ffb9a0', y: '56%', stars: 0.4 },
  { sky1: '#0f1942', sky2: '#3a5497', far: '#253a72', near: '#15214a', sun: '#f3f1dc', y: '14%', stars: 1 },
  { sky1: '#6a7bd0', sky2: '#ffd2ba', far: '#8792ba', near: '#53668f', sun: '#ffe2c4', y: '44%', stars: 0.15 },
];

const canvas = $('board');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new Renderer(canvas, { calm });

let lexicon = null;
let game = null;
let mode = 'menu'; // menu, playing, paused, over
let drag = null; // the letters picked so far
let look = null; // what they spell
let pointer = null; // the finger being followed
let last = null; // its previous position
let idle = 0; // seconds since the last word
let hint = null;
let guide = null;
let overFor = null;
let shown = 0; // the score on screen, which counts up
let beat = 0;
let bubbleTimer = 0;
let helpThen = null;
let legendFits = false;
let failed = false; // the words did not arrive
let openedAt = -Infinity; // when the screen last changed
let logoSpace = { top: 60, height: 260 }; // where the start screen leaves room

// ----------------------------------------------------------------- loading

async function load() {
  const words = fetch('data/words.txt').then((response) => {
    if (!response.ok) throw new Error(`words: ${response.status}`);
    return response.text();
  });
  const fonts = Promise.all([
    document.fonts.load('700 32px Fredoka', 'AQ×'),
    document.fonts.load('500 17px Fredoka', 'A'),
  ]).catch(() => {}); // the fallback font is fine
  fonts.then(() => lexicon && paint()); // the font came late
  const patience = new Promise((resolve) => setTimeout(resolve, 3000));
  const text = await words;
  await Promise.race([fonts, patience]);
  lexicon = new Lexicon(text);
  paint();
}

async function start() {
  showMenu();
  try {
    await load();
  } catch {
    failed = true;
  }
  if ($('help').hidden) showMenu();
}

/** Paint all the artwork afresh: the font has come, or Safari lost some. */
function paint() {
  gains.clear();
  paintMenus();
  renderer.repaint();
  layout();
}

/** Pictures for the menus, made from the same tiles as the board. */
function paintMenus() {
  const sheet = new SpriteSheet(40, 2);
  const picture = (ch, style, power) => {
    const image = new Image();
    image.alt = '';
    image.src = sheet.tile(ch, style, power).toDataURL();
    return image;
  };
  $('help-word').replaceChildren(...['b', 'e', 'e', 's'].map((ch) => picture(ch, 'valid', null)));
  const order = [...POWERS].reverse();
  $('help-powers').replaceChildren(...order.map(({ power }) => {
    const item = document.createElement('li');
    const [when, what] = POWER_TEXT[power];
    const label = document.createElement('span');
    label.textContent = when;
    const text = document.createElement('p');
    text.textContent = what;
    item.append(label, picture('s', power, power), text);
    return item;
  }));
  $('legend').replaceChildren(...order.map(({ from, power }) => {
    const chip = document.createElement('div');
    chip.append(power === 'queen' ? `${from}+` : `${from}`, picture('s', power, power));
    return chip;
  }));
}

// ------------------------------------------------------------------ layout

function layout() {
  if (document.hidden) return; // iOS turns hidden pages about for its own ends
  if (window.scrollY) window.scrollTo(0, 0);
  const width = $('app').clientWidth;
  const height = $('app').clientHeight;
  if (!width || !height) return;
  if ($('turn').offsetParent) pause(); // the phone is on its side
  const bar = $('hud').getBoundingClientRect().bottom;
  const safe = parseFloat(getComputedStyle($('sky')).paddingBottom) || 0;
  renderer.layout({ width, height, top: bar + 2, bottom: height - Math.max(safe, 6) - 6 });

  // The word being spelled goes above the bees where there is room, with the
  // reminder of the powers. Otherwise it covers the score while you drag.
  const space = renderer.top - renderer.cell * LANE - bar;
  legendFits = space > 54;
  $('legend').style.top = `${bar + (space - 38) / 2}px`;
  $('bubble').style.top = `${legendFits ? bar + (space - 50) / 2 : bar - 46}px`;
  $('app').classList.toggle('compact', !legendFits);
  const { top, height: room } = document.querySelector('.logo-space').getBoundingClientRect();
  if (room) logoSpace = { top, height: room };
  showBars();
  wake();
}

/** Safari's first answer after a launch or a turn can be wrong. Ask again. */
function settle() {
  layout();
  setTimeout(layout, 150);
  setTimeout(layout, 600);
}

function showBars() {
  const inGame = mode !== 'menu';
  $('hud').classList.toggle('off', !inGame);
  $('legend').hidden = !(inGame && legendFits);
}

// ----------------------------------------------------------------- screens

const SCREENS = ['menu', 'help', 'paused', 'over'];

function show(name) {
  if (name && $(name).hidden) openedAt = performance.now();
  for (const id of SCREENS) $(id).hidden = id !== name;
  if (name) $(name).scrollTop = 0;
}

function showMenu() {
  mode = 'menu';
  game = null;
  const saved = lexicon && Game.restore(lexicon, loadGame());
  const stuck = failed || performance.now() > 12000; // as in index.html
  $('continue').hidden = !saved;
  $('play').disabled = !lexicon && !stuck;
  relabel($('play'), saved ? 'New game' : lexicon ? 'Play' : stuck ? 'Tap to try again' : 'Loading…');
  $('play').classList.toggle('second', Boolean(saved));
  $('menu-best').hidden = !record.best;
  $('menu-best').textContent = `Best score ${number(record.best)}`;
  const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('install').hidden = !iPhone || installed;
  setSky(1);
  show('menu');
  layout();
  useNewVersion();
}

/** Buttons that would throw away a game ask for a second tap. */
function relabel(button, text) {
  button.textContent = text;
  delete button.dataset.sure;
}

function isSure(button) {
  if (button.dataset.sure) return true;
  button.textContent = 'Tap again to start over';
  button.dataset.sure = 'yes';
  openedAt = performance.now(); // a quick double tap does not count
  return false;
}

function showHelp(then) {
  helpThen = then;
  show('help');
}

function begin(state) {
  game = (state && Game.restore(lexicon, state))
    || Game.create(lexicon, { seed: crypto.getRandomValues(new Int32Array(1))[0] });
  renderer.reset();
  mode = 'playing';
  drag = new Drag(game);
  look = null;
  pointer = null;
  idle = 0;
  hint = null;
  guide = null;
  overFor = null;
  shown = game.s.score;
  hideBubble();
  $('score').textContent = number(shown);
  setSky(game.s.level);
  updateBar();
  show(null);
  layout();
}

function newGame() {
  const left = game ? game.s : Game.restore(lexicon, loadGame())?.s;
  if (left && !left.over && left.words) keepScore(left);
  saveGame(null);
  const go = () => begin(null);
  if (record.seenHelp) go();
  else {
    showHelp(() => {
      remember({ seenHelp: true });
      go();
    });
  }
}

function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  dropPath();
  saveGame(game.s);
  relabel($('restart'), 'Start over');
  show('paused');
  wake(); // one more frame, to blank the letters
}

function resume() {
  if (mode !== 'paused') return;
  mode = 'playing';
  show(null);
  paint();
}

function keepScore({ score }) {
  remember({ best: Math.max(record.best, score), games: record.games + 1 });
}

function finish() {
  mode = 'over';
  overFor = 0;
  dropPath();
  hint = guide = null;
  saveGame(null);
  renderer.onOver();
  play('over');

  const { s } = game;
  const best = s.score > record.best;
  const hiding = game.words({ min: 4, max: 9 })
    .map(({ word }) => word)
    .filter((word) => lexicon.suggests(word))
    .sort((a, b) => b.length - a.length)[0];
  $('over-title').textContent = best && record.games ? 'New best score!' : 'The hive is full!';
  $('final').textContent = number(s.score);
  $('final-note').textContent = best ? '' : `Best ${number(record.best)}`;
  const facts = [
    ['Level', s.level],
    ['Words', s.words],
    ['Best word', s.best ? `${s.best.word.toUpperCase()} +${number(s.best.points)}` : 'None yet'],
    ['Longest word', s.longest ? s.longest.toUpperCase() : 'None yet'],
  ];
  $('stats').replaceChildren(...facts.map(([name, value]) => {
    const box = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = name;
    detail.textContent = value;
    box.append(term, detail);
    return box;
  }));
  $('missed').hidden = !hiding;
  $('missed').innerHTML = hiding ? `Still hiding in the hive: <b>${hiding}</b>` : '';
  $('share').hidden = !navigator.share;
  keepScore(s);
  setTimeout(() => {
    if (mode !== 'over') return;
    show('over');
    if (best) play('best');
  }, 1500);
}

function share() {
  const { s } = game;
  const word = s.best ? ` My best word was ${s.best.word.toUpperCase()}.` : '';
  navigator.share({
    title: 'Buzzfall',
    text: `I scored ${number(s.score)} in Buzzfall!${word}`,
    url: location.origin + location.pathname,
  }).catch(() => {}); // the player changed their mind
}

function setSky(level) {
  const sky = SKIES[(level - 1) % SKIES.length];
  const { style } = document.documentElement;
  for (const key of ['sky1', 'sky2', 'far', 'near', 'sun', 'stars']) style.setProperty(`--${key}`, sky[key]);
  style.setProperty('--sun-y', sky.y);
  document.querySelector('meta[name=theme-color]').content = sky.sky1;
}

// ------------------------------------------------------------- word bubble

function updateBar() {
  $('level').textContent = game.s.level;
  $('jar').style.transform = `scaleX(${Math.min(1, game.s.cleared / game.goal)})`;
  $('best').textContent = record.best ? `Best ${number(Math.max(record.best, game.s.score))}` : 'Score';
}

const gains = new Map();
function gainImage(power) {
  if (!gains.has(power)) gains.set(power, new SpriteSheet(30, 3).tile('?', power, power).toDataURL());
  return gains.get(power);
}

function showBubble() {
  clearTimeout(bubbleTimer);
  const bubble = $('bubble');
  $('word').textContent = look.text;
  $('points').textContent = look.ok ? `+${number(look.points * look.times)}` : '';
  const power = look.ok ? look.power : null;
  if (power) $('gain').src = gainImage(power);
  else $('gain').removeAttribute('src');
  bubble.className = look.ok ? 'show ok' : 'show';
  bubble.classList.toggle('long', look.text.length > 7);
  $('legend').classList.add('dim');
}

/** Fade the word away, after `wait` milliseconds. */
function hideBubble(wait) {
  clearTimeout(bubbleTimer);
  const away = () => {
    $('bubble').className = '';
    $('legend').classList.remove('dim');
  };
  if (wait) bubbleTimer = setTimeout(away, wait);
  else away();
}

// ------------------------------------------------------------------- touch

function changed(kind) {
  const was = look?.ok;
  look = game.preview(drag.path);
  if (look.ok) {
    look.times = look.spots.reduce((n, { tile }) => n * (tile.power === 'honey' ? 2 : 1), 1);
    if (!was) play('valid');
  }
  play(kind, drag.path.length - 1);
  hint = null;
  showBubble();
}

function dropPath() {
  pointer = last = null;
  if (drag.path.length) hideBubble();
  drag = new Drag(game);
  look = null;
}

/** The finger is at (x, y): add, undo or ignore the letter there. */
function touchAt(x, y) {
  const hit = renderer.tileNear(game, x, y, drag.path.length ? 0.43 : 0.62);
  const change = hit && drag.touch(hit.tile.id);
  if (change) changed(change);
}

/** Follow the finger in small steps, so a quick swipe skips nothing. */
function moveTo(x, y) {
  if (last) {
    const distance = Math.hypot(x - last.x, y - last.y);
    const steps = Math.min(60, Math.ceil(distance / (renderer.cell * 0.18)));
    for (let i = 1; i < steps; i++) {
      touchAt(last.x + ((x - last.x) * i) / steps, last.y + ((y - last.y) * i) / steps);
    }
  }
  touchAt(x, y);
  last = { x, y };
}

function letGo() {
  const ids = drag.path;
  const spelled = look;
  pointer = last = null;
  drag = new Drag(game);
  look = null;
  if (ids.length < 2) {
    hideBubble();
    return;
  }
  const result = game.submit(ids);
  if (!result.ok) {
    play('bad');
    renderer.showWrong(ids);
    $('points').textContent = spelled.length < MIN_WORD ? '3 letters or more' : 'Not in our list';
    $('bubble').classList.add('no');
    hideBubble(1000);
    return;
  }
  idle = 0;
  hint = guide = null;
  $('bubble').className = 'show ok';
  hideBubble(380);
  play('word', Math.min(9, result.length));
  for (const { power, delay } of result.blasts) play(power, delay);
  if (result.keeper) play('charge', 0.18 + result.gone.length * 0.02);
  renderer.showWord(result, PRAISE[Math.min(7, result.length)]);
  updateBar();
  saveGame(game.s);
}

function listen() {
  const spot = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  for (const surface of [canvas, ...document.querySelectorAll('.edge')]) {
    surface.addEventListener('pointerdown', (event) => {
      unlock();
      if (mode !== 'playing' || event.button > 0) return;
      // One finger spells. Another may take over from a thumb that only rests
      // on the screen, but not from a word in the making.
      if (pointer !== null && drag.path.length > 1) return;
      dropPath();
      pointer = event.pointerId;
      try { surface.setPointerCapture(pointer); } catch { /* the finger has already lifted */ }
      moveTo(...spot(event));
    });
    surface.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointer || mode !== 'playing') return;
      const events = event.getCoalescedEvents?.() ?? [];
      for (const step of events.length ? events : [event]) moveTo(...spot(step));
    });
    surface.addEventListener('pointerup', (event) => {
      unlock();
      if (event.pointerId !== pointer || mode !== 'playing') return;
      moveTo(...spot(event));
      letGo();
    });
    // Safari took the touch away (a call, say). They did not choose to let go.
    surface.addEventListener('pointercancel', (event) => {
      if (event.pointerId === pointer) dropPath();
    });
    // Stop Safari treating a drag as a scroll, a zoom, a swipe back or, when a
    // finger rests, a reason to bring up its magnifier.
    for (const type of ['touchstart', 'touchmove', 'touchend']) {
      surface.addEventListener(type, (event) => {
        if (event.cancelable) event.preventDefault();
      }, { passive: false });
    }
  }
  // Elsewhere, only a card too tall for the screen may scroll.
  document.addEventListener('touchmove', (event) => {
    const screen = event.target.closest?.('.screen');
    if (event.cancelable && !(screen && screen.scrollHeight > screen.clientHeight)) event.preventDefault();
  }, { passive: false });
  // iPhones only show a button as pressed when something listens for touches.
  document.body.addEventListener('touchstart', () => {}, { passive: true });
  for (const type of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }

  // The second half of a double tap must not press a button on the next screen.
  const tooSoon = () => performance.now() - openedAt < 350;
  const tap = (id, run) => $(id).addEventListener('click', () => {
    if (tooSoon()) return;
    unlock();
    play('tap');
    run();
  });
  tap('play', () => {
    if (!lexicon) location.reload();
    else if ($('continue').hidden || isSure($('play'))) newGame();
  });
  tap('continue', () => begin(loadGame()));
  tap('menu-help', () => showHelp(showMenu));
  tap('paused-help', () => showHelp(() => show('paused')));
  tap('help-done', () => helpThen?.());
  tap('pause', pause);
  tap('resume', resume);
  tap('restart', () => isSure($('restart')) && newGame());
  tap('quit', showMenu);
  tap('again', newGame);
  tap('over-menu', showMenu);
  tap('share', share);
  for (const button of document.querySelectorAll('.sound')) {
    button.addEventListener('click', () => {
      if (tooSoon()) return;
      remember({ sound: !record.sound });
      setSound(record.sound);
      unlock();
      showSound();
      play('tap');
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause();
      hush();
    } else {
      unlock();
      if (lexicon) paint();
      settle();
      checkForNewVersion();
    }
  });
  window.addEventListener('pagehide', pause);
  for (const type of ['resize', 'orientationchange', 'pageshow']) window.addEventListener(type, settle);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'p') (mode === 'paused' ? resume : pause)();
  });
}

function showSound() {
  for (const button of document.querySelectorAll('.sound')) {
    button.textContent = record.sound ? 'Sound on' : 'Sound off';
    button.setAttribute('aria-pressed', String(record.sound));
  }
}

// --------------------------------------------------------------- the frame

/** A short word for someone who is new or stuck. */
function findHint() {
  const words = game.words({ max: 4 }).filter(({ word, path: ids }) => lexicon.suggests(word)
    && ids.every((id) => game.find(id).tile.power !== 'queen'));
  const longer = words.filter(({ word }) => word.length === 4);
  const pool = longer.length && Math.random() < 0.4 ? longer : words;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)].path : null;
}

function help(dt) {
  if (pointer !== null) return;
  idle += dt;
  const present = (ids) => ids.every((id) => game.find(id));
  // First ever word: a fingertip shows the move. After that, a nudge at most.
  if (!record.games && !game.s.words) {
    if (guide) guide.age += dt;
    if (idle > 1.8 && (!guide || !present(guide.ids))) {
      const ids = findHint();
      guide = ids && { ids, age: 0 };
    }
    return;
  }
  if (hint) {
    hint.age += dt;
    if (hint.age > 3.2 || !present(hint.ids)) hint = null;
  } else if (idle > 14) {
    const ids = findHint();
    hint = ids && { ids, age: 0 };
  }
}

function react(event) {
  if (event.type === 'drop') renderer.onDrop(event);
  else if (event.type === 'land') {
    renderer.onLand(event);
    if (event.speed > 6) play('land');
  } else if (event.type === 'level') {
    setTimeout(() => play('level'), 380);
    renderer.onLevel();
    renderer.float(`Level ${event.level}`, renderer.width / 2, renderer.top + renderer.cell * 2.5, { size: 46, color: '#fff', life: 1.6, rise: 30, delay: 0.9 });
    setSky(event.level);
  } else if (event.type === 'full') {
    beat = 0;
  } else if (event.type === 'over') finish();
}

let frameId = 0;
let before = 0;
let lag = 0; // how often frames have been late recently, 0 to 1
let trial = 0; // seconds of drawing fewer pixels, to see if it helps

/**
 * If frames keep coming late, draw fewer pixels instead of stuttering. Go back
 * if that makes no difference: in Low Power Mode, for one, Safari holds every
 * page to 30 frames a second.
 */
function keepUp(gap) {
  if (gap > 0.25 || trial > 4) return;
  lag += ((gap > 0.022 ? 1 : 0) - lag) * 0.02;
  if (trial) {
    trial += gap;
    if (trial <= 4 || lag < 0.5) return;
    renderer.sharpest = 3;
  } else {
    if (lag < 0.75) return;
    trial = gap;
    lag = 0.5;
    renderer.sharpest = 2;
  }
  layout();
}

function wake() {
  if (!frameId) {
    before = performance.now();
    frameId = requestAnimationFrame(frame);
  }
}

function frame(now) {
  frameId = 0;
  const gap = (now - before) / 1000;
  const dt = Math.min(0.05, Math.max(0, gap));
  before = now;
  keepUp(gap);

  if (mode === 'playing') {
    game.update(dt, { busy: drag.path.length > 1 });
    const { events } = game;
    game.events = [];
    for (const event of events) react(event);
  }
  if (mode === 'playing') {
    help(dt);
    if (game.s.full) {
      const left = Math.max(0, game.s.grace / TUNING.grace);
      beat -= dt;
      if (beat <= 0) {
        play('beat', left);
        beat = 0.45 + 0.55 * left;
      }
    }
    if (shown !== game.s.score) {
      shown = Math.min(game.s.score, shown + Math.max(1, (game.s.score - shown) * Math.min(1, dt * 9)));
      $('score').textContent = number(Math.round(shown));
    }
  }
  if (mode === 'over') {
    overFor += dt;
    $('score').textContent = number(game.s.score);
  }

  if (mode === 'menu') renderer.drawTitle(logoSpace, dt);
  else {
    const dragging = pointer !== null;
    renderer.draw(game, { path: drag.path, ok: Boolean(look?.ok), hint, guide: dragging ? null : guide, over: overFor, blank: mode === 'paused' }, dt);
  }

  // Nothing moves on a paused or finished board, so let the phone rest.
  const still = mode === 'paused' || (mode === 'over' && overFor > 2.5) || document.hidden;
  if (!still && !frameId) frameId = requestAnimationFrame(frame);
}

// ------------------------------------------------------------ new versions
// sw.js keeps an offline copy and says when it has fetched a newer one. Switch
// to it on the start screen, never in the middle of a game.

const OFTEN = 10 * 60 * 1000;
let newer = false;
let checked = Date.now();
let worker = null; // its registration

function useNewVersion() {
  if (!newer || $('menu').hidden) return;
  try {
    // A note to self, so that no mistake here can ever reload in a loop.
    if (Date.now() - Number(sessionStorage.getItem('buzzfall.reloaded')) < OFTEN) return;
    sessionStorage.setItem('buzzfall.reloaded', String(Date.now()));
  } catch {
    return;
  }
  location.reload();
}

/** A game on the Home Screen can stay open for days, so look now and then. */
function checkForNewVersion() {
  if (!worker || Date.now() - checked < OFTEN) return;
  checked = Date.now();
  worker.update().catch(() => {});
  worker.active?.postMessage('check');
}

function goOffline() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && !location.search.includes('sw')) return;
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data !== 'updated') return;
    newer = true;
    useNewVersion();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then((registration) => { worker = registration; }, () => {});
}

// ------------------------------------------------------------------- begin

setSound(record.sound);
showSound();
listen();
goOffline();
start();

// For the automated browser checks, and for poking around: add ?debug.
if (new URLSearchParams(location.search).has('debug')) {
  window.buzzfall = {
    renderer, record, begin, pause, resume, layout,
    get game() { return game; },
    get mode() { return mode; },
    get path() { return drag?.path ?? []; },
    get lexicon() { return lexicon; },
  };
}
