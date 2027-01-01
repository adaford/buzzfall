// What the cards say: a level before you play it, the pause, the result, the
// instructions and the perk book.

import { play } from './audio.js';
import { POWER_NAMES, challengeText } from './challenges.js';
import { fewestFor, lettersFor, powersWith } from './engine.js';
import { clock, goalText } from './goals.js';
import { badge, icon } from './icons.js';
import { PERKS, describe, rulesFor } from './perks.js';
import { $, BIG_STAR, number, task, tilePicture } from './pictures.js';
import { knowsStars, progress, record } from './store.js';

const POWER_TEXT = {
  bomb: 'Bomb: pops the letters around it',
  bolt: 'Lightning: clears three lines',
  queen: 'Queen: any letter you like, and clears the hive',
};
const REEL = 9; // badges that roll past before the right one

/** A perk as it might be on a level: with a letter, if it has one. */
const example = (id) => (PERKS[id].letters ? `${id}:${PERKS[id].letters[0]}` : id);
const anyPerk = () => example(Object.keys(PERKS)[Math.floor(Math.random() * Object.keys(PERKS).length)]);
/** What each of the three stars of a level is for. */
const conditions = ({ goal, asks }) => [goalText(goal), ...asks.map(challengeText)];
const kindOf = (i) => (i ? 'ask' : 'goal');
/** How to get the power letter of a challenge if the player never made one, or else those that the goal asks for. */
function howToGet({ goal, asks, perks }) {
  const rules = rulesFor(perks);
  const { power } = asks.find((ask) => ask.power && !record.taught.includes(ask.power)) ?? {};
  const from = power && lettersFor(power, rules);
  if (power) return `${from === 8 ? 'An' : 'A'} ${from}-letter word makes a ${POWER_NAMES[power]}.`;
  return goal.type === 'powers' && `${fewestFor(rules)}+ letter words make power letters.`;
}
const goalLine = (goal) => `${icon(goal.type, goal.words?.[0][0])}<span>${goalText(goal)}</span>`;

function perkLines(perks, { fresh = [], reels = false } = {}) {
  return perks.map((perk) => {
    const { id, kind, name, text } = describe(perk);
    const strip = reels ? Array.from({ length: REEL }, () => badge(anyPerk())).join('') : '';
    return `<li class="${kind}${fresh.includes(id) ? ' new' : ''}${reels ? ' spin' : ''}">
      <div class="reel"><div>${strip}${badge(perk)}</div></div><div><b>${name}</b><p>${text}</p></div></li>`;
  }).join('');
}

// ------------------------------------------------------------- the level

let spin = 0; // goes up to stop the reels

/**
 * @param {object} stage from levels.js, with `help` for someone who is stuck
 * @param {object} options
 * @param {boolean[]} options.stars which ones it has given before
 * @param {boolean} options.reels roll the perks in
 * @param {number} [options.other] the level of a game that playing this one ends
 */
export function level(stage, { stars, reels, other }) {
  const { n, hard, perks, help = [] } = stage;
  const fresh = perks.map((perk) => describe(perk).id).filter((id) => !progress.seen.includes(id));
  $('card').classList.toggle('hard', hard);
  $('card-title').textContent = hard ? `Hard level ${n}` : `Level ${n}`;
  $('card-todo').innerHTML = conditions(stage).map((text, i) => task(kindOf(i), text, { done: stars[i] })).join('');
  $('card-perks').innerHTML = perkLines(perks, { fresh, reels });
  const tips = [
    howToGet(stage),
    !knowsStars() && 'The goal ends the level, so do the purple ones on the way!',
    help.length && 'A Queen will come when the hive fills up.',
    other && `This ends your game of level ${other}.`,
  ].filter(Boolean);
  $('card-tip').innerHTML = tips.join('<br>');
  $('card-tip').hidden = !tips.length;
  stopReels();
  if (reels) roll(perks);
}

/** The card is closed: no more sounds from it. */
export function stopReels() {
  spin++;
}

/** Let the reels roll, and stop them one after another. */
function roll(perks) {
  const mine = spin;
  perks.forEach((perk, i) => {
    const line = $('card-perks').children[i];
    const duration = 620 + i * 330;
    const { finished } = line.querySelector('.reel > div').animate(
      [{ transform: 'translateY(0)' }, { transform: `translateY(${(-100 * REEL) / (REEL + 1)}%)` }],
      { duration, delay: 280, easing: 'cubic-bezier(.2, .5, .3, 1)', fill: 'both' },
    );
    if (i === perks.length - 1) {
      for (let at = 0; at < duration; at += 60 + at * 0.09) setTimeout(() => spin === mine && play('roll'), 280 + at);
    }
    finished.then(() => {
      if (spin !== mine) return;
      line.classList.remove('spin');
      play('slot', describe(perk).kind);
    }, () => {}); // taken away before it stopped
  });
}

// ------------------------------------------------------------- the pause

/** How far along something to do is, in a few characters. */
function soFar({ type, kind, have, need, at, words }) {
  if (type === 'spell' && words.length > 1) return `${at}/${words.length}`;
  if (type === 'hold') return `${clock(need - have)} left`;
  if (kind === 'score' || type === 'score') return `${number(have)}`;
  return need > 1 ? `${Math.floor(have)}/${need}` : '';
}

