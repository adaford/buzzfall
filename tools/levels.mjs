// Makes the levels of the map and writes them into js/levels.js.
//
//   node tools/levels.mjs               make them all again (about 30 minutes)
//   node tools/levels.mjs write 21 22   put these right, and leave as they are what is fine about them
//   node tools/levels.mjs 21 22         show how that would come out, and change nothing
//   node tools/levels.mjs draft         show the mixtures only
//   node tools/levels.mjs check [n]     have simulated people play each one n times, and say what is off
//
// A level is a random mixture of perks, a goal and two challenges. Simulated
// people play it to find out how far they get in the time it should take, which
// sets the amount, and how often they win at different paces, which sets the
// pace. What they could have done on the way sets the challenges: most winners
// should manage the first, and few the second, but neither should come to those
// who never look for it. Nor should it be enough to trace what the bees point
// out. Levels that turn out too much like their neighbours are then made again.

import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { challengeText, doesFor, isAbout, parseChallenge } from '../js/challenges.js';
import { LONG, fewestFor, lettersFor, powersWith } from '../js/engine.js';
import { goalText } from '../js/goals.js';
import { LEVEL_COUNT, WAX, isHard, levelAt, parseLevel } from '../js/levels.js';
import { PERKS, goTogether, rulesFor } from '../js/perks.js';
import { TOPICS } from '../js/topics.js';
import { PEOPLE, chanceToSee, median, play, winsItself } from './players.mjs';

const COUNT = 150;
const FILE = new URL('../js/levels.js', import.meta.url);

/** Made by hand: each shows something new. The challenges are without their amounts. */
const FIRST = [
  'words | | length 5, power bolt',
  'words | duos | chunk th, length 6',
  'spell bee honey rose garden flower clover | vowels | topic animal, vowels 4',
  'long 4+ | surge | power bolt, clear',
  'words | ice slow | ends t, length 6',
  'wax floor | bigbombs | starts s, points',
  'babies | leak | topic food, double',
  'words | four jokers | length 6, topic animal',
  'words | turns | has b, length 7',
  'score | fast delivery | power bomb, clear',
  'words | rows storm | gold, points',
  'score | five leak | twice e, chunk sh',
  'words | upside friendly | ends d, same',
  'spell honey sunny daisy nectar meadow | dry ings | chunk ing, without e 6',
  'long 5+ | goo delivery | topic food, score',
];

/** The other perks turn up in this order, one every one or two levels. */
const LATER = `rocks twins queen windy freeze sunset plural mystery hints tidy flood streak shuffle doubleblast
  patient fickle must second crowded waves tumbled nopower noends vowelblast missing low messy norepeat ticking odd
  thief moon snowball narrow carousel tricky even different flicker strict short rising backwards`.split(/\s+/);
const firstLevelOf = (i) => 16 + Math.round(i * 1.4);

/** To collect. Later levels have the longer ones. None has a Z or a Q, as people would wait for those. */
const WORDS = `bees hive wing tree leaf seed rose lily iris moss fern plum pear nest song
  sunny daisy petal swarm tulip bloom honey clover pollen nectar flower garden summer meadow orchard blossom
  picnic spring butter candy sugar syrup treat berry cherry peach lemon melon apple maple acorn branch
  stinger bumble wings stripe beetle robin finch sparrow cricket spider rabbit turtle salad
  carrot tomato potato pumpkin pancake popcorn muffin cookie biscuit sunset rainbow thunder lantern
  blanket holiday morning evening weather shower puddle umbrella sunlight sunshine sunburn
  sunflower honeycomb butterfly ladybug lavender dragonfly caterpillar grasshopper hummingbird
  raspberry blueberry strawberry blackberry marmalade cinnamon buttercup dandelion mushroom
  lemonade barbecue campfire fireworks wildflower bumblebee honeydew beekeeper playground waterfall`.split(/\s+/);
const suits = (word, n) => word.length >= (n < 40 ? 4 : n < 80 ? 5 : 6) && word.length <= (n < 30 ? 6 : n < 60 ? 8 : 9);

/** Perks that say which words count: more than one or two is no fun. */
const STRICT_ABOUT_WORDS = ['four', 'five', 'odd', 'even', 'must', 'noends', 'norepeat', 'different', 'backwards'];

/** How often each goal comes up, and when it makes no sense on level n with these perks. */
const GOAL_WEIGHTS = { words: 2.2, long: 1.8, score: 1.6, spell: 2.4, powers: 1.6, wax: 2.6, babies: 2.2, hold: 1.2 };
function isGoalFor(name, n, perks) {
  const has = (...ids) => perks.some((perk) => ids.includes(idOf(perk)));
  if (name === 'powers') return !has('nopower', 'five'); // none, or one with every word
  if (name === 'hold') return n >= 20 && !has('turns', 'slow', 'sunset', 'freeze', 'tidy');
  if (name === 'babies') return !has('rising');
  if (name === 'spell') return !has('missing', 'friendly', 'must', 'thief');
  return true;
}

const between = (n, points) => {
  const i = points.findIndex(([at]) => n <= at);
  if (i === -1) return points.at(-1)[1];
  if (i === 0) return points[0][1];
  const [[a, from], [b, to]] = [points[i - 1], points[i]];
  return from + (to - from) * (n - a) / (b - a);
};
/** Seconds a level should take: over two minutes at first, and up to five for the hardest. */
const lengthOf = (n) => between(n, [[1, 150], [5, 155], [15, 165], [40, 190], [80, 215], [150, 240]]) * (isHard(n) ? 1.2 : 1);
/** The least seconds between bees, so that the first levels are never in a hurry. */
const quickest = (n) => between(n, [[1, 1.3], [5, 1], [10, 0.9], [15, 0.7], [20, 0.6], [40, 0.48], [80, 0.42]]) * (isHard(n) ? 0.85 : 1);
/** About where the pace will end up, to start from. */
const likely = (n) => between(n, [[1, 1.4], [10, 1.05], [20, 0.9], [60, 0.75], [150, 0.65]]);
/** Who tries a level out. It is made for people who have got the hang of it, but beginners count at first. */
const people = (n) => (n <= 20 ? ['casual', 'average', 'good'] : ['average', 'good', 'expert']);
/** The share of games they should win between them. Above level 20 they are better players. */
const chanceOf = (n) => between(n, n <= 20 ? [[1, 0.98], [5, 0.95], [10, 0.86], [20, 0.7]] : [[21, 0.92], [40, 0.79], [80, 0.7], [150, 0.6]]) - (isHard(n) ? 0.12 : 0);
/** The share of winners that should do the first challenge, and the second. */
const doersOf = (n) => [between(n, [[1, 0.85], [20, 0.65]]), between(n, [[1, 0.55], [20, 0.3]])];
/** The most that may do one without a look at it. */
const luckyOf = (n) => between(n, [[3, 0.95], [15, 0.7]]);
/** Do only words of five letters or more count here? */
const isLongOnly = (perks) => rulesFor(perks).min >= LONG;
/** The share of games that may be won by tracing the hints only. At first that is fine, and with Your Move they cost nothing. */
const ledOf = (n, perks) => (perks.includes('turns') || isLongOnly(perks) ? 1 : between(n, [[5, 1], [15, 0.5]]));
/** How far off a share of winners is. Where only long words count more may win than planned, as letters have to come slowly. */
const missOf = (n, perks, won) => (isLongOnly(perks) ? Math.max(0, chanceOf(n) - won) : Math.abs(won - chanceOf(n)));

