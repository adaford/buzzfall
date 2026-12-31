// Makes the levels of the map and writes them into js/levels.js.
//
//   node tools/levels.mjs             make them all again (takes some minutes)
//   node tools/levels.mjs 21 22       show how these would come out, and change nothing
//   node tools/levels.mjs draft       show the mixtures only
//   node tools/levels.mjs check [n]   have simulated people play each one n times
//
// A level is a random mixture of perks and a goal. Simulated people play it to
// find out how far they get in the time it should take, which sets the amount,
// and how often they win at different paces, which sets the pace. Levels that
// turn out too much like their neighbours are then made again.

import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { LEVEL_COUNT, WAX, isHard, levelAt, parseLevel } from '../js/levels.js';
import { PERKS, goTogether, rulesFor } from '../js/perks.js';
import { median, play, winsItself } from './players.mjs';

const COUNT = 150;
const FILE = new URL('../js/levels.js', import.meta.url);

/** Made by hand: each shows something new. */
const FIRST = [
  'words 5 |',
  'words 7 | duos',
  'spell bee | vowels',
  'long 4 4+ | surge',
  'words 9 | ice slow',
  'wax floor | storm',
  'babies 2 | leak',
  'words 7 | four jokers',
  'words 10 | turns',
  'score 2000 | fast delivery',
  'words 12 | upside friendly',
  'spell honey | dry ings',
  'wax bowl | rows bigbombs',
  'words 10 | five hints',
  'words 15 | goo storm',
];

/** The other perks turn up in this order, one every one or two levels. */
const LATER = `rocks twins queen windy freeze sunset plural mystery tidy flood streak shuffle doubleblast
  patient fickle must second crowded waves tumbled nopower noends vowelblast missing low messy norepeat ticking odd
  thief moon snowball narrow carousel tricky even different flicker strict short rising single backwards`.split(/\s+/);
const firstLevelOf = (i) => 16 + Math.round(i * 1.4);

const WORDS = `sunny daisy petal swarm nectar flower garden summer clover pollen meadow orchard blossom picnic
  spring breeze butter candy sugar syrup treat berry cherry peach lemon melon apple maple acorn branch stinger
  sunshine honeycomb bumble wings stripe buzzing tulip beetle butterfly ladybug lavender dragonfly sunflower
  raspberry blueberry marmalade cinnamon buttercup mushroom rainbow pancake popcorn squirrel`.split(/\s+/);
/** Later levels have longer words to collect. */
const suits = (word, n) => word.length >= (n < 50 ? 5 : n < 90 ? 6 : 7) && word.length <= (n < 30 ? 5 : n < 60 ? 7 : 9);

/** Perks that say which words count: more than one or two is no fun. */
const STRICT_ABOUT_WORDS = ['four', 'five', 'odd', 'even', 'must', 'noends', 'norepeat', 'different', 'backwards', 'single'];

const between = (n, points) => {
  const i = points.findIndex(([at]) => n <= at);
  if (i === -1) return points.at(-1)[1];
  if (i === 0) return points[0][1];
  const [[a, from], [b, to]] = [points[i - 1], points[i]];
  return from + (to - from) * (n - a) / (b - a);
};
/** Seconds a level should take an average player. */
const lengthOf = (n) => between(n, [[15, 85], [40, 100], [100, 125], [150, 135]]) * (isHard(n) ? 1.1 : 1);
/** The first levels are never in a hurry, however easy they are to win. */
const calmest = (n) => between(n, [[1, 2.6], [5, 2.1], [10, 1.7], [20, 1.3], [40, 0.9], [80, 0.55]]);
/** The share of games people should win. */
const chanceOf = (n) => between(n, [[10, 0.97], [30, 0.93], [60, 0.87], [100, 0.8], [150, 0.73]]) - (isHard(n) ? 0.13 : 0);

const idOf = (perk) => perk.split(':')[0];
const kindOf = (id) => PERKS[id].kind;

function randomFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// ----------------------------------------------------------------- mixtures

