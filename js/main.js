// The page: where you are, touch, and the frame loop. The rules live in
// engine.js, drawing in render.js, the row at the top in hud.js and what the
// cards say in cards.js.

import { hush, play, setSound, unlock } from './audio.js';
import * as cards from './cards.js';
import { Drag } from './drag.js';
import { Game, RIPPLE, lettersFor } from './engine.js';
import { Fx } from './fx.js';
import { goalText } from './goals.js';
import * as hud from './hud.js';
import { icon } from './icons.js';
import { LEVEL_COUNT, easier, isHard, levelAt, parseLevel } from './levels.js';
import { Lexicon } from './lexicon.js';
import { MapView, PER_WORLD, worldOf } from './map.js';
import { $, forgetPictures, middle, number } from './pictures.js';
import { rankFor } from './ranks.js';
import { LANE, Renderer, SPARK } from './render.js';
import {
  allStars, catchUp, failed, finished, hasPlayed, loadGame, lossesOn, met, nextLevel, progress, record, remember, reset, saveGame, starsFor, starsOf,
} from './store.js';
import { WORLDS } from './worlds.js';

const PRAISE = { 5: 'Sweet!', 6: 'Bee-autiful!', 7: 'Un-bee-lievable!' };
// Said once, when the player makes the first of each: "4 letters: Honey!"
const FIRST = {
  honey: ['Honey!', 'Use it for double points'],
  bomb: ['a Bomb!', 'Use it to blow up what is near'],
  bolt: ['Lightning!', 'Use it to clear three lines'],
  queen: ['the Queen!', 'She is any letter you like'],
};

const canvas = $('board');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new Renderer(canvas, { calm });
const fx = new Fx($('fx'), { calm });
const map = new MapView($('map-land'), { onPick: pick, isHard, calm, onLocked: () => play('bad') });

let lexicon = null;
let game = null;
let place = 'home'; // home, map or board
let mode = ''; // on the board: playing, paused, ending (it is decided) or done
let card = null; // the card on top
let under = null; // the one below it, while looking something up
let stage = null; // the level on the card
let visit = 0; // goes up with every change of place
let world = -1;

let drag = null; // the letters picked so far
let look = null; // what they spell
let pointer = null; // the finger being followed
let last = null; // its previous position
let refused = null; // the letter under it, when that does not touch the last one
let idle = 0; // seconds since the last word
let hint = null;
let guide = null;
let helpers = []; // where the letters were that helped the goal along
let wax = []; // the cells that still had honey when we last looked
let lostFor = null; // seconds since the hive was lost
let restFor = 0; // seconds since anything last moved
let tally = null; // the score counting up on the card of a win
let beat = 0;
let coachFor = 0; // seconds that the hint at the panel stays
let legendFits = false;
let unloaded = false; // the words did not arrive
let openedAt = -Infinity; // when the screen last changed
let logoSpace = { top: 60, height: 260 }; // where the start screen leaves room
const rolled = new Set(); // levels whose perks have been revealed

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
  paintHome();
  layout();
  try {
    await load();
  } catch {
    unloaded = true;
  }
  if (place === 'home') paintHome();
  setTimeout(() => place === 'home' && updateMap(), 400); // so that it opens at once
}

/** Paint all the artwork afresh: the font has come, or Safari lost some. */
function paint() {
  forgetPictures();
  hud.paintLegend();
  if (card === 'help') cards.help();
  renderer.repaint();
  layout();
}

// ------------------------------------------------------------------ layout

function layout() {
  if (document.hidden) return; // iOS turns hidden pages about for its own ends
  if (window.scrollY) window.scrollTo(0, 0);
  const width = $('app').clientWidth;
  const height = $('app').clientHeight;
  if (!width || !height) return;
  if ($('turn').offsetParent) pause(); // the phone is on its side
  const bar = $('todo').getBoundingClientRect().bottom;
  const safe = parseFloat(getComputedStyle($('sky')).paddingBottom) || 0;
  renderer.layout({ width, height, top: bar + 2, bottom: height - Math.max(safe + 6, 22) }); // clear of the .tint
  hud.refit();

  // The word being spelled goes above the bees where there is room, with the
  // reminder of the powers. Otherwise it covers them, but never the challenges.
  const space = renderer.top - renderer.cell * LANE - bar;
  const isRoomy = space > 54;
  legendFits = space > 44;
  $('legend').style.top = `${bar + (space - 38) / 2}px`;
  $('bubble').style.top = `${isRoomy ? bar + (space - 50) / 2 : bar + 5}px`;
  $('app').classList.toggle('compact', !isRoomy);
  $('legend').hidden = !(place === 'board' && legendFits);

  // The landmarks of a world peep out just above the comb.
  const unit = Math.max(width, 420) / 400;
  const lift = place === 'board' ? height - renderer.top - 155 * unit : 0;
  $('scene').style.setProperty('--lift', `${Math.max(safe, lift)}px`);

  const { top, height: room } = document.querySelector('.logo-space').getBoundingClientRect();
  if (room) logoSpace = { top, height: room };
  wake();
}