const idOf = (perk) => perk.split(':')[0];
const kindOf = (id) => PERKS[id].kind;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));

function randomFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** One of a list, where the chance of each is in proportion to its weight. */
function weighted(random, list, weigh) {
  let roll = random() * sum(list.map(weigh));
  return list.find((item) => (roll -= weigh(item)) < 0) ?? list[0];
}

// ----------------------------------------------------------------- mixtures

/** For each level a few mixtures of perks and a goal, best first. */
function draft() {
  const levels = FIRST.map((line) => {
    const [goal, perks, asks] = line.split('|').map((part) => part.trim());
    return [{ goal, perks: perks ? perks.split(' ') : [], asks: asks.split(', ') }];
  });
  const used = {};
  const recent = (what, n, back) => levels.slice(Math.max(0, n - 1 - back), n - 1).map(([first]) => what(first));

  for (let n = FIRST.length + 1; n <= COUNT; n++) {
    const random = randomFrom(n * 7717);
    const one = (list) => list[Math.floor(random() * list.length)];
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
          : weighted(random, ['good', 'bad', 'odd'], (k) => ({ good: 1, bad: 1.1, odd: 1.1 })[k] / (1 + 2.5 * count(k)) * (k === 'bad' && count(k) === 2 ? 0 : 1));
        const fits = known.filter((id) => kindOf(id) === kind && !lately.includes(id) && perks.every((perk) => goTogether(id, perk))
          && !(STRICT_ABOUT_WORDS.includes(id) && perks.filter((perk) => STRICT_ABOUT_WORDS.includes(idOf(perk))).length >= (n < 90 ? 1 : 2)));
        if (fits.length) add(weighted(random, fits, (id) => 1 / (1 + (used[id] ?? 0)) ** 2));
      }
      return perks.sort((a, b) => ['good', 'odd', 'bad'].indexOf(kindOf(idOf(a))) - ['good', 'odd', 'bad'].indexOf(kindOf(idOf(b))));
    };

    const goalFor = (perks) => {
      const [last] = recent(({ goal }) => sortOf(goal), n, 1);
      const lately = recent(({ goal }) => sortOf(goal), n, 3);
      const type = weighted(random, Object.keys(GOAL_WEIGHTS), (name) => {
        if (sortOf(name) === last || (name !== 'words' && lately.includes(sortOf(name)))) return 0;
        return isGoalFor(name, n, perks) ? GOAL_WEIGHTS[name] : 0;
      });
      if (type === 'long') return `long ${rulesFor(perks).min === 5 || perks.includes('even') || (n > 60 && random() < 0.35) ? 6 : 5}+`;
      if (type !== 'spell') return type;
      const words = WORDS.filter((word) => suits(word, n)).map((word) => ({ word, at: random() })).sort((a, b) => a.at - b.at);
      return `spell ${words.slice(0, 8).map(({ word }) => word).join(' ')}`; // the first few of these
    };

    const choices = times(8, () => {
      const perks = mixture();
      return { perks, goal: goalFor(perks) };
    });
    for (const perk of choices[0].perks) used[idOf(perk)] = (used[idOf(perk)] ?? 0) + 1;
    levels.push(choices);
  }
  return levels;
}

// ------------------------------------------------------------------- tuning

const isTurns = ({ perks }) => perks.includes('turns');
const line = ({ goal, perks, asks }, pace, sun) => [[goal, ...asks].join(', '), perks.join(' '), pace.toFixed(2), ...(sun ? [sun] : [])].join(' | ');

/** Games by everybody who tries level n out, `games` by each. */
const gamesOf = (n, text, games, { from = 0, most = lengthOf(n) * 3, ...how } = {}) => people(n).flatMap((person) => times(
  games,
  (i) => play(parseLevel(text, n), person, from + i + 1, { most, ...how }),
));
const isWon = ({ won }) => won;
const shareOf = (games, is = isWon) => games.filter(is).length / (games.length || 1);
const nearest = (list, off) => list.reduce((best, item) => (off(item) < off(best) ? item : best));

/** How far people get in the time that the level should take. */
function setAmount(n, recipe, pace) {
  const seconds = lengthOf(n);
  const [type, ...more] = recipe.goal.split(' ');
  const lineFor = (goal) => line({ ...recipe, goal }, pace, 999);
  const timeOf = (goal, games) => median(gamesOf(n, lineFor(goal), games, { most: seconds * 2 }).map(({ time, won }) => (won ? time : seconds * 2)));
  if (type === 'hold') return `hold ${Math.round(seconds / 10) * 10}`;
  if (type === 'spell') {
    // When were the first one, two, three words full?
    const words = recipe.words ?? more;
    const full = words.map(() => []);
    for (const person of people(n)) {
      for (let i = 0; i < 3; i++) {
        let done = 0;
        play(parseLevel(lineFor(`spell ${words.join(' ')}`), n), person, i + 1, {
          most: seconds * 2.5,
          at: ({ s }) => { for (; done < (s.won ? words.length : s.goal.at); done++) full[done].push(s.time); },
        });
      }
    }
    const count = nearest(words.map((_, i) => i), (i) => (full[i].length < people(n).length * 2 ? 1e9 : Math.abs(median(full[i]) - seconds))) + 1;
    return `spell ${words.slice(0, count).join(' ')}`;
  }
  if (type === 'wax') {
    const names = recipe.pattern ? [recipe.pattern] : Object.keys(WAX);
    const once = names.map((name) => ({ name, time: timeOf(`wax ${name}`, 1) }));
    // Two layers take almost twice as long. Look more closely at what comes near.
    const sizes = once.flatMap(({ name, time }) => [1, 2, 3].map((layers) => ({ name, layers, off: Math.abs(time * (0.15 + 0.85 * layers) - seconds) })));
    const near = sizes.sort((a, b) => a.off - b.off).slice(0, 5)
      .map(({ name, layers }) => `wax ${name}${layers > 1 ? ` ${layers}` : ''}`)
      .map((goal) => ({ goal, off: Math.abs(timeOf(goal, 3) - seconds) })).sort((a, b) => a.off - b.off);
    const good = near.filter(({ off }) => off < seconds * 0.2);
    return good.length ? good[n % good.length].goal : near[0].goal;
  }
  const size = type === 'long' ? more.at(-1) : '';
  const reached = median(people(n).flatMap((person) => times(3, (i) => {
    let have = 0;
    play(parseLevel(lineFor([type, 1e6, size].filter(Boolean).join(' ')), n), person, i + 1, {
      most: seconds, at: ({ s }) => { have = s.goal.have; },
    });
    return have;
  })));
  if (type === 'score') return `score ${Math.max(1000, Math.round(reached / 250) * 250)}`;
  return [type, Math.max(type === 'babies' ? 3 : 5, Math.min(type === 'babies' ? 15 : 99, Math.round(reached))), size].filter(Boolean).join(' ');
}