/** For each level a few mixtures of perks and a goal, best first. */
function draft() {
  const levels = FIRST.map((line) => {
    const [goal, perks] = line.split('|').map((part) => part.trim());
    return [{ goal, perks: perks ? perks.split(' ') : [], fixed: true }];
  });
  const used = {};
  const words = [...WORDS];
  const recent = (what, n, back) => levels.slice(Math.max(0, n - 1 - back), n - 1).map(([first]) => what(first));

  for (let n = FIRST.length + 1; n <= COUNT; n++) {
    const random = randomFrom(n * 7717);
    const one = (list) => list[Math.floor(random() * list.length)];
    const weighted = (list, weigh) => {
      let roll = random() * list.reduce((sum, item) => sum + weigh(item), 0);
      return list.find((item) => (roll -= weigh(item)) < 0) ?? list[0];
    };
    const fresh = LATER.find((_, i) => firstLevelOf(i) === n);
    const known = Object.keys(PERKS).filter((id) => !LATER.includes(id) || firstLevelOf(LATER.indexOf(id)) < n);

    const mixture = () => {
      const roll = random();
      let size = n <= 25 ? (roll < 0.35 ? 1 : 2) : n <= 50 ? (roll < 0.7 ? 2 : 3) : n <= 90 ? (roll < 0.35 ? 2 : 3) : (roll < 0.15 ? 2 : roll < 0.7 ? 3 : 4);
      if (isHard(n)) size = Math.min(4, size + 1);
      if (!fresh) size = Math.max(size, 2);
      const lately = recent(({ perks }) => perks.map(idOf), n, 3).flat();
      const perks = [];
      const add = (id) => {
        const { letters } = PERKS[id];
        perks.push(letters ? `${id}:${one([...letters])}` : id);
      };
      if (fresh) add(fresh);
      for (let tries = 0; perks.length < size && tries < 60; tries++) {
        // Something good in every mixture, and never more than two bad ones.
        const count = (kind) => perks.filter((perk) => kindOf(idOf(perk)) === kind).length;
        const left = size - perks.length;
        const kind = !count('good') && left === 1 && size > 1 ? 'good'
          : weighted(['good', 'bad', 'odd'], (k) => ({ good: 1, bad: 1.1, odd: 1.1 })[k] / (1 + 2.5 * count(k)) * (k === 'bad' && count(k) === 2 ? 0 : 1));
        const fits = known.filter((id) => kindOf(id) === kind && !lately.includes(id) && perks.every((perk) => goTogether(id, perk))
          && !(STRICT_ABOUT_WORDS.includes(id) && perks.filter((perk) => STRICT_ABOUT_WORDS.includes(idOf(perk))).length >= (n < 90 ? 1 : 2)));
        if (fits.length) add(weighted(fits, (id) => 1 / (1 + (used[id] ?? 0)) ** 2));
      }
      return perks.sort((a, b) => ['good', 'odd', 'bad'].indexOf(kindOf(idOf(a))) - ['good', 'odd', 'bad'].indexOf(kindOf(idOf(b))));
    };

    const goalFor = (perks) => {
      const has = (...ids) => perks.some((perk) => ids.includes(idOf(perk)));
      const [last] = recent(({ goal }) => goal.split(' ')[0], n, 1);
      const lately = recent(({ goal }) => goal.split(' ')[0], n, 3);
      const type = weighted(['words', 'long', 'score', 'spell', 'powers', 'wax', 'babies', 'hold'], (name) => {
        if (name === last || (name !== 'words' && lately.includes(name))) return 0;
        if (name === 'powers' && has('nopower', 'surge', 'four', 'five', 'even')) return 0; // none, or one with every word
        if (name === 'hold' && (n < 20 || has('turns', 'slow', 'sunset', 'freeze', 'tidy'))) return 0;
        if (name === 'babies' && has('rising')) return 0;
        if (name === 'spell' && has('missing', 'friendly', 'must', 'thief')) return 0;
        return { words: 2.2, long: 1.8, score: 1.6, spell: 2.4, powers: 1.6, wax: 2.6, babies: 2.2, hold: 1.2 }[name];
      });
      if (type === 'long') return `long 0 ${has('five', 'even') || (n > 60 && random() < 0.35) ? 6 : 5}+`;
      if (type !== 'spell') return type;
      if (!words.some((word) => suits(word, n))) words.push(...WORDS);
      return `spell ${one(words.filter((word) => suits(word, n)))}`;
    };

    const choices = [];
    for (let i = 0; i < 8; i++) {
      const perks = mixture();
      choices.push({ perks, goal: goalFor(perks) });
    }
    for (const perk of choices[0].perks) used[idOf(perk)] = (used[idOf(perk)] ?? 0) + 1;
    levels.push(choices);
    const [, word] = choices[0].goal.split(' ');
    if (words.includes(word)) words.splice(words.indexOf(word), 1);
  }
  return levels;
}