/** Safari's first answer after a launch or a turn can be wrong. Ask again. */
function settle() {
  layout();
  setTimeout(layout, 150);
  setTimeout(layout, 600);
}

/** Sky, landmarks and colours. */
function setWorld(i) {
  if (world === i) return;
  world = i;
  const { sky, ground, scene } = WORLDS[i];
  const { style } = document.documentElement;
  for (const key of ['sky1', 'sky2', 'sun', 'stars', 'clouds']) style.setProperty(`--${key}`, sky[key]);
  style.setProperty('--sun-y', sky.y);
  style.setProperty('--ground', ground);
  $('scene').innerHTML = `<svg class="new" viewBox="0 0 400 260">${scene}</svg>`;
}

// ------------------------------------------------------------ getting about

/** Do something in a while, unless the player has gone elsewhere by then. */
function soon(seconds, run) {
  const here = visit;
  setTimeout(() => here === visit && run(), seconds * 1000);
}

/** Go somewhere behind a curtain of honeycomb. `prepare` gets it ready. */
async function travel(to, prepare) {
  play('whoosh');
  await fx.wipe(() => arrive(to, prepare));
}

function arrive(to, prepare) {
  visit++;
  place = to;
  fx.clear();
  open(null);
  $('home').hidden = place !== 'home';
  $('map').hidden = place !== 'map';
  $('hud').classList.toggle('off', place !== 'board');
  $('app').classList.toggle('map', place === 'map');
  $('alarm').classList.remove('on');
  $('app').classList.remove('dark');
  coach('');
  document.documentElement.style.setProperty('--dusk', 0);
  game = null;
  mode = '';
  prepare();
  if (document.hidden) pause(); // they left while the curtain was closed
  document.querySelector('meta[name=theme-color]').content = place === 'map' ? '#ffb327' : WORLDS[world].sky.sky1;
  layout();
}

const CARDS = ['card', 'paused', 'won', 'lost', 'over', 'help', 'book', 'reset'];

/** Show a card, or none. */
function open(name) {
  card = name;
  openedAt = performance.now();
  for (const id of CARDS) $(id).hidden = id !== name;
  if (name) $(name).scrollTop = 0;
  if (name !== 'card') cards.stopReels();
  map.rest(Boolean(name));
}

/** Instructions or the perk book, over whatever is open. */
function lookUp(name) {
  under = card;
  cards[name]();
  open(name);
}

function back() {
  open(under);
  under = null;
}

/** The second half of a double tap must not press a button on the next screen. */
const tooSoon = () => fx.wiping || performance.now() - openedAt < 350;

/** The game in progress, or null. @param {'endless' | 'level'} kind */
function saved(kind) {
  const game = lexicon && Game.restore(lexicon, loadGame(kind));
  return game && Boolean(game.s.stage) === (kind === 'level') ? game : null;
}
const newSeed = () => crypto.getRandomValues(new Int32Array(1))[0];

// -------------------------------------------------------- the start screen

const goHome = () => travel('home', paintHome).then(useNewVersion);

function paintHome() {
  const level = saved('level');
  const n = level ? level.s.stage.n : nextLevel();
  const stuck = unloaded || performance.now() > 12000; // as in index.html
  $('play').disabled = !lexicon && !stuck;
  $('play').textContent = lexicon ? 'Play' : stuck ? 'Tap to try again' : 'Loading…';
  const endless = saved('endless');
  const more = endless?.s.words ? `Go on from ${number(endless.s.score)}` : record.best ? `Best ${number(record.best)}` : 'How long can you last?';
  $('endless').hidden = !lexicon;
  $('endless').innerHTML = `Endless<small>${more}</small>`;
  $('rank').hidden = !allStars();
  $('rank').innerHTML = `${icon('star')}${allStars()}<span>${rankFor(allStars()).name}</span>`;
  const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('install').hidden = !iPhone || installed;
  $('home-reset').hidden = !hasPlayed();
  setWorld(worldOf(n));
}