/** Where only words of five letters or more count, letters come this much slower than on the levels around. */
const LONG_ONLY = 1.3;

/**
 * The paces that keep the promise of a perk for speed, when `usual` is the time
 * between bees on the levels around: Speedy Bees have to be faster than that, and
 * where only long words count there has to be more time.
 */
function limits({ perks }, usual) {
  const { speed } = rulesFor(perks);
  if (!usual || isTurns({ perks })) return [0, Infinity];
  const own = isLongOnly(perks) ? usual * LONG_ONLY : usual;
  if (perks.includes('slow')) return [own * 1.15 * speed, Infinity];
  if (perks.includes('fast')) return [0, (own / 1.15) * speed];
  return [isLongOnly(perks) ? own : 0, Infinity];
}

/** The goal with more or less of it. */
function scaled({ goal, words, perks }, by) {
  const [type, amount, size] = goal.split(' ');
  if (type === 'wax') {
    // Another depth or, when that is too big a step, another pattern.
    const sizeOf = (text) => parseLevel(`${text} | ${perks.join(' ')} | 1`, 1).goal.cells.length;
    const all = Object.keys(WAX).flatMap((name) => ['', ' 2', ' 3'].map((layers) => `wax ${name}${layers}`));
    return nearest(all, (text) => Math.abs(Math.log(sizeOf(text) / (sizeOf(goal) * by))) + (text.split(' ')[1] === amount ? 0 : 0.1));
  }
  if (type === 'spell') return `spell ${words.slice(0, Math.max(3, Math.round((goal.split(' ').length - 1) * by))).join(' ')}`;
  const [step, least] = { score: [250, 4], hold: [10, 9], words: [1, 10] }[type] ?? [1, 3];
  return [type, Math.max(least, Math.round((amount * by) / step)) * step, size].filter(Boolean).join(' ');
}

/**
 * Paces are compared as how hard they make it, where a step of 1 is e times as
 * hard. With Your Move a pace is the letters that each word brings. Fewer than
 * four would leave too little to spell.
 */
const scaleFor = (recipe) => (isTurns(recipe) ? { toPace: Math.exp, toX: Math.log, easiest: Math.log(4), hardest: Math.log(8) }
  : { toPace: (x) => Math.exp(-x), toX: (pace) => -Math.log(pace), easiest: -Math.log(3), hardest: -Math.log(0.4) });

/** The chance to win at x of somebody who wins every other game at `middle`. */
const curve = (x, middle) => 1 / (1 + Math.exp(10 * (x - middle)));
/** Where this, which only gets smaller, is 0. */
function zeroOf(from, to, of) {
  for (let i = 0; i < 30; i++) {
    const middle = (from + to) / 2;
    if (of(middle) > 0) from = middle; else to = middle;
  }
  return (from + to) / 2;
}

/**
 * How hard the pace may be for the right share of people to win, going by games
 * at a few paces. Each sort of people gets a curve of their own.
 * @param {{ x, person, won, counts }[]} tries
 */
function fit(n, tries, wanted, { easiest, hardest }) {
  const middles = people(n).map((person) => {
    const own = tries.filter((game) => game.person === person);
    // Two made-up games, so that the curve has two ends even if they always win.
    const all = [{ x: easiest - 0.3, won: true, counts: 0.5 }, { x: hardest + 0.3, won: false, counts: 0.5 }, ...own];
    return zeroOf(easiest - 1, hardest + 1, (middle) => sum(all.map(({ x, won, counts }) => counts * (won - curve(x, middle)))));
  });
  return zeroOf(easiest - 1, hardest + 1, (x) => sum(middles.map((middle) => curve(x, middle))) / middles.length - wanted);
}

/** With Race the Sun most are to lose by the sun and not by a full hive. */
const surviving = (n, { perks }) => (perks.includes('sunset') ? 1 - (1 - chanceOf(n)) * 0.4 : chanceOf(n));
const hardestFor = (n, recipe) => (isTurns(recipe) ? Math.log(8) : Math.min(-Math.log(0.4), -Math.log(quickest(n))));

/** Try a few paces. Returns the one at which the right share of people wins. */
function setPace(n, recipe, games = 4) {
  const scale = scaleFor(recipe);
  const wanted = surviving(n, recipe);
  let [low, high] = [scale.easiest, scale.hardest];
  const tries = [];
  for (let i = 0; i < 5; i++) {
    const x = (low + high) / 2;
    const all = gamesOf(n, line(recipe, scale.toPace(x), 999), games, { from: i * 20 });
    tries.push(...all.map(({ person, won }) => ({ x, person, won, counts: 1 })));
    if (shareOf(all) < wanted) high = x; else low = x;
  }
  const x = fit(n, tries, wanted, scale);
  return { pace: scale.toPace(Math.min(hardestFor(n, recipe), Math.max(scale.easiest, x))), tooHard: x < scale.easiest };
}

// -------------------------------------------------------------- challenges

const LETTERS = { ends: 'deghklmnprsty', starts: 'abcdefghlmnoprstw', has: 'bfghkmpvwxyzj', twice: 'eaostlnr' };
const CHUNKS = ['th', 'ch', 'sh', 'st', 'ea', 'ou', 'ing', 'er', 'ed', 'tr', 'ai', 'ck', 'll', 'oo', 'ee', 'nd'];
/** How often each kind comes up, for the first challenge and for the second. */
const WEIGHTS = {
  length: [3, 5], topic: [6, 5], ends: [4, 2.5], starts: [3.5, 2.5], has: [3, 3], chunk: [3, 2.5], twice: [1.5, 2], double: [1.6, 1.2],
  same: [1.2, 1.6], mirror: [0.4, 1.6], vowels: [1.4, 1.8], without: [1.4, 1.8], points: [1.5, 3], power: [3.5, 2.5], gold: [2.5, 2], quick: [1, 1.6], clear: [1.5, 3.5], score: [1.5, 2],
};
/** The most that it makes sense to ask for. Of the others it is 6. */
const MOST = { clear: 1, quick: 1, points: 4, mirror: 4 };
const kindOfAsk = (text) => text.split(' ')[0];
/** Nobody here hurries on purpose, so more people would make quick words than do. */
const hurrying = (text) => (kindOfAsk(text) === 'quick' ? 0.25 : 0);

