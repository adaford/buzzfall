// What the cards say: a level before you play it, the pause, the result, the
// instructions and the perk book.

import { play } from './audio.js';
import { POWERS } from './engine.js';
import { goalText } from './goals.js';
import { badge, icon } from './icons.js';
import { PERKS, describe } from './perks.js';
import { $, BIG_STAR, number, tilePicture } from './pictures.js';
import { progress } from './store.js';

const POWER_TEXT = {
  honey: ['4 letters', 'Honey: double points'],
  bomb: ['5 letters', 'Bomb: pops the letters around it'],
  bolt: ['6 letters', 'Lightning: clears three lines'],
  queen: ['7 or more', 'Queen: any letter you like, and clears the hive'],
};
const REEL = 9; // badges that roll past before the right one

/** A perk as it might be on a level: with a letter, if it has one. */
const example = (id) => (PERKS[id].letters ? `${id}:${PERKS[id].letters[0]}` : id);
const anyPerk = () => example(Object.keys(PERKS)[Math.floor(Math.random() * Object.keys(PERKS).length)]);
/** The three stars, each with what it is for. */
const starLine = (n) => ['Goal', '1 challenge', '2 challenges']
  .map((what, i) => `<div><span${i < n ? ' class="on"' : ''}>${BIG_STAR}</span><small>${what}</small></div>`).join('');
/** Has the player ever earned a star with a challenge? */
export const knowsStars = () => progress.stars.some((n) => n > 1);
/** The long ones break where they read best, and so that no gap is left beside the icon. */
const goalLine = (goal) => `${icon(goal.type, goal.word?.[0])}<span>${goalText(goal).replace(/ (letters of|with|on honey)/, '<br>$1')}</span>`;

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
 * @param {number} options.stars
 * @param {boolean} options.reels roll the perks in
 * @param {number} [options.other] the level of a game that playing this one ends
 */
export function level(stage, { stars, reels, other }) {
  const { n, hard, goal, perks, help = [] } = stage;
  const fresh = perks.map((perk) => describe(perk).id).filter((id) => !progress.seen.includes(id));
  $('card').classList.toggle('hard', hard);
  $('card-title').textContent = hard ? `Hard level ${n}` : `Level ${n}`;
  $('card-stars').innerHTML = starLine(stars);
  $('card-goal').innerHTML = goalLine(goal);
  $('card-perks').innerHTML = perkLines(perks, { fresh, reels });
  const tips = [
    n === 1 && !help.length && 'Drag across touching letters, then let go.',
    help.length && 'A Queen will come when the hive fills up.',
    other && `This ends your game of level ${other}.`,
  ].filter(Boolean);
  $('card-tip').innerHTML = tips.join('<br>');
  $('card-tip').hidden = !tips.length;
  $('card-how').hidden = knowsStars() || perks.length + tips.length > (innerHeight < 640 ? 2 : 3); // where there is room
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

export function pause({ s }) {
  $('paused-title').textContent = s.stage ? `Level ${s.stage.n}` : 'Paused';
  $('paused-goal').innerHTML = s.stage ? goalLine(s.goal) : `Level ${s.level}`;
  $('paused-perks').innerHTML = perkLines(s.stage?.perks ?? []);
  $('quit').textContent = s.stage ? 'Map' : 'Main menu';
}

// ----------------------------------------------------------- the results

const WELL_DONE = ['Well done!', 'Bee-autiful!', 'Un-bee-lievable!'];

/**
 * The stars, the score and the rank come in one by one, so they start empty.
 * @param {object} news
 * @param {number} news.stars
 * @param {number} news.world the number of the world this was the end of, or 0
 * @param {string} news.rank a new rank, if there is one
 * @param {string} news.note
 */
export function won({ stars, world, rank, note }) {
  $('won-title').textContent = world ? `World ${world} done!` : WELL_DONE[stars - 1];
  $('won-stars').innerHTML = starLine(0);
  $('won-score').textContent = '0';
  $('won-rank').className = 'rank';
  $('won-rank').innerHTML = rank ? `${icon('crown')}<span><small>New rank</small>${rank}</span>` : '';
  $('won-rank').hidden = !rank;
  $('won-note').textContent = note;
  $('won-note').hidden = !note;
}

const SO_FAR = {
  hold: ({ have }) => `You held out for ${Math.floor(have)} seconds.`,
  score: ({ have, need }) => `You had ${number(have)} of ${number(need)} points.`,
  wax: ({ have, need }) => `${need - have} ${need - have === 1 ? 'cell' : 'cells'} to go.`,
};

export function lost({ s }, why, tip) {
  const { goal } = s;
  const share = goal.have / goal.need;
  $('lost-title').textContent = why === 'dark' ? 'The sun is down!' : 'The hive is full!';
  $('lost-goal').innerHTML = goalLine(goal);
  $('lost-bar').style.transform = `scaleX(${share})`;
  const far = SO_FAR[goal.type]?.(goal) ?? `You had ${Math.floor(goal.have)} of ${goal.need}.`;
  $('lost-note').innerHTML = `${share >= 0.75 ? 'So close! ' : ''}${far}${tip ? `<br>${tip}` : ''}`;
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

export function help() {
  $('help-powers').innerHTML = [...POWERS].reverse().map(({ power }) => {
    const [when, what] = POWER_TEXT[power];
    return `<li><span>${when}</span><img alt="" src="${tilePicture('s', power, power)}"><p>${what}</p></li>`;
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