/** All progress goes, and the game is as new. */
function startAfresh() {
  reset();
  rolled.clear();
  goHome();
}

/** How many stars to the next title. */
function showNextRank() {
  const { next, left } = rankFor(allStars());
  if (!next) return;
  $('rank').innerHTML = `${left} more ${icon('star')}<span>for ${next}</span>`;
  soon(3, () => place === 'home' && paintHome());
}

// ----------------------------------------------------------------- the map

const updateMap = () => map.update({ stars: progress.stars, current: nextLevel() });

/**
 * @param {object} [news]
 * @param {number} [news.won] a level finished just now for the first time
 * @param {number} [news.from] the level played just now
 * @param {boolean} [news.onward] show the next level right away
 */
async function goToMap({ won = 0, from = 0, onward = false } = {}) {
  const level = saved('level');
  const n = level ? level.s.stage.n : nextLevel();
  await travel('map', () => {
    $('map-stars').innerHTML = `${icon('star')}${allStars()}`;
    $('map-play').innerHTML = `${level ? 'Continue' : 'Play'}<small>Level ${n}</small>`;
    $('map-find').hidden = true;
    if (won) map.update({ stars: progress.stars.slice(0, won - 1), current: won });
    else updateMap();
    map.goTo(won || from || n);
  });
  const here = visit;
  const quiet = openedAt; // whoever opens something meanwhile has other plans
  if (won) {
    updateMap();
    play('fly', 0.2);
    play('unlock_level', 1.15);
    await map.advance(won);
  }
  if (onward && here === visit && quiet === openedAt) openLevel(n);
}

/** A level was tapped. */
function pick(n) {
  if (tooSoon() || card) return;
  unlock();
  play('tap');
  if (saved('level')?.s.stage.n === n) playOn('level');
  else openLevel(n);
}

/** Offer a button back to the player's own level when that is out of sight. */
function lookForLevel() {
  const { top, bottom } = $('map-land').querySelector('.map-now')?.getBoundingClientRect() ?? {};
  $('map-find').hidden = top === undefined || (bottom > 60 && top < innerHeight - 60);
  $('map-find').firstElementChild.style.rotate = bottom > 60 ? '-90deg' : '90deg'; // the arrow points left
}

/** The level, with a little help for someone who keeps losing it. */
const prepare = (n) => easier(levelAt(n), lossesOn(n), starsOf(n) > 0);

/** The level of a game in progress that playing level n would end, or undefined. */
function inTheWay(n) {
  const other = saved('level')?.s.stage.n;
  return other === n ? undefined : other;
}

function openLevel(n) {
  stage = prepare(n);
  relabel($('card-play'), 'Play');
  cards.level(stage, { stars: starsFor(n), reels: !calm && !rolled.has(n) && !starsOf(n), other: inTheWay(n) });
  rolled.add(n);
  met(stage.perks.map((perk) => perk.split(':')[0]));
  open('card');
  play('card');
}

// ----------------------------------------------------------- playing a game

const kind = () => (game.s.stage ? 'level' : 'endless');
const save = () => saveGame(kind(), game.s);

const playLevel = (level) => travel('board', () => begin(Game.create(lexicon, { seed: newSeed(), stage: level })));
const playOn = (which) => travel('board', () => begin(saved(which) ?? Game.create(lexicon, { seed: newSeed() })));

/** @param {Game} next a new game, or one that goes on */
function begin(next) {
  game = next;
  mode = 'playing';
  const { s, rules } = game;
  const where = s.stage ? worldOf(s.stage.n) : (s.level - 1) % WORLDS.length;
  setWorld(where);
  renderer.reset();
  renderer.setStage({ world: where, closed: rules.closed, rows: rules.rows, dry: s.goal?.type === 'wax' });
  drag = new Drag(game);
  look = pointer = last = hint = guide = lostFor = tally = null;
  idle = restFor = 0;
  wax = [...(s.goal?.cells ?? [])];
  hud.begin(game, s.stage ? starsFor(s.stage.n) : []);
  $('alarm').classList.toggle('on', s.full);
  if (s.time > 0.5) return;
  if (s.stage && !record.taught.includes('stars')) {
    soon(3, () => {
      if (mode !== 'playing') return; // the next time, then
      remember({ taught: [...record.taught, 'stars'] });
      coach('Each one is a star. The goal ends the level, so do the purple ones too!');
    });
  }
  if (!s.stage) renderer.announce('Endless', 'How long can you last?', { delay: 0.5 });
  else renderer.announce(goalText(s.goal, true), `Level ${s.stage.n}`, { delay: 0.5, life: 2.4 });
  if (rules.place === 'left' || rules.place === 'right') play('wind', 0.6);
}