/** A few of every kind of challenge that make sense on a level, without their amounts. */
function candidates(n, { goal, perks }, topics) {
  const random = randomFrom(n * 1409 + 11);
  const rules = rulesFor(perks);
  const [type] = goal.split(' ');
  const size = type === 'long' ? parseInt(goal.split(' ').at(-1), 10) : type === 'powers' ? fewestFor(rules) : rules.min;
  const comes = (letters) => [...letters].every((ch) => !rules.missing.includes(ch) && (!rules.only || rules.only.includes(ch)));
  const all = [
    ...[5, 6, 7, 8, 9].filter((length) => length > size).map((length) => `length ${length}`),
    ...topics.map((topic) => `topic ${topic}`),
    ...Object.entries(LETTERS).flatMap(([kind, letters]) => [...letters].filter(comes).map((letter) => `${kind} ${letter}`)),
    ...CHUNKS.filter(comes).map((chunk) => `chunk ${chunk}`),
    'double', 'same', 'mirror', 'vowels 3', 'vowels 4', 'vowels 5',
    ...['e', 'a', 's'].filter(comes).flatMap((no) => [5, 6, 7].filter((length) => length > rules.min).map((length) => `without ${no} ${length}`)),
    'points', 'clear', 'gold', ...powersWith(rules).filter(({ from }) => from !== size).map(({ power }) => `power ${power}`), // not one that comes by itself
    'quick 4 10', 'quick 5 12', 'quick 5 15', 'quick 6 15', 'quick 7 15', // a finger needs a second for each
    ...(type === 'score' ? [] : ['score']),
  ].filter((text) => {
    const [kind, detail] = text.split(' ');
    if (rules.allDifferent && ['twice', 'double', 'same', 'mirror'].includes(kind)) return false;
    if (rules.backwards && ['starts', 'ends', 'same', 'mirror'].includes(kind)) return false; // the first or the last?
    if (rules.noEnd && text === `ends ${rules.noEnd}`) return false;
    if (rules.must && ((kind === 'without' && detail === rules.must) || (['has', 'twice'].includes(kind) && detail === rules.must))) return false;
    if (rules.odd === false && kind === 'mirror') return false;
    if (kind === 'vowels' && Number(detail) >= 4 && rules.vowels < 0.3) return false;
    if (kind === 'quick') return rules.rhythm !== 'turns' && rules.min === 3 && rules.odd === null && !rules.must && !rules.backwards && !rules.newLength;
    return true;
  });
  return all.map((text) => ({ text, at: random() })).sort((a, b) => a.at - b.at)
    .filter(({ text }, i, list) => list.slice(0, i).filter((other) => kindOfAsk(other.text) === kindOfAsk(text)).length < 3)
    .map(({ text }) => text);
}

/**
 * Are these two much the same thing to do? A word of seven letters, for instance,
 * also makes a Queen, and may well have no E. And what reads the same backwards
 * begins and ends with the same letter.
 */
function isSameTask(one, other, rules) {
  const [a, b] = [one, other].map(parseChallenge);
  const size = ({ kind, n, power }) => (power ? lettersFor(power, rules) : ['length', 'without'].includes(kind) ? n : NaN);
  const isMirrored = [a, b].every(({ kind }) => ['same', 'mirror'].includes(kind));
  return a.kind === b.kind || isMirrored || (a.letter && a.letter === b.letter) || Math.abs(size(a) - size(b)) <= 1;
}

/**
 * How many times winners would have done each challenge, had they looked for it,
 * and how many times they did it without: { text, done, free }, with a number for
 * each game. `text` has no amount yet.
 */
function opportunities(n, recipe, pace, sun, texts) {
  const games = [];
  for (const person of people(n)) {
    for (let i = 0; i < (games.length < 8 ? 10 : 5); i++) {
      const turns = [];
      const { won, score } = play(parseLevel(line({ ...recipe, asks: [] }, pace, sun), n), person, 400 + i, {
        most: lengthOf(n) * 3,
        sees: (words) => turns.push({ words: words.map(({ word }) => word), play: null, at: 0 }),
        at: ({ s }, result) => { if (turns.length) Object.assign(turns.at(-1), { play: result, at: s.time }); },
      });
      if (won) games.push({ person, score, turns: turns.filter((turn) => turn.play) });
    }
  }
  const random = randomFrom(n * 31 + 7);
  if (!games.length) return [];
  return texts.flatMap((text) => {
    const kind = kindOfAsk(text);
    if (kind === 'score') {
      return [{ text, done: games.map(({ score }) => score), free: [], step: 250 }]; // it comes to those who play well
    }
    if (kind === 'points' || kind === 'clear') {
      // Any amount goes, so try a few sizes of word.
      const of = ({ points, gone }) => (kind === 'points' ? points : gone.length);
      const sizes = kind === 'points' ? [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200] : [10, 12, 15, 18, 20, 25, 30, 35, 40];
      return sizes.map((size) => {
        const free = games.map(({ turns }) => turns.filter((turn) => of(turn.play) >= size).length);
        return { text: `${kind} ${size}`, done: free.map((times) => times * 1.3), free };
      });
    }
    const ask = { ...parseChallenge(text), need: 99, have: 0 };
    if (kind === 'quick') {
      const { n: count, seconds } = ask;
      const within = (most) => games.map(({ turns }) => Number(turns.some(({ at }, i) => i >= count - 1 && at - turns[i - count + 1].at < most)));
      return [{ text, done: within(seconds * 1.25), free: within(seconds) }];
    }
    if (kind === 'power') {
      const used = games.map(({ turns }) => sum(turns.map((turn) => doesFor(ask, turn.play, null))));
      return [{ text, done: used.map((times) => times * 1.2), free: used }];
    }
    if (kind === 'gold') return [{ text, done: games.map(({ turns }) => turns.length * 0.16), free: [] }];
    if (!['letters', 'length'].includes(isAbout(ask))) return [];
    const known = new Map(); // most words are there for many turns
    const fits = (word) => {
      if (!known.has(word)) known.set(word, doesFor(ask, { text: word }, null) > 0);
      return known.get(word);
    };
    const done = games.flatMap(({ person, turns }) => {
      const looks = PEOPLE[person].chase * 0.5; // there are two to look for
      const chances = turns.map(({ words, play: made }) => (fits(made.text) ? 1 : looks * chanceToSee(words.filter(fits), person)));
      return times(8, () => sum(chances.map((chance) => Number(random() < chance))));
    });
    const free = games.map(({ turns }) => turns.filter(({ play: made }) => fits(made.text)).length);
    return [{ text, done, free }];
  });
}