// ------------------------------------------------------------------- tuning

const people = (n) => (n <= 15 ? ['child', 'casual', 'average'] : ['casual', 'average']);
const isTurns = ({ perks }) => perks.includes('turns');
const line = ({ goal, perks }, pace, sun) => [goal, perks.join(' '), pace.toFixed(2), ...(sun ? [sun] : [])].join(' | ');

const winners = (n, text, games, from = 0) => people(n).flatMap((person) => Array.from(
  { length: games },
  (_, i) => play(parseLevel(text, n), person, from + i + 1, { most: lengthOf(n) * 4 }),
));
const shareOf = (games) => games.filter(({ won }) => won).length / games.length;

/** How far an average player gets when time is all that matters. */
function setAmount(n, recipe) {
  const seconds = lengthOf(n);
  const pace = isTurns(recipe) ? 4 : 1.8;
  const [type, , size] = recipe.goal.split(' ');
  const time = (goal, games) => median(Array.from({ length: games }, (_, i) => play(
    parseLevel(line({ ...recipe, goal }, pace, 999), n), 'average', i + 1, { most: seconds * 3 },
  ).time));
  if (type === 'hold') return `hold ${Math.round(seconds / 10) * 10}`;
  if (type === 'spell') return recipe.goal;
  if (type === 'wax') {
    const near = Object.keys(WAX).map((name) => ({ name, off: Math.abs(time(`wax ${name}`, 5) - seconds) })).sort((a, b) => a.off - b.off);
    return `wax ${near[n % 3 ? 0 : 1].name}`;
  }
  const have = Array.from({ length: 11 }, (_, i) => {
    let reached = 0;
    play(parseLevel(line({ ...recipe, goal: [type, 1e6, size].filter(Boolean).join(' ') }, pace, 999), n), 'average', i + 1, {
      most: seconds, at: ({ s }) => { reached = s.goal.have; },
    });
    return reached;
  });
  const reached = median(have);
  if (type === 'score') return `score ${Math.max(500, Math.round(reached / 250) * 250)}`;
  return [type, Math.max(type === 'words' ? 5 : 2, Math.min(type === 'babies' ? 6 : 99, Math.round(reached))), size].filter(Boolean).join(' ');
}

/**
 * The paces that keep the promise of a perk for speed, when `usual` is the time
 * between bees on the levels around: Speedy Bees have to be faster than that.
 */
function limits({ perks }, usual) {
  const { speed } = rulesFor(perks);
  if (perks.includes('slow')) return [usual * 1.15 * speed, Infinity];
  if (perks.includes('fast')) return [0, (usual / 1.15) * speed];
  return [0, Infinity];
}

/** A goal with more or less of it, or null if it has no amount. */
function scaled(goal, times) {
  const [type, amount, size] = goal.split(' ');
  if (type === 'spell' || type === 'wax') return null;
  const [step, least] = { score: [250, 2], hold: [10, 5], words: [1, 5] }[type] ?? [1, 2];
  return [type, Math.max(least, Math.round((amount * times) / step)) * step, size].filter(Boolean).join(' ');
}

/**
 * Try a few paces and draw the curve through how often people won. Returns the
 * pace at which the right share of them does.
 */
function setPace(n, recipe) {
  const turns = isTurns(recipe);
  const toPace = (x) => (turns ? Math.exp(-x) : Math.exp(x));
  let [low, high] = turns ? [-Math.log(8), -Math.log(2.5)] : [Math.log(0.5), Math.log(3.2)];
  const wanted = recipe.perks.includes('sunset') ? 1 - (1 - chanceOf(n)) * 0.4 : chanceOf(n);
  const [slowest, quickest] = [high, low];
  // Two made-up games, so that the curve has two ends even if everybody wins.
  const tries = [{ x: low - 0.4, won: 0, games: 1 }, { x: high + 0.4, won: 1, games: 1 }];
  for (let i = 0; i < 5; i++) {
    const x = (low + high) / 2;
    const games = winners(n, line(recipe, toPace(x), 999), n <= 10 ? 7 : 10, i * 20);
    tries.push({ x, won: shareOf(games), games: games.length });
    if (shareOf(games) < wanted) low = x; else high = x;
  }
  // The chance to win at x is taken to be 1 / (1 + e^(5 (middle - x))).
  const chance = (x, middle) => 1 / (1 + Math.exp(5 * (middle - x)));
  let [from, to] = [quickest - 2, slowest + 2];
  for (let i = 0; i < 30; i++) {
    const middle = (from + to) / 2;
    const surplus = tries.reduce((sum, { x, won, games }) => sum + games * (won - chance(x, middle)), 0);
    if (surplus > 0) to = middle; else from = middle;
  }
  const x = (from + to) / 2 + Math.log(wanted / (1 - wanted)) / 5;
  const calm = turns ? quickest : Math.log(calmest(n));
  return { pace: toPace(Math.min(slowest, Math.max(calm, x))), tooHard: x > slowest };
}