function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  dropPath();
  save();
  relabel($('restart'), 'Start over');
  cards.pause(game, game.s.stage ? starsFor(game.s.stage.n) : []);
  open('paused');
  wake(); // one more frame, to blank the letters
}

function resume() {
  if (mode !== 'paused') return;
  mode = 'playing';
  open(null);
  paint();
}

/** Buttons that would throw away a game ask for a second tap. */
function relabel(button, text) {
  button.textContent = text;
  delete button.dataset.sure;
}

function isSure(button) {
  if (button.dataset.sure) return true;
  button.textContent = 'Tap again';
  button.dataset.sure = 'yes';
  openedAt = performance.now(); // a quick double tap does not count
  return false;
}

function restart() {
  const { s } = game;
  if (s.stage) {
    playLevel(prepare(s.stage.n));
    return;
  }
  if (s.words) keepScore(s);
  saveGame('endless', null);
  playOn('endless');
}

function keepScore({ score }) {
  catchUp(); // the progress may have been reset in another window
  remember({ best: score, games: record.games + 1 }); // that keeps the better one
}

// ------------------------------------------------------------ how it ends

function endGame() {
  mode = 'ending';
  dropPath();
  hint = guide = null;
  $('alarm').classList.remove('on');
  coach('');
}

function win() {
  endGame();
  const { s } = game;
  const { n } = s.stage;
  const news = { n, stars: game.stars, before: starsFor(n), rank: rankFor(allStars()).name };
  news.first = finished(n, news.stars);
  saveGame('level', null);
  renderer.onWon(game);
  // Give the last word its moment, and a challenge done with it its bang.
  const busy = renderer.busyFor + 0.55;
  soon(busy, () => {
    play('goalDone');
    hud.earn(0);
    renderer.announce('Level done!', '', { size: 50, color: '#ffe169', life: 1.5 });
  });
  soon(busy + 1.1, () => {
    const left = game.finale();
    const seconds = renderer.onFinale(left);
    left.slice(0, 40).forEach((_, i) => play('pop', i, (i * seconds) / left.length));
    // The last letters may have made the points for a challenge.
    news.stars.forEach((is, i) => is && soon(seconds + 0.3, () => hud.earn(i)));
    soon(seconds + 0.75, () => showWin(news));
  });
}

function showWin({ n, stars, before, first, rank: last }) {
  mode = 'done';
  const { name } = rankFor(allStars());
  const rank = name === last ? '' : name;
  const missing = stars.filter((is, i) => !is && !before[i]).length;
  const world = first && n % PER_WORLD === 0 ? n / PER_WORLD : 0;
  cards.won(game, {
    stars,
    before,
    world,
    rank,
    note: world && n === LEVEL_COUNT ? `You beat all ${n} levels! The map goes on.`
      : world ? `You made it through ${WORLDS[worldOf(n)].name}!`
        : rank ? '' : missing ? `Play again for the star${missing > 1 ? 's' : ''} you missed. You keep the others.` : 'All three stars!',
  });
  $('next').dataset.won = first ? n : '';
  tally = 0;
  open('won');
  play('win');
  soon(0.95, () => fx.confetti());
  if (world) soon(2.1, () => fx.confetti({ power: 1.15 }));
  const landing = [0, 1, 2].filter((i) => stars[i]);
  landing.forEach((i, k) => soon(0.4 + k * 0.5, () => slam($('won-stars').children[i].firstElementChild, () => play('star', k + 1))));
  if (rank) soon(0.6 + landing.length * 0.5, () => slam($('won-rank'), () => play('rank')));
}

/** A star or a new rank lands on the card of a win. */
function slam(el, sound) {
  el.classList.add('on', 'slam');
  soon(calm ? 0 : 0.26, () => {
    sound();
    const { x, y } = middle(el);
    fx.rays(x, y, { color: '#ffb327', radius: 120, life: 1.1 });
    fx.burst(x, y);
    fx.ring(x, y);
  });
}