/** The amount that the right share of winners would reach, and how near that comes to it. */
function amountFor({ done, free, step = 1, most = 6 }, share) {
  const sorted = [...done].sort((a, b) => b - a);
  const reached = sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  const need = Math.max(1, Math.min(step > 1 ? Infinity : most, Math.round(reached / step))) * step;
  const reach = (list) => shareOf(list, (times) => times >= need);
  return { need, off: Math.abs(reach(done) - share), lucky: reach(free) };
}

const isMany = (ask) => Boolean(ask) && !ask.step && ask.need > 4;

/** Words of this size, or worth this much. */
const sizeOf = (text) => (['clear', 'points'].includes(kindOfAsk(text)) ? Number(text.split(' ')[1]) : NaN);

/**
 * Somebody who picks challenges for a level, a new one every time. `asks` are the
 * ones that a level made by hand wants, where only the amounts are open. `kinds`
 * are on the levels next to it, and `topics` are free around here. It has `had`
 * some already, which do not come again.
 */
function chooser(n, recipe, pace, { asks, kinds, topics, had = [] }) {
  const random = randomFrom(n * 977 + 3);
  const rules = rulesFor(recipe.perks);
  const found = opportunities(n, recipe, pace, 999, asks ?? candidates(n, recipe, topics));
  const used = new Set(had);
  /** Challenge i, to go with the `other` one. `out` is the one that it replaces, and why: { text, isEasy, isHard }. */
  return (i, other, out) => {
    const share = doersOf(n)[i];
    if (out && out.isEasy !== out.isHard) { // nor do the sizes that would be further off still
      const isWorse = (text) => (out.isEasy ? sizeOf(text) <= sizeOf(out.text) : sizeOf(text) >= sizeOf(out.text));
      found.filter(({ text }) => kindOfAsk(text) === kindOfAsk(out.text) && isWorse(text)).forEach(({ text }) => used.add(text));
    }
    const pool = found.filter(({ text }) => !used.has(text))
      .filter(({ text }) => (asks ? text === asks[i] || text.startsWith(`${asks[i]} `) : !other || !isSameTask(text, other.text, rules)))
      .map((one) => ({ ...one, most: Math.min(MOST[kindOfAsk(one.text)] ?? 6, !asks && i && isMany(other) ? 4 : 6) })) // six of both is a lot
      .map((one) => ({ ...one, ...amountFor(one, share) }));
    const isNew = ({ text }) => !kinds.includes(kindOfAsk(text));
    const good = pool.filter((one) => one.off < 0.2 && one.lucky < luckyOf(n) && (asks || isNew(one)));
    if (!pool.length) return null;
    const ofKind = (kind) => good.filter(({ text }) => kindOfAsk(text) === kind).length;
    const picked = good.length ? weighted(random, good, ({ text, off }) => (WEIGHTS[kindOfAsk(text)][i] / ofKind(kindOfAsk(text))) * (1.2 - 4 * off))
      : nearest(pool, (one) => one.off + Math.max(0, one.lucky - luckyOf(n)) + (isNew(one) ? 0 : 0.5));
    used.add(picked.text);
    return picked;
  };
}
const write = ({ text, need }) => (need > 1 ? `${text} ${need}` : text);
/** A challenge as it stands on a level, with its amount apart. */
function read(text) {
  const { kind, need } = parseChallenge(text);
  return { text: need > 1 ? text.slice(0, text.lastIndexOf(' ')) : text, need, most: MOST[kind] ?? 6, ...(kind === 'score' && { step: 250 }) };
}

/**
 * Let people play it with everything in place, again and again, and put right what
 * is off: the amount, so that it takes as long as it should, the pace, so that the
 * right share of them win, and the challenges. Some of them never look at those, as
 * a star should not come by itself. Returns what came of it in some fresh games.
 */