function tune(n, choices, usual) {
  let best = null;
  for (const choice of choices) {
    let recipe = { ...choice, goal: choice.fixed ? choice.goal : setAmount(n, choice) };
    let { pace, tooHard } = setPace(n, recipe);
    let sun = 0;
    const [least, most] = usual ? limits(recipe, usual) : [0, Infinity];
    if (pace < least || pace > most) {
      // Then the amount has to make up for it.
      pace = Math.min(most, Math.max(least, pace));
      for (let i = 0; i < 4; i++) {
        const off = shareOf(winners(n, line(recipe, pace, 999), 16, 100)) - chanceOf(n);
        const goal = scaled(recipe.goal, off > 0 ? 1.15 : 0.85);
        if (Math.abs(off) < 0.07 || !goal) break;
        recipe = { ...recipe, goal };
      }
    }
    if (recipe.perks.includes('sunset')) {
      const times = winners(n, line(recipe, pace, 999), 20, 200).map(({ won, time }) => (won ? time : Infinity));
      sun = Math.min(Math.round(lengthOf(n) * 2 / 5) * 5, Math.ceil(median(times, chanceOf(n) - 0.12) / 5) * 5);
    }
    const text = line(recipe, pace, sun);
    const games = winners(n, text, 16, 300);
    const won = games.filter((game) => game.won);
    const time = won.length ? median(won.map((game) => game.time)) : 999;
    const shuffles = games.reduce((sum, game) => sum + game.shuffles, 0) / games.length;
    const alone = Array.from({ length: 12 }, (_, i) => winsItself(parseLevel(text, n), i + 1)).filter(Boolean).length;
    const bad = (tooHard ? 2 : 0) + alone + Math.max(0, time / lengthOf(n) - 1.5) + Math.max(0, 0.35 - time / lengthOf(n)) * 3 + Math.max(0, shuffles - 0.8)
      + Math.max(0, chanceOf(n) - shareOf(games) - 0.15) * 4;
    if (!best || bad < best.bad) best = { n, text, bad, won: shareOf(games), time, shuffles };
    if (choice.fixed || bad < 0.05) break;
  }
  return best;
}

// ------------------------------------------------------------ all of it

function report(n, games) {
  const stage = levelAt(n);
  const row = {};
  for (const person of ['child', 'casual', 'average', 'good']) {
    const all = Array.from({ length: games }, (_, i) => play(levelAt(n), person, 1000 + i, { most: 900 }));
    const won = all.filter((game) => game.won);
    row[person] = { won: won.length / games, time: won.length ? median(won.map(({ time }) => time)) : NaN, stars: won.reduce((sum, { stars }) => sum + stars, 0) / won.length, fulls: all.reduce((sum, { fulls }) => sum + fulls, 0) / games, shuffles: all.reduce((sum, { shuffles }) => sum + shuffles, 0) / games };
  }
  return { n, stage, row };
}

/** What two levels should not have in common: [type of goal, ...ids of perks]. */
const looks = ({ goal, perks }) => ({ goal: goal.split(' ')[0], perks: perks.map(idOf) });
const parts = (text) => {
  const [goal, perks] = text.split('|').map((part) => part.trim());
  return { goal, perks: perks.split(' ').filter(Boolean) };
};