function lose(why) {
  endGame();
  lostFor = 0;
  renderer.onOver();
  const { s } = game;
  const hiding = game.words({ min: 4, max: 9, plain: true })
    .map(({ word }) => word)
    .filter((word) => lexicon.suggests(word))
    .sort((a, b) => b.length - a.length)[0];
  saveGame(kind(), null);
  if (!s.stage) {
    play('over');
    const { best, games } = record;
    keepScore(s);
    soon(1.5, () => {
      mode = 'done';
      const isBest = s.score > best && games > 0;
      cards.over(game, { best: Math.max(best, s.score), isBest, hiding });
      $('share').hidden = !navigator.share;
      open('over');
      if (isBest) play('best');
    });
    return;
  }
  play('lose');
  failed(s.stage.n);
  const { help, goal } = prepare(s.stage.n);
  const tip = goalText(goal) !== goalText(s.stage.goal) ? 'Next time the goal is a little smaller.'
    : help ? 'Next time a Queen will come to help.'
      : hiding ? `Still hiding in the hive: <b>${hiding}</b>` : '';
  soon(1.6, () => {
    mode = 'done';
    cards.lost(game, why, tip);
    open('lost');
    play('card');
  });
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

// ------------------------------------------------------------------- touch

function changed(how) {
  const was = look;
  look = game.preview(drag.path);
  if (helps(look) && !helps(was)) play('challenge');
  else if (look.ok && !was?.ok) play('valid');
  play(how, drag.path.length - 1);
  if (how === 'pick') renderer.onPick(drag.path.at(-1));
  hint = null;
  hud.showWord(look);
}

/** Does this word do anything for a challenge? */
const helps = (word) => Boolean(word?.ok && word.asks.some(Boolean));

function dropPath() {
  pointer = last = null;
  if (drag.path.length) hud.hideWord();
  drag = new Drag(game);
  look = null;
}

/** The finger is at (x, y): add, undo or ignore the letter there. */
function touchAt(x, y) {
  const hit = renderer.tileNear(game, x, y, drag.path.length ? 0.43 : 0.62);
  const change = hit && drag.touch(hit.tile.id, hit.distance < 0.28);
  if (hit?.tile.id !== refused) refused = null;
  if (change === 'far') refuse(hit.tile.id);
  else if (change) changed(change);
}

/** A letter that does not touch the last one says no, once each time the finger comes to it. */
function refuse(id) {
  if (refused) return;
  refused = id;
  renderer.showWrong([id]);
  renderer.onPick(drag.path.at(-1)); // this is the one to go on from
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
  const { path: ids, missed } = drag;
  pointer = last = null;
  drag = new Drag(game);
  look = null;
  if (ids.length < 2) {
    hud.hideWord();
    return;
  }
  const result = game.submit(ids);
  if (!result.ok) {
    play(result.strict ? 'strict' : 'bad');
    renderer.showWrong(ids);
    const why = missed ? 'Letters must touch' : result.why;
    hud.refuseWord(result.strict ? `${why} +${game.rules.strict} letters` : why);
    return;
  }
  idle = 0;
  hint = guide = null;
  hud.acceptWord();
  play('word', Math.min(9, result.length));
  for (const { power, delay } of result.blasts.slice(0, 8)) play(power, delay);
  if (result.power) play('charge', result.spots.length * RIPPLE + SPARK - 0.05);
  if (result.thawed.length) play('thaw', 0.1);
  const broken = result.gone.find(({ cause }) => cause === 'crack');
  if (broken) play(broken.tile.what === 'goo' ? 'goo' : 'crack', 0.12);
  if (result.boom) play('boom', result.boom.delay - 0.16); // it draws breath first

  const praise = PRAISE[Math.min(7, result.length)] ?? (result.streak > 2 ? `${result.streak} in a row!` : '');
  if (result.streak > 2) play('streak', Math.min(8, result.streak - 2));
  renderer.showWord(result, praise);
  const { goal } = game.s;
  if (goal) {
    helpers = goal.type === 'spell' ? result.filled.map(({ place: at, spot }) => ({ ...renderer.spot(spot), place: at }))
      : [renderer.spot(result.spots.at(-1))];
  }
  const { power } = result;
  const isCalm = !result.boom && !result.levels && !game.s.over; // or there is too much else to see: next time
  if (power && isCalm && !record.taught.includes(power)) {
    remember({ taught: [...record.taught, power] });
    const [name, use] = FIRST[power];
    renderer.announce(`${lettersFor(power, game.rules)} letters: ${name}`, use, { size: 34, life: 2.6, delay: 0.5 });
  }
  hud.advance(renderer.spot(result.spots.at(-1)), result.boom ? result.boom.delay + 0.3 : 0.05, result.asks);
  if (result.boom) challengeDone();
  save();
}

function challengeDone() {
  coach('');
  if (!record.taught.includes('challenge')) remember({ taught: [...record.taught, 'challenge'] });
  if (!game.s.stage) hud.offer(); // it has gone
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
      if (event.pointerId === pointer && mode === 'playing') dropPath();
    });
    // Stop Safari treating a drag as a scroll, a zoom, a swipe back or, when a
    // finger rests, a reason to bring up its magnifier.
    for (const type of ['touchstart', 'touchmove', 'touchend']) {
      surface.addEventListener(type, (event) => {
        if (event.cancelable) event.preventDefault();
      }, { passive: false });
    }
  }
  // Elsewhere, only the map and cards too tall for the screen may scroll.
  document.addEventListener('touchmove', (event) => {
    const area = event.target.closest?.('#map-land, #book-badges, .screen');
    if (event.cancelable && !(area && area.scrollHeight > area.clientHeight)) event.preventDefault();
  }, { passive: false });
  // iPhones only show a button as pressed when something listens for touches.
  document.body.addEventListener('touchstart', () => {}, { passive: true });
  for (const type of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }

  // The letters of the title are there to be poked.
  $('home').addEventListener('pointerdown', ({ target, clientX, clientY }) => {
    if (target.closest('button')) return;
    unlock();
    const letter = renderer.poke(clientX, clientY);
    if (letter >= 0) play('pop', letter * 3);
  });

  const tap = (id, run) => $(id).addEventListener('click', () => {
    if (tooSoon()) return;
    unlock();
    play('tap');
    run();
  });
  tap('play', () => (lexicon ? goToMap() : location.reload()));
  tap('endless', () => playOn('endless'));
  tap('rank', showNextRank);
  tap('home-book', () => lookUp('book'));
  tap('home-help', () => lookUp('help'));
  tap('home-reset', () => open('reset'));
  tap('reset-no', () => open(null));
  tap('reset-yes', startAfresh);
  tap('map-home', goHome);
  tap('map-book', () => lookUp('book'));
  tap('map-find', () => map.goTo(nextLevel(), true));
  tap('map-play', () => {
    if (saved('level')) playOn('level');
    else openLevel(nextLevel());
  });
  tap('card-close', () => open(null));
  tap('card-play', () => (!inTheWay(stage.n) || isSure($('card-play'))) && playLevel(stage));
  for (const id of ['pause', 'todo']) tap(id, pause);
  tap('resume', resume);
  tap('restart', () => isSure($('restart')) && restart());
  tap('quit', () => (game.s.stage ? goToMap() : goHome()));
  tap('paused-help', () => lookUp('help'));
  tap('next', () => goToMap({ won: Number($('next').dataset.won), onward: true }));
  tap('won-map', () => goToMap({ won: Number($('next').dataset.won), from: game.s.stage.n }));
  tap('won-again', () => playLevel(prepare(game.s.stage.n)));
  tap('retry', () => playLevel(prepare(game.s.stage.n)));
  tap('lost-map', () => goToMap({ from: game.s.stage.n }));
  tap('again', () => playOn('endless'));
  tap('over-home', goHome);
  tap('share', share);
  tap('help-done', back);
  tap('book-close', back);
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
  let looking = 0;
  $('map-land').addEventListener('scroll', () => {
    looking ||= requestAnimationFrame(() => { looking = 0; lookForLevel(); });
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause();
      hush();
    } else {
      unlock();
      catchUp();
      if (lexicon) paint();
      fx.repaint();
      map.repaint();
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
    button.innerHTML = icon(record.sound ? 'sound' : 'mute');
    button.setAttribute('aria-pressed', String(record.sound));
  }
}