function settle(n, recipe, pace, asks, choose, [least, most]) {
  const scale = scaleFor(recipe);
  const isSunset = recipe.perks.includes('sunset');
  const doers = doersOf(n);
  const wanted = surviving(n, recipe);
  let games = []; // with this goal, and the next with each challenge as it is
  let looked = asks.map(() => []);
  let idle = asks.map(() => []);
  // The pace that it comes with was not chosen for nothing, so a few unlucky games cannot throw it far off.
  let tries = people(n).map((person) => ({ x: scale.toX(pace), person, won: wanted, counts: 6 }));
  const took = new Map(); // how long it was with each amount of the goal
  const seen = asks.map(() => []); // the challenges so far, and how far off each was
  let [sun, resized, swaps] = [0, 0, 0];
  const isWin = ({ won, time }) => won && (!sun || time <= sun);
  const timeOf = (list) => median(list.filter(isWin).map(({ time }) => time)) ?? NaN;
  const starOf = (list, i) => shareOf(list.filter(isWin), ({ stars, score }) => (asks[i].text === 'score' ? score >= asks[i].need : stars[i + 1]));
  /** How often it came to people who never looked for it. Points always do, to those who play well. */
  const luckOf = (list, i) => (asks[i].text === 'score' ? 0 : starOf(list, i));
  /** As many points as the right share of these winners have. */
  const pointsFor = (winners, i) => ({ ...asks[i], need: amountFor({ done: winners.map(({ score }) => score), free: [], step: 250 }, doers[i]).need });
  const playAll = (count, from, how) => gamesOf(n, line({ ...recipe, asks: asks.map(write) }, pace, 999), count, { from, ...how });
  const setSun = () => {
    const end = median(games.map(({ won, time }) => (won ? time : Infinity)), chanceOf(n));
    if (isSunset) sun = Math.ceil(Math.min(lengthOf(n) * 1.7, end) / 5) * 5;
  };
  /** The pace that the last games speak for. */
  const paceFrom = (now) => {
    tries = [...tries.map((game) => ({ ...game, counts: game.counts * 0.85 })), ...now.map(({ person, won }) => ({ x: scale.toX(pace), person, won, counts: 1 }))];
    const x = Math.min(hardestFor(n, recipe), Math.max(scale.easiest, fit(n, tries, wanted, scale)));
    return Math.min(most, Math.max(least, scale.toPace(x)));
  };

  for (let round = 0; round < 12; round++) {
    const isLast = round === 11; // nothing new any more, as nobody would try it
    const now = playAll(6, 300 + round * 30);
    const lazy = playAll(3, 1300 + round * 30, { chase: 0 });
    games.push(...now);
    looked.forEach((list) => list.push(...now));
    idle.forEach((list) => list.push(...lazy));
    setSun();
    let isDone = round >= 3;

    const next = paceFrom(now);
    const step = Math.abs(scale.toX(next) - scale.toX(pace));
    if (step > 0.02) pace = next;

    const long = timeOf(games) / lengthOf(n);
    if (!isLast && games.filter(isWin).length >= 10 && Math.abs(long - 1) > 0.1 && resized < 5) {
      const goal = scaled(recipe, Math.min(1.4, Math.max(0.7, 1 / long)));
      const off = (share) => Math.abs(Math.log(share));
      took.set(recipe.goal, long);
      const wasWorse = took.has(goal) && off(took.get(goal)) >= off(long); // or it would go to and fro for ever
      if (goal && goal !== recipe.goal && !wasWorse) {
        recipe = { ...recipe, goal };
        resized++;
        games = [];
        [looked, idle] = [asks.map(() => []), asks.map(() => [])];
        continue;
      }
    }
    if (step > 0.08) { isDone = false; games = []; }

    /** What to ask for instead of challenge i, if anything. */
    const better = (i) => {
      const [ask, other] = [asks[i], asks[1 - i]];
      const winners = looked[i].filter(isWin);
      if (winners.length < 24) isDone = false; // too few to be sure
      if (winners.length < 10 || ask.isKept) return null;
      const room = winners.length < 24 ? 0.25 : 0.15; // of so few, chance alone moves the share by more than a tenth
      const share = starOf(looked[i], i) + hurrying(ask.text);
      const lucky = idle[i].filter(isWin).length >= 8 ? luckOf(idle[i], i) : 0;
      const own = people(n).map((person) => winners.filter((game) => game.person === person)).filter((list) => list.length >= 12);
      const isRare = !hurrying(ask.text) && ask.text !== 'score' && own.some((list) => starOf(list, i) < 0.06); // for some sort of people
      const isEasy = share > doers[i] + room || lucky > luckyOf(n);
      const isHard = share < doers[i] - room || isRare;
      const off = Math.abs(share - doers[i]) + Math.max(0, lucky - luckyOf(n));
      seen[i].push({ ask, off });
      if (!isEasy && !isHard) return null;
      if (ask.text === 'score') return isLast ? null : pointsFor(winners, i);
      const by = (ask.step ?? 1) * Math.max(1, Math.round(ask.need / (ask.step ?? 1) / 8));
      const need = ask.need + (isEasy ? by : -by);
      const tried = [...(ask.tried ?? []), ask.need];
      if (!isLast && isEasy !== isHard && need > 0 && need <= (ask.step ? Infinity : ask.most ?? 6) && !tried.includes(need)) return { ...ask, need, tried };
      const fresh = !isLast && swaps++ < 6 ? choose(i, other, { text: ask.text, isEasy, isHard }) : null;
      if (fresh) return fresh;
      // Nothing left to try: back to the nearest one there was.
      const [nearer] = seen[i].filter((one) => !isSameTask(one.ask.text, other.text, rulesFor(recipe.perks))).sort((a, b) => a.off - b.off);
      return nearer?.off < off - 0.05 ? { ...nearer.ask, isKept: true } : null;
    };
    for (const i of [0, 1]) { // one after the other, as they have to go together
      const ask = better(i);
      if (!ask) continue;
      asks = asks.with(i, ask);
      if (ask.text === 'score') continue;
      isDone = false;
      [looked[i], idle[i]] = [[], []];
    }
    if (isDone) break;
  }

  let lazy = [];
  const playLast = (from) => {
    games = playAll(12, from);
    lazy = playAll(6, from + 100, { chase: 0 });
    setSun();
  };
  playLast(2300);
  if (Math.abs(shareOf(games) - wanted) > 0.1) { // a last small step
    pace = paceFrom(games);
    playLast(2600);
  }
  if (games.some(isWin)) asks = asks.map((ask, i) => (ask.text === 'score' ? pointsFor(games.filter(isWin), i) : ask));
  return {
    recipe, pace, sun, asks, games, time: timeOf(games), won: shareOf(games, isWin),
    shares: asks.map(({ text }, i) => Math.min(1, starOf(games, i) + hurrying(text))), lucky: asks.map((_, i) => luckOf(lazy, i)),
  };
}

// ------------------------------------------------------------ one level

const STAND_INS = ['length 6 2', 'ends t 4']; // until the real challenges are known

/** How often somebody wins who only traces what the bees point out. */
const ledShare = (n, stage) => shareOf(times(10, (i) => winsItself(stage, i + 1, { hints: true })), Boolean);

/** How a level came out, as a line, and how far off it is. */
function judge(n, { recipe, pace, sun, asks, games, time, won, shares, lucky }, isByHand = false) {
  const both = asks.map(write);
  if (shares[1] > shares[0] + 0.1 && !isByHand) [both, shares, lucky].forEach((list) => list.reverse()); // the easier one first
  const text = line({ ...recipe, asks: both }, pace, sun);
  const shuffles = sum(games.map((game) => game.shuffles)) / games.length;
  const alone = times(12, (i) => winsItself(parseLevel(text, n), i + 1)).filter(Boolean).length;
  const over = (off, most) => Math.max(0, off - most);
  const bad = alone + 4 * over(ledShare(n, parseLevel(text, n)), ledOf(n, recipe.perks)) + over(shuffles, 1.2) + 6 * over(missOf(n, recipe.perks, won), 0.1) + 3 * over(Math.abs(Math.log(time / lengthOf(n))), 0.25)
    + sum(shares.map((share, i) => 3 * over(Math.abs(share - doersOf(n)[i]), 0.2))) + sum(lucky.map((share) => 4 * over(share, luckyOf(n))));
  return { n, text, bad: won && !Number.isNaN(bad) ? bad : 99, won, time, shuffles, shares, lucky }; // without a winner nothing can be said
}

/** Put a level right that is there already, and leave as it is what is fine. */
function mend(n, text, { usual, kinds, topics, near }) {
  const { goal, perks, asks: texts } = parts(text);
  const [type, ...more] = goal.split(' ');
  const recipe = { goal, perks, words: type === 'spell' ? [...more, ...wordsFor(n, more)] : undefined };
  const pace = Number(text.split('|')[2]);
  let choose = null;
  const another = (...which) => {
    choose ??= chooser(n, recipe, pace, { kinds, topics, had: texts.map((one) => read(one).text) });
    return choose(...which);
  };
  const asks = texts.map(read);
  for (const i of [1, 0]) { // the same again, as next door or as the other one?
    const [mine, other] = [asks[i], asks[1 - i]];
    if (kinds.includes(kindOfAsk(mine.text)) || near.some((ask) => ask.startsWith('topic') && read(ask).text === mine.text)
      || (i && (isSameTask(mine.text, other.text, rulesFor(perks)) || (isMany(mine) && isMany(other))))) asks[i] = another(i, other) ?? mine;
  }
  return judge(n, settle(n, recipe, pace, asks, another, limits(recipe, usual)));
}