/** Is this too much like the levels near number n, or the same word as anywhere? */
function isLikeOthers(n, level, made, from, to) {
  const mine = looks(level);
  return made.some((other) => {
    const gap = other.n - n;
    if (gap < 0 && mine.goal === 'spell' && parts(other.text).goal === level.goal) return true;
    if (!gap || gap < from || gap > to) return false;
    const { goal, perks } = looks(parts(other.text));
    return (Math.abs(gap) === 1 && goal === mine.goal) || mine.perks.some((perk) => perks.includes(perk));
  });
}

/** The middle time between bees on the ten nearest levels with ordinary ones. */
function usualAt(n, made) {
  const plain = made.filter((other) => other.n !== n && !parts(other.text).perks.some((perk) => PERKS[idOf(perk)].groups.some((group) => ['speed', 'rhythm'].includes(group))));
  const near = plain.sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n)).slice(0, 10);
  return median(near.map(({ text }) => Number(text.split('|')[2])));
}

/** Make levels again until none is too much like its neighbours, or breaks a promise. */
async function lookAgain(made, drafts) {
  for (let round = 1; round <= 5; round++) {
    const again = made.filter(({ n, text }) => {
      if (n <= FIRST.length) return false;
      const [least, most] = limits(parts(text), usualAt(n, made));
      const pace = Number(text.split('|')[2]);
      return isLikeOthers(n, parts(text), made, -3, -1) || pace < least * 0.95 || pace > most * 1.05;
    }).map(({ n }) => ({
      n, usual: usualAt(n, made), choices: drafts[n - 1].filter((choice) => !isLikeOthers(n, choice, made, -3, 3)),
    })).filter(({ choices }) => choices.length);
    if (!again.length) break;
    console.log(`Round ${round}: another look at ${again.map(({ n }) => n).join(', ')}`);
    const better = await share(again);
    made = made.map((level) => better.find(({ n }) => n === level.n) ?? level);
  }
  return made;
}

async function share(jobs) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    const give = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate().then(resolve));
    worker.on('message', (result) => { results.push(result); give(); });
    worker.on('error', reject);
    give();
  })));
  return results.sort((a, b) => a.n - b.n);
}

if (!isMainThread) {
  parentPort.on('message', ({ n, choices, usual, games }) => parentPort.postMessage(choices ? tune(n, choices, usual) : report(n, games)));
} else if (process.argv[2] === 'check') {
  const games = Number(process.argv[3] ?? 20);
  const percent = (x) => `${Math.round(x * 100)}%`.padStart(4);
  for (const { n, stage, row } of await share(Array.from({ length: LEVEL_COUNT }, (_, i) => ({ n: i + 1, games })))) {
    console.log(`${String(n).padStart(3)}${stage.hard ? '!' : ' '} ${`${stage.goal.type} ${stage.goal.word ?? stage.goal.need ?? stage.goal.cells.length}`.padEnd(16)} ${stage.perks.join(' ').padEnd(40)} ${String(stage.perWord ?? stage.pace).padEnd(5)}`
      + Object.entries(row).map(([person, { won, time, stars }]) => ` ${person} ${percent(won)} ${String(Math.round(time)).padStart(3)}s ${stars.toFixed(1)}`).join(' |'));
  }
} else if (process.argv[2] === 'draft') {
  draft().forEach(([{ goal, perks }], i) => console.log(`${String(i + 1).padStart(3)}${isHard(i + 1) ? '!' : ' '} ${goal.padEnd(16)} ${perks.join(' ')}`));
} else {
  const only = process.argv.slice(2).map(Number);
  const drafts = draft();
  const jobs = drafts.map((choices, i) => ({ n: i + 1, choices })).filter(({ n }) => !only.length || only.includes(n));
  let made = await share(jobs);
  if (!only.length) made = await lookAgain(made, drafts);
  for (const { n, text, bad, won, time, shuffles } of made) {
    console.log(`${String(n).padStart(3)}${isHard(n) ? '!' : ' '} ${text.padEnd(64)} won ${Math.round(won * 100)}% of ${Math.round(chanceOf(n) * 100)}%  ${Math.round(time)}s of ${Math.round(lengthOf(n))}s  shuffles ${shuffles.toFixed(1)}${bad > 0.05 ? `  <- off by ${bad.toFixed(1)}` : ''}`);
  }
  if (!only.length) {
    const source = readFileSync(FILE, 'utf8');
    writeFileSync(FILE, source.replace(/(const LEVELS = `\n)[^`]*/, (_, start) => `${start}${made.map(({ text }) => text.trim()).join('\n')}\n`));
  }
}