// --------------------------------------------------------------- the frame

function help(dt) {
  idle += dt; // also while a finger is down: trying wrong words is being stuck
  if (pointer !== null) return;
  const present = (ids) => game.preview(ids).ok; // its letters may have moved or changed
  // First ever word: a fingertip shows the move. After that, a nudge at most.
  if (!record.games && !progress.stars.length && !game.s.words) {
    if (guide) guide.age += dt;
    if (idle > 1.8 && (!guide || !present(guide.ids))) {
      const ids = game.hint();
      guide = ids && { ids, age: 0 };
    }
    return;
  }
  if (hint) {
    hint.age += dt;
    if (hint.age > 3.2 || !present(hint.ids)) hint = null;
  } else if (!renderer.slides.size && idle > (game.s.full ? Math.min(5, game.rules.hintAfter) : game.rules.hintAfter)) {
    const ids = game.hint();
    hint = ids && { ids, age: 0 };
    if (!hint) idle = 0; // nothing to find: look again later, not every frame
  }
}

/** Point out something about the challenges, or nothing any more. */
function coach(text) {
  const el = $('coach');
  coachFor = text ? 8 : 0;
  el.textContent = text;
  el.hidden = !text;
  if (!text) return;
  const { x } = hud.challengeSpot();
  const half = el.offsetWidth / 2;
  const left = Math.min(Math.max(x, half + 8), $('app').clientWidth - half - 8);
  el.style.left = `${left}px`;
  el.style.setProperty('--tip', `${x - left}px`);
  el.style.top = `${$('todo').getBoundingClientRect().bottom + 12}px`;
}