/** Make a level of one of these mixtures. */
function tune(n, choices, { usual, kinds = [], topics }) {
  let best = null;
  for (const choice of choices.slice(0, 4)) { // one of them will do, and each takes about a minute
    const { toPace, easiest, hardest } = scaleFor(choice);
    const [type, ...more] = choice.goal.split(' ');
    let recipe = { ...choice, asks: STAND_INS, words: type === 'spell' ? more : undefined, pattern: type === 'wax' ? more[0] : undefined };
    let pace = isTurns(choice) ? toPace((easiest + hardest) / 2) : likely(n);
    recipe = { ...recipe, goal: setAmount(n, recipe, pace) };
    if (type === 'wax') [, recipe.pattern] = recipe.goal.split(' ');
    const first = setPace(n, recipe);
    const promise = limits(recipe, usual);
    pace = Math.min(promise[1], Math.max(promise[0], first.pace));
    recipe = { ...recipe, goal: setAmount(n, recipe, pace) };
    const choose = chooser(n, recipe, pace, { asks: choice.asks, kinds, topics });
    const asks = [choose(0)];
    asks.push(choose(1, asks[0]));
    if (!asks.every(Boolean)) continue;

    const made = judge(n, settle(n, recipe, pace, asks, choose, promise), Boolean(choice.asks));
    if (first.tooHard) made.bad += 2;
    if (!best || made.bad < best.bad - 0.5) best = made; // the first one is the best mixture
    if (choice.asks || best.bad < 0.5) break;
  }
  return best;
}

/** What a worker does: see how a level is, put it right, or make a new one. */
function work({ n, games, text, choices, ...around }) {
  if (games) return report(n, games);
  const mended = text && mend(n, text, around);
  if (mended?.bad < 0.5) return mended;
  const made = tune(n, choices, around);
  return mended && !(made?.bad < mended.bad - 0.5) ? mended : made;
}

// ------------------------------------------------------------ all of it

const percent = (x) => `${Math.round(x * 100)}%`.padStart(4);

/** What is not as it should be with a level that came out like this. */
function faultsOf(n, { won, time, shares, lucky, led }) {
  const long = time / lengthOf(n);
  const { perks } = levelAt(n);
  return [
    led > ledOf(n, perks) + 0.1 && `${percent(led).trim()} win with the hints alone`,
    missOf(n, perks, won) > 0.12 && `${percent(won).trim()} win, not ${percent(chanceOf(n)).trim()}`,
    (long < 0.7 || long > 1.35) && `takes ${Math.round(time)} s, not ${Math.round(lengthOf(n))} s`,
    ...shares.map((share, i) => Math.abs(share - doersOf(n)[i]) > 0.25 && `star ${i + 2} for ${percent(share).trim()}`),
    ...lucky.map((share, i) => share > luckyOf(n) + 0.05 && `star ${i + 2} by itself for ${percent(share).trim()}`),
  ].filter(Boolean);
}

/** How simulated people of every sort get on with a level as it is. */
function report(n, games) {
  const row = {};
  const [all, lazy] = [[], []];
  for (const person of ['casual', 'average', 'good', 'expert']) {
    const own = times(games, (i) => play(levelAt(n), person, 1000 + i, { most: 900 }));
    const won = own.filter(isWon);
    row[person] = { won: shareOf(own), time: won.length ? median(won.map(({ time }) => time)) : NaN, stars: [1, 2].map((i) => shareOf(won, ({ stars }) => stars[i])) };
    if (!people(n).includes(person)) continue;
    all.push(...own);
    lazy.push(...times(Math.ceil(games / 2), (i) => play(levelAt(n), person, 5000 + i, { most: 900, chase: 0 })));
  }
  const starsOf = (list) => [1, 2].map((i) => shareOf(list.filter(isWon), ({ stars }) => stars[i]));
  const kinds = levelAt(n).asks.map(({ kind }) => kind);
  const shares = starsOf(all).map((share, i) => Math.min(1, share + hurrying(kinds[i])));
  const lucky = starsOf(lazy).map((share, i) => (kinds[i] === 'score' ? 0 : share)); // points come to all who play well
  const time = median(all.filter(isWon).map((game) => game.time));
  return { n, row, faults: faultsOf(n, { won: shareOf(all), time, shares, lucky, led: ledShare(n, levelAt(n)) }) };
}

/** What a goal comes down to: to make power letters is to spell long words. */
const sortOf = (goal) => goal.split(' ')[0].replace('powers', 'long');
/** What two levels should not have in common. */
const looks = ({ goal, perks }) => ({ goal: sortOf(goal), perks: perks.map(idOf) });
const parts = (text) => {
  const [stars, perks] = text.split('|').map((part) => part.trim());
  const [goal, ...asks] = stars.split(', ');
  return { goal, asks, perks: perks.split(' ').filter(Boolean) };
};

/** Is this too much like the levels near number n? */
function isLikeOthers(n, level, made, from, to) {
  const mine = looks(level);
  return made.some((other) => {
    const gap = other.n - n;
    if (!gap || gap < from || gap > to) return false;
    const { goal, perks } = looks(parts(other.text));
    return (Math.abs(gap) === 1 && goal === mine.goal) || mine.perks.some((perk) => perks.includes(perk));
  });
}

/** The middle time between bees on the ten nearest levels with ordinary ones. */
function usualAt(n, made) {
  const isPlain = (perk) => perk !== 'five' && !PERKS[idOf(perk)].groups.some((group) => ['speed', 'rhythm'].includes(group));
  const plain = made.filter((other) => other.n !== n && parts(other.text).perks.every(isPlain));
  const near = plain.sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n)).slice(0, 10);
  return median(near.map(({ text }) => Number(text.split('|')[2])));
}

/** The challenges on the other levels up to this far away. */
const asksAround = (n, made, far) => made.filter((other) => other.n !== n && Math.abs(other.n - n) <= far).flatMap(({ text }) => parts(text).asks);
const isRepeated = (n, text, made) => asksAround(n, made, 1).some((ask) => parts(text).asks.some((mine) => kindOfAsk(mine) === kindOfAsk(ask)));

/** All that there is to know to make a level, when the ones in `made` are there. */
function jobFor(level, made) {
  const { n } = level;
  const near = asksAround(n, made, 9);
  return {
    ...level,
    near,
    usual: made.length > 20 ? usualAt(n, made) : 0,
    kinds: asksAround(n, made, 1).map(kindOfAsk),
    topics: Object.keys(TOPICS).filter((topic, i) => i === n % 10 && !near.some((ask) => ask.startsWith(`topic ${topic}`))), // ten of them, so none comes twice within ten levels
  };
}

const tell = ({ n, text, bad, won, time, shuffles, shares, lucky }) => console.log(
  `${String(n).padStart(3)}${isHard(n) ? '!' : ' '} ${text.padEnd(90)} won ${percent(won)} of ${percent(chanceOf(n))}  ${Math.round(time)}s of ${Math.round(lengthOf(n))}s`
  + `  stars ${shares.map(percent).join('')}  without looking ${lucky.map(percent).join('')}  shuffles ${shuffles.toFixed(1)}${bad > 0.1 ? `  <- off by ${bad.toFixed(1)}` : ''}`,
);