/** @param {boolean[]} owned the stars that the player has already */
export function pause({ s }, owned) {
  $('paused-title').textContent = s.stage ? `Level ${s.stage.n}` : 'Paused';
  $('paused-todo').innerHTML = s.stage ? conditions(s).map((text, i) => {
    const what = i ? s.asks[i - 1] : s.goal;
    return task(kindOf(i), text, { done: what.done, owned: owned[i], count: what.done ? icon('check') : soFar(what) });
  }).join('') : '';
  $('paused-goal').hidden = Boolean(s.stage);
  $('paused-goal').innerHTML = `Level ${s.level}`;
  $('paused-perks').innerHTML = perkLines(s.stage?.perks ?? []);
  $('quit').textContent = s.stage ? 'Map' : 'Main menu';
}

// ----------------------------------------------------------- the results

const WELL_DONE = ['Well done!', 'Bee-autiful!', 'Un-bee-lievable!'];

/**
 * The stars, the score and the rank come in one by one, so they start empty.
 * @param {object} state of the game
 * @param {object} news
 * @param {boolean[]} news.stars which ones were earned just now
 * @param {boolean[]} news.before which ones the level had given before
 * @param {number} news.world the number of the world this was the end of, or 0
 * @param {string} news.rank a new rank, if there is one
 * @param {string} news.note
 */
export function won({ s }, { stars, before, world, rank, note }) {
  $('won-title').textContent = world ? `World ${world} done!` : WELL_DONE[stars.filter(Boolean).length - 1];
  $('won-stars').innerHTML = conditions(s).map((text, i) => {
    const has = stars[i] || before[i];
    return `<div class="${kindOf(i)}${has ? '' : ' missed'}"><span${has && !stars[i] ? ' class="on"' : ''}>${BIG_STAR}</span><small>${text}</small></div>`;
  }).join('');
  $('won-score').textContent = '0';
  $('won-rank').className = 'rank';
  $('won-rank').innerHTML = rank ? `${icon('crown')}<span><small>New rank</small>${rank}</span>` : '';
  $('won-rank').hidden = !rank;
  $('won-note').textContent = note;
  $('won-note').hidden = !note;
}

const SO_FAR = {
  hold: ({ have }) => `You held out for ${clock(Math.floor(have))}.`,
  score: ({ have, need }) => `You had ${number(have)} of ${number(need)} points.`,
  wax: ({ have, need }) => `${need - have} left to clear.`,
  spell: ({ have, need }) => `You had ${have} of ${need} letters.`,
};

export function lost({ s }, why, tip) {
  const { goal } = s;
  const share = goal.have / goal.need;
  $('lost-title').textContent = why === 'dark' ? 'The sun is down!' : 'The hive is full!';
  $('lost-goal').innerHTML = goalLine(goal);
  $('lost-bar').style.transform = `scaleX(${share})`;
  const far = SO_FAR[goal.type]?.(goal) ?? `You had ${Math.floor(goal.have)} of ${goal.need}.`;
  $('lost-note').innerHTML = [
    `${share >= 0.75 ? 'So close! ' : ''}${far}`,
    s.asks.some(({ done }) => done) && 'Reach the goal to keep the purple stars.',
    tip,
  ].filter(Boolean).join('<br>');
}

/** The end of the endless game. */
export function over({ s }, { best, isBest, hiding }) {
  $('over-title').textContent = isBest ? 'New best score!' : 'The hive is full!';
  $('over-title').classList.toggle('best', isBest);
  $('final').textContent = number(s.score);
  $('final-note').textContent = best > s.score ? `Best ${number(best)}` : '';
  const facts = [
    ['Level', s.level],
    ['Words', s.words],
    ['Best word', s.best ? `${s.best.word.toUpperCase()} +${number(s.best.points)}` : 'None yet'],
    ['Longest word', s.longest ? s.longest.toUpperCase() : 'None yet'],
  ];
  $('stats').innerHTML = facts.map(([name, value]) => (
    `<div><dt>${name}</dt><dd${String(value).length > 10 ? ' class="long"' : ''}>${value}</dd></div>`)).join('');
  $('missed').hidden = !hiding;
  $('missed').innerHTML = hiding ? `Still hiding in the hive: <b>${hiding}</b>` : '';
}

// -------------------------------------------------- instructions and book

/** `rules` are those of the level being played: with Power Surge it takes fewer letters. */
export function help(rules = rulesFor()) {
  const made = powersWith(rules.powers ? rules : rulesFor()).reverse();
  $('help-powers').innerHTML = made.map(({ from, power }) => {
    const when = `${from} ${power === 'queen' ? 'or more' : 'letters'}`;
    return `<li><span>${when}</span><img alt="" src="${tilePicture('s', power, power)}"><p>${POWER_TEXT[power]}</p></li>`;
  }).join('');
}

export function book() {
  const ids = Object.keys(PERKS);
  const found = ids.filter((id) => progress.seen.includes(id));
  const say = (title, more) => { $('book-text').innerHTML = `<span>${title}</span><small>${more}</small>`; };
  say(`${found.length} of ${ids.length} found`, found.length ? 'Tap one to see what it does.' : 'Every level on the map has its own.');
  $('book-badges').innerHTML = ids.map((id) => {
    const known = found.includes(id);
    return `<button type="button" data-perk="${id}" class="${known ? '' : 'unknown'}" aria-label="${known ? PERKS[id].name.replace('{L}', '') : 'Not found yet'}">${badge(example(id))}</button>`;
  }).join('');
  $('book-badges').onclick = ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    play('tap');
    $('book-badges').querySelector('.on')?.classList.remove('on');
    button.classList.add('on');
    if (button.classList.contains('unknown')) {
      say('Not found yet', 'It is waiting somewhere on the map.');
      return;
    }
    const { name, text } = describe(example(button.dataset.perk));
    say(name, text);
  };
}