/** The word being spelled lies over the hint, so it waits, and so does its time. */
function showCoach(dt) {
  if (!coachFor) return;
  if (!look) coachFor = Math.max(0, coachFor - dt);
  $('coach').hidden = Boolean(look) || !coachFor;
}

/** What each thing that happens in the game looks and sounds like. */
const REACT = {
  drop(event) {
    renderer.onDrop(event);
    if (event.power) play('charge');
  },
  land(event) {
    renderer.onLand(event);
    if (event.speed > 6) play('land');
  },
  level({ level }) {
    play('level', 0.38);
    renderer.onLevel(level);
    const next = (level - 1) % WORLDS.length;
    setWorld(next);
    renderer.setStage({ ...renderer.stage, world: next });
  },
  full() {
    beat = 0;
    $('alarm').classList.add('on');
    coach(''); // there is something more urgent to say
  },
  freed: () => $('alarm').classList.remove('on'),
  over: ({ why }) => lose(why),
  won: win,
  goal({ gained }) {
    const { type, cells } = game.s.goal;
    if (type === 'score') return;
    if (type === 'wax') {
      const left = [...cells]; // a cell with two layers is there twice
      helpers = wax.filter((cell) => !left.includes(cell) || !left.splice(left.indexOf(cell), 1))
        .map((cell) => renderer.spot({ col: Number(cell[0]), row: Number(cell[1]) }));
      wax = [...cells];
    }
    hud.collect(helpers.length ? helpers : [middle(canvas)], gained);
    helpers = [];
  },
  ask() {
    hud.offer();
    play('challenge');
    if (!record.taught.includes('challenge')) coach('Do this and the hive goes BOOM!');
  },
  /** The points for a challenge came in without a word, so with a blast of their own. */
  done() {
    hud.advance(middle(canvas), 0.64);
    challengeDone();
  },
  gild: ({ id }) => renderer.onGild(id, game),
  expired() {
    hud.offer();
    play('expired');
    coach('');
  },
  blast(event) {
    if (event.boom) play('boom', event.boom.delay - 0.16);
    else play('thunder');
    renderer.onBlast(event);
  },
  taken(event) {
    renderer.onTaken(event);
    play({ helper: 'carry', drip: 'drip', wasp: 'steal', home: 'home' }[event.by]);
    if (event.by === 'home') helpers = [renderer.spot(event)];
  },
  moves(event) {
    renderer.onMoves(event, game);
    play(event.why === 'carousel' ? 'turn' : 'shuffle');
  },
  rise: () => play('rise'),
  change({ id }) {
    renderer.flip(id);
    play('change');
  },
  stone(event) {
    renderer.onStone(event);
    play('stone');
  },
  spread(event) {
    renderer.onSpread(event);
    play('goo');
  },
  dark: () => play('dark'),
  light: () => play('light'),
  frozen() {
    play('freeze', 0.15);
    renderer.announce('Brain freeze!', '', { size: 32, color: '#dff6ff', life: 1.2, delay: 0.2 });
  },
  unfrozen: () => play('thaw'),
};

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
  if (gap > 0.25 || trial > 4 || fx.wiping) return;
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