/** Make these levels, first the even ones and then those between them. */
async function make(list, made) {
  for (const odd of [0, 1]) {
    const mine = list.filter(({ n }) => n % 2 === odd);
    const before = made.filter((level) => !list.some(({ n }) => n === level.n && n % 2 >= odd));
    const done = await share(mine.map((level) => jobFor(level, before)), tell);
    made = [...made.filter((level) => !done.some(({ n }) => n === level.n)), ...done].sort((a, b) => a.n - b.n);
  }
  return made;
}

/** Make levels again until none is too much like its neighbours, or breaks a promise. */
async function lookAgain(made, drafts) {
  for (let round = 1; round <= 5; round++) {
    const again = made.filter(({ n, text }) => {
      if (n <= FIRST.length) return false;
      const [least, most] = limits(parts(text), usualAt(n, made));
      const pace = Number(text.split('|')[2]);
      return isRepeated(n, text, made.filter((other) => other.n < n)) || isLikeOthers(n, parts(text), made, -3, -1) || pace < least * 0.95 || pace > most * 1.05;
    }).map(({ n }) => ({ n, choices: drafts[n - 1].filter((choice) => !isLikeOthers(n, choice, made, -3, 3)) })).filter(({ choices }) => choices.length);
    if (!again.length) break;
    console.log(`Round ${round}: another look at ${again.map(({ n }) => n).join(', ')}`);
    made = await make(again, made);
  }
  return made;
}

/** Have all processors work on these jobs. `tell` hears of each one as it is done. */
async function share(jobs, tell = () => {}) {
  const results = [];
  let next = 0;
  await Promise.all(times(Math.min(jobs.length, Math.max(1, availableParallelism() - 1)), () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    const give = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate().then(resolve));
    worker.on('message', (result) => {
      if (result) results.push(result);
      if (result) tell(result);
      give();
    });
    worker.on('error', reject);
    give();
  })));
  return results.sort((a, b) => a.n - b.n);
}

/** Some more words to collect on a level that has these. */
function wordsFor(n, words) {
  const random = randomFrom(n * 1181);
  return WORDS.filter((word) => suits(word, n) && !words.includes(word)).map((word) => ({ word, at: random() })).sort((a, b) => a.at - b.at).slice(0, 8).map(({ word }) => word);
}

/** The perks of a level that is there already, with its own goal and with two others. */
function mixturesOf(n, made, drafts) {
  if (n <= FIRST.length) return drafts[n - 1];
  const { goal, perks } = parts(made[n - 1].text);
  const [type, ...more] = goal.split(' ');
  const random = randomFrom(n * 1187);
  const near = made.filter((other) => Math.abs(other.n - n) === 1).map(({ text }) => looks(parts(text)).goal);
  const others = Object.keys(GOAL_WEIGHTS).filter((name) => name !== type && !near.includes(sortOf(name)) && isGoalFor(name, n, perks));
  return [type, ...others.map((name) => ({ name, at: random() / GOAL_WEIGHTS[name] })).sort((a, b) => a.at - b.at).slice(0, 2).map(({ name }) => name)].map((name) => {
    if (name === 'long') return { perks, goal: `long ${type === name ? more.at(-1) : rulesFor(perks).min === 5 || perks.includes('even') ? '6+' : '5+'}` };
    if (name === 'spell') return { perks, goal: `spell ${[...(type === name ? more : []), ...wordsFor(n, more)].slice(0, 9).join(' ')}` };
    return { perks, goal: name };
  });
}

const LIST = /(const LEVELS = `\n)([^`]*)/;
const linesIn = (source) => source.match(LIST)[2].trim().split('\n');
/** Put these levels into js/levels.js. When they are not all of them, the others stay as they are. */
function save(made) {
  const source = readFileSync(FILE, 'utf8'); // as it is now, as making them may have taken half an hour
  const lines = made.length === COUNT ? [] : linesIn(source);
  made.forEach(({ n, text }) => { lines[n - 1] = text.trim(); });
  writeFileSync(FILE, source.replace(LIST, (_, start) => `${start}${lines.join('\n')}\n`));
}

const [, , command, ...rest] = process.argv;
/** Numbers of levels, each once. */
const only = [...new Set((command === 'write' ? rest : [command, ...rest]).filter(Boolean).map(Number))];
const isCount = (n) => Number.isInteger(n) && n > 0;

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage(work(job)));
} else if (command === 'check' && rest.length < 2 && isCount(Number(rest[0] ?? 20))) {
  const games = Number(rest[0] ?? 20);
  for (const { n, row, faults } of await share(times(LEVEL_COUNT, (i) => ({ n: i + 1, games })))) {
    const { goal, asks, perks, pace, perWord, hard } = levelAt(n);
    console.log(`${String(n).padStart(3)}${hard ? '!' : ' '} ${[goalText(goal), ...asks.map(challengeText)].join(', ').padEnd(96)} ${perks.join(' ').padEnd(34)} ${String(perWord ?? pace).padEnd(4)}`
      + Object.entries(row).map(([person, { won, time, stars }]) => ` ${person} ${percent(won)} ${String(Math.round(time)).padStart(3)}s ${stars.map(percent).join('')}`).join(' |')
      + (faults.length ? `  <- ${faults.join(', ')}` : ''));
  }
} else if (command === 'draft' && !rest.length) {
  draft().forEach(([{ goal, perks }], i) => console.log(`${String(i + 1).padStart(3)}${isHard(i + 1) ? '!' : ' '} ${goal.padEnd(16)} ${perks.join(' ')}`));
} else if ((command === 'write' && !only.length) || !only.every((n) => isCount(n) && n <= COUNT)) {
  console.error(`What is "${process.argv.slice(2).join(' ')}"? The commands are at the top of tools/levels.mjs.`);
  process.exitCode = 1;
} else {
  const drafts = draft();
  let made = linesIn(readFileSync(FILE, 'utf8')).map((text, i) => ({ n: i + 1, text }));
  if (only.length) {
    made = await make(only.map((n) => ({
      n, text: n > FIRST.length ? made[n - 1].text : '', choices: [...mixturesOf(n, made, drafts), ...(n > FIRST.length ? drafts[n - 1].filter((choice) => !isLikeOthers(n, choice, made, -3, 3)) : [])],
    })), made);
  } else made = await lookAgain(await make(drafts.map((choices, i) => ({ n: i + 1, choices })), []), drafts);

  const mine = made.filter(({ n }) => !only.length || only.includes(n));
  if (!only.length && mine.length !== COUNT) throw new Error(`Only ${mine.length} levels came out, so nothing is written.`);
  if (!only.length || command === 'write') save(mine);
}