function playFrame(dt) {
  game.update(dt, { path: drag.path });
  if (drag.path.some((id) => !game.find(id))) dropPath(); // blown up under the finger
  const { events } = game;
  game.events = [];
  for (const event of events) REACT[event.type]?.(event);
  if (mode !== 'playing') return;
  help(dt);
  showCoach(dt);
  if (game.s.full) {
    const left = Math.max(0, game.s.grace / game.rules.grace);
    beat -= dt;
    if (beat <= 0) {
      play('beat', left);
      beat = 0.45 + 0.55 * left;
    }
  }
  if (game.rules.sunset) {
    const { daylight, stage: { sun } } = game.s;
    document.documentElement.style.setProperty('--dusk', Math.round((1 - daylight / sun) * 100) / 100);
    if (daylight < 10 && Math.ceil(daylight) < Math.ceil(daylight + dt)) {
      play('beat', daylight / 10);
    }
  }
}

function showFrame(dt) {
  if (place === 'home') renderer.drawTitle(logoSpace, dt);
  if (game) {
    if (mode === 'playing' || mode === 'ending') playFrame(dt);
    if (mode !== 'paused') hud.tick(dt);
    $('app').classList.toggle('dark', game.s.dark > 0);
    if (lostFor !== null) lostFor += dt;
    if (tally !== null && tally < game.s.score) {
      tally = Math.min(game.s.score, tally + Math.max(1, game.s.score * dt * 0.75));
      $('won-score').textContent = number(tally);
    }
    renderer.draw(game, {
      path: drag.path,
      ok: Boolean(look?.ok),
      met: helps(look),
      hint,
      guide: pointer === null ? guide : null,
      over: lostFor,
      blank: mode === 'paused',
      finger: last,
    }, dt);
  }
}

function frame(now) {
  frameId = 0;
  const gap = (now - before) / 1000;
  const dt = Math.min(0.05, Math.max(0, gap));
  before = now;
  try {
    keepUp(gap);
    showFrame(dt);
  } finally { // a mistake in one frame must not stop the ones after it
    // Nothing moves on the map's own canvas, or on a paused or finished board,
    // so let the phone rest.
    restFor = mode === 'done' ? restFor + dt : 0;
    const still = place === 'map' || mode === 'paused' || restFor > 3 || document.hidden;
    $('app').classList.toggle('still', still && place === 'board');
    if (!still && !frameId) frameId = requestAnimationFrame(frame);
  }
}

// ------------------------------------------------------------ new versions
// sw.js keeps an offline copy and says when it has fetched a newer one. Switch
// to it on the start screen, never in the middle of a game.

const OFTEN = 10 * 60 * 1000;
let newer = false;
let checked = Date.now();
let worker = null; // its registration

function useNewVersion() {
  if (!newer || place !== 'home' || card || fx.wiping) return;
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

for (const [id, name] of Object.entries({
  'home-book': 'book', 'home-help': 'help', 'paused-help': 'help', 'map-home': 'home', 'map-book': 'book', 'map-find': 'back', 'card-close': 'close', 'book-close': 'close',
})) $(id).innerHTML = icon(name);
hud.setUp(fx);
setSound(record.sound);
showSound();
listen();
goOffline();
// Ask Safari to keep the stars when the phone runs short of room. Elsewhere
// this could put a question on the screen.
if ('standalone' in navigator) navigator.storage?.persist?.().catch(() => {});
start();

// For the automated browser checks, and for poking around: add ?debug.
if (new URLSearchParams(location.search).has('debug')) {
  window.buzzfall = {
    renderer, record, progress, map, fx, pause, resume, layout, openLevel, goToMap, goHome,
    levelAt, parseLevel,
    /** Go straight to a board: a saved state, or a new game of a level (see levels.js) or without end. */
    begin: (state, level = null) => arrive('board', () => begin((state && Game.restore(lexicon, state))
      || Game.create(lexicon, { seed: newSeed(), stage: level }))),
    get game() { return game; },
    get place() { return place; },
    get mode() { return mode; },
    get card() { return card; },
    get path() { return drag?.path ?? []; },
    get lexicon() { return lexicon; },
  };
}
