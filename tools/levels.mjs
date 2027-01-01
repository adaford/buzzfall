// Makes the levels of the map and writes them into js/levels.js.
//
//   node tools/levels.mjs             make them all again (about 20 minutes)
//   node tools/levels.mjs 21 22       show how these would come out, and change nothing
//   node tools/levels.mjs draft       show the mixtures only
//   node tools/levels.mjs check [n]   have simulated people play each one n times
//
// A level is a random mixture of perks, a goal and two challenges. Simulated
// people play it to find out how far they get in the time it should take, which
// sets the amount, and how often they win at different paces, which sets the
// pace. What they could have done on the way sets the challenges: most winners
// should manage the first, and few the second. Levels that turn out too much like
// their neighbours are then made again.

import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { challengeText, doesFor, isAbout, parseChallenge } from '../js/challenges.js';
import { goalText } from '../js/goals.js';
import { LEVEL_COUNT, WAX, isHard, levelAt, parseLevel } from '../js/levels.js';
import { PERKS, goTogether, rulesFor } from '../js/perks.js';
import { TOPICS } from '../js/topics.js';
import { PEOPLE, chanceToSee, median, play, winsItself } from './players.mjs';

const COUNT = 150;
const FILE = new URL('../js/levels.js', import.meta.url);

/** Made by hand: each shows something new. The challenges are without their amounts. */
const FIRST = [
  'words | | length 5, power honey',
  'words | duos | chunk th, length 6',
  'spell bee honey rose garden flower clover | vowels | topic animal, vowels 4',
  'long 4+ | surge | power bomb, clear',
  'words | ice slow | ends t, length 6',
  'wax floor | bigbombs | starts s, points',
  'babies | leak | topic food, double',
  'words | four jokers | length 6, topic animal',
  'words | turns | has b, length 7',
  'score | fast delivery | power bolt, clear',
  'words | upside friendly | ends d, same',
  'spell honey sunny daisy nectar meadow | dry ings | chunk ing, without e 5',
  'words | rows storm | gold, clear',
  'score | five hints | twice e, length 7',
  'long 5+ | goo delivery | topic food, score',
];

/** The other perks turn up in this order, one every one or two levels. */
const LATER = `rocks twins queen windy freeze sunset plural mystery tidy flood streak shuffle doubleblast
  patient fickle must second crowded waves tumbled nopower noends vowelblast missing low messy norepeat ticking odd
  thief moon snowball narrow carousel tricky even different flicker strict short rising single backwards`.split(/\s+/);
const firstLevelOf = (i) => 16 + Math.round(i * 1.4);

/** To collect. Later levels have the longer ones. */
const WORDS = `bees hive wing buzz tree leaf seed rose lily iris moss fern plum pear nest song
  sunny daisy petal swarm tulip bloom honey clover pollen nectar flower garden summer meadow orchard blossom
  picnic spring breeze butter candy sugar syrup treat berry cherry peach lemon melon apple maple acorn branch
  stinger bumble wings stripe buzzing beetle robin finch sparrow cricket spider rabbit turtle salad
  carrot tomato potato pumpkin pancake popcorn muffin cookie biscuit sunset rainbow thunder lantern
  blanket holiday morning evening weather shower puddle umbrella sunlight sunshine sunburn
  sunflower honeycomb butterfly ladybug lavender dragonfly caterpillar grasshopper hummingbird
  raspberry blueberry strawberry blackberry marmalade cinnamon buttercup dandelion mushroom squirrel
  lemonade barbecue campfire fireworks wildflower bumblebee honeydew beekeeper playground waterfall`.split(/\s+/);
const suits = (word, n) => word.length >= (n < 40 ? 4 : n < 80 ? 5 : 6) && word.length <= (n < 30 ? 6 : n < 60 ? 8 : 9);

/** Perks that say which words count: more than one or two is no fun. */
const STRICT_ABOUT_WORDS = ['four', 'five', 'odd', 'even', 'must', 'noends', 'norepeat', 'different', 'backwards', 'single'];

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
/** The share of games people should win. */
const chanceOf = (n) => between(n, [[1, 0.98], [10, 0.93], [20, 0.87], [40, 0.79], [80, 0.7], [150, 0.6]]) - (isHard(n) ? 0.12 : 0);
/** The share of winners that should do the first challenge, and the second. */
const doersOf = (n) => [between(n, [[1, 0.85], [20, 0.65]]), between(n, [[1, 0.55], [20, 0.3]])];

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
      const has = (...ids) => perks.some((perk) => ids.includes(idOf(perk)));
      const [last] = recent(({ goal }) => goal.split(' ')[0], n, 1);
      const lately = recent(({ goal }) => goal.split(' ')[0], n, 3);
      const type = weighted(random, ['words', 'long', 'score', 'spell', 'powers', 'wax', 'babies', 'hold'], (name) => {
        if (name === last || (name !== 'words' && lately.includes(name))) return 0;
        if (name === 'powers' && has('nopower', 'surge', 'four', 'five', 'even')) return 0; // none, or one with every word
        if (name === 'hold' && (n < 20 || has('turns', 'slow', 'sunset', 'freeze', 'tidy'))) return 0;
        if (name === 'babies' && has('rising')) return 0;
        if (name === 'spell' && has('missing', 'friendly', 'must', 'thief')) return 0;
        return { words: 2.2, long: 1.8, score: 1.6, spell: 2.4, powers: 1.6, wax: 2.6, babies: 2.2, hold: 1.2 }[name];
      });
      if (type === 'long') return `long ${has('five', 'even') || (n > 60 && random() < 0.35) ? 6 : 5}+`;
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

/** Who tries a level out. It is made for people who have got the hang of it. */
const people = (n) => (n <= 10 ? ['casual', 'average', 'good'] : ['average', 'good', 'expert']);
const isTurns = ({ perks }) => perks.includes('turns');
const line = ({ goal, perks, asks }, pace, sun) => [[goal, ...asks].join(', '), perks.join(' '), pace.toFixed(2), ...(sun ? [sun] : [])].join(' | ');

/** Games by everybody who tries level n out, `games` by each. */
const gamesOf = (n, text, games, { from = 0, most = lengthOf(n) * 3, ...watch } = {}) => people(n).flatMap((person) => times(
  games,
  (i) => play(parseLevel(text, n), person, from + i + 1, { most, ...watch }),
));
const shareOf = (games) => games.filter(({ won }) => won).length / games.length;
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
function scaled(goal, by) {
  const [type, amount, size] = goal.split(' ');
  if (type === 'spell' || type === 'wax') return null;
  const [step, least] = { score: [250, 4], hold: [10, 9], words: [1, 10] }[type] ?? [1, 3];
  return [type, Math.max(least, Math.round((amount * by) / step)) * step, size].filter(Boolean).join(' ');
}

/** Paces are compared as how hard they make it, where a step of 1 is e times as hard. */
const scaleFor = (recipe) => (isTurns(recipe) ? { toPace: (x) => Math.exp(x), easiest: Math.log(2), hardest: Math.log(8) }
  : { toPace: (x) => Math.exp(-x), easiest: -Math.log(3), hardest: -Math.log(0.4) });

/**
 * Try a few paces and draw the curve through how often people won. Returns the
 * pace at which the right share of them does.
 */
function setPace(n, recipe, games = 4) {
  const { toPace, easiest, hardest } = scaleFor(recipe);
  const wanted = recipe.perks.includes('sunset') ? 1 - (1 - chanceOf(n)) * 0.4 : chanceOf(n);
  let [low, high] = [easiest, hardest];
  // Two made-up games, so that the curve has two ends even if everybody wins.
  const tries = [{ x: low - 0.4, won: 1, games: 1 }, { x: high + 0.4, won: 0, games: 1 }];
  for (let i = 0; i < 5; i++) {
    const x = (low + high) / 2;
    const all = gamesOf(n, line(recipe, toPace(x), 999), games, { from: i * 20 });
    tries.push({ x, won: shareOf(all), games: all.length });
    if (shareOf(all) < wanted) high = x; else low = x;
  }
  // The chance to win at x is taken to be 1 / (1 + e^(5 (x - middle))).
  const chance = (x, middle) => 1 / (1 + Math.exp(5 * (x - middle)));
  let [from, to] = [easiest - 2, hardest + 2];
  for (let i = 0; i < 30; i++) {
    const middle = (from + to) / 2;
    const surplus = sum(tries.map(({ x, won, games: count }) => count * (won - chance(x, middle))));
    if (surplus > 0) from = middle; else to = middle;
  }
  const x = (from + to) / 2 - Math.log(wanted / (1 - wanted)) / 5;
  const most = isTurns(recipe) ? hardest : Math.min(hardest, -Math.log(quickest(n)));
  return { pace: toPace(Math.min(most, Math.max(easiest, x))), tooHard: x < easiest };
}

// -------------------------------------------------------------- challenges

const LETTERS = { ends: 'deghklmnprsty', starts: 'abcdefghlmnoprstw', has: 'bfghkmpvwxyzj', twice: 'eaostlnr' };
const CHUNKS = ['th', 'ch', 'sh', 'st', 'ea', 'ou', 'ing', 'er', 'ed', 'tr', 'ai', 'ck', 'll', 'oo', 'ee', 'nd'];
/** How often each kind comes up, for the first challenge and for the second. */
const WEIGHTS = {
  length: [3, 5], topic: [6, 5], ends: [4, 2.5], starts: [3.5, 2.5], has: [3, 3], chunk: [3, 2.5], twice: [1.5, 2], double: [1.6, 1.2],
  same: [1.2, 1.6], mirror: [0.4, 1.6], vowels: [1.4, 1.8], without: [1.4, 1.8], points: [1.5, 3], power: [3.5, 2.5], gold: [2.5, 2], quick: [1, 1.6], clear: [1.5, 3.5], score: [1.5, 2],
};

/** A few of every kind of challenge that make sense on a level, without their amounts. */
function candidates(n, { goal, perks, asks: wanted }) {
  const random = randomFrom(n * 1409 + 11);
  const rules = rulesFor(perks);
  const [type] = goal.split(' ');
  const size = type === 'long' ? parseInt(goal.split(' ').at(-1), 10) : rules.min;
  const comes = (letters) => [...letters].every((ch) => !rules.missing.includes(ch) && (!rules.only || rules.only.includes(ch)));
  const all = [
    ...[5, 6, 7, 8, 9].filter((length) => length > size).map((length) => `length ${length}`),
    ...Object.keys(TOPICS).map((topic) => `topic ${topic}`),
    ...Object.entries(LETTERS).flatMap(([kind, letters]) => [...letters].filter(comes).map((letter) => `${kind} ${letter}`)),
    ...CHUNKS.filter(comes).map((chunk) => `chunk ${chunk}`),
    'double', 'same', 'mirror', 'vowels 3', 'vowels 4', 'vowels 5',
    ...['e', 'a', 's'].filter(comes).flatMap((no) => [5, 6, 7].filter((length) => length > rules.min).map((length) => `without ${no} ${length}`)),
    'points', 'clear', 'gold', 'power honey', 'power bomb', 'power bolt', 'power queen',
    'quick 3 10', 'quick 4 12', 'quick 4 15', 'quick 5 15', 'quick 5 20', // a finger needs a second for each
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
  // On the levels made by hand only the amounts are open.
  if (wanted) return wanted.map((want) => [want]);
  const few = all.map((text) => ({ text, kind: text.split(' ')[0], at: random() })).sort((a, b) => a.at - b.at)
    .filter(({ kind }, i, list) => list.slice(0, i).filter((other) => other.kind === kind).length < (kind === 'topic' ? 4 : 3))
    .map(({ text }) => text);
  return [few, few];
}

/**
 * How many times people would have done each challenge, had they looked for it:
 * { text, done: for each game played, how often }. `text` has no amount yet.
 */
function opportunities(n, recipe, pace, sun, texts) {
  const games = [];
  for (const person of people(n)) {
    for (let i = 0; i < 4; i++) {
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
    const [kind] = text.split(' ');
    if (kind === 'score') {
      return [{ text, done: games.map(({ score }) => score), step: 250 }];
    }
    if (kind === 'points' || kind === 'clear') {
      // Any amount goes, so try a few sizes of word.
      const of = ({ points, gone }) => (kind === 'points' ? points : gone.length);
      const sizes = kind === 'points' ? [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200] : [10, 12, 15, 18, 20, 25, 30, 35];
      return sizes.map((size) => ({ text: `${kind} ${size}`, done: games.map(({ turns }) => turns.filter((turn) => of(turn.play) >= size).length * 1.3), most: kind === 'clear' ? 1 : 4 }));
    }
    const ask = { ...parseChallenge(text), need: 99, have: 0 };
    if (kind === 'quick') {
      const { n: count, seconds } = ask;
      return [{ text, done: games.map(({ turns }) => Number(turns.some(({ at }, i) => i >= count - 1 && at - turns[i - count + 1].at < seconds * 1.25))), most: 1 }];
    }
    if (kind === 'power') return [{ text, done: games.map(({ turns }) => sum(turns.map((turn) => doesFor(ask, turn.play, null)))) }];
    if (kind === 'gold') return [{ text, done: games.map(({ turns }) => turns.length * 0.16) }];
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
    return [{ text, done, ...(kind === 'mirror' && { most: 4 }) }]; // there are few of those
  });
}

/** The amount that the right share of winners would reach, and how near that comes to it. */
function amountFor({ done, step = 1, most = 6 }, share) {
  const sorted = [...done].sort((a, b) => b - a);
  const reached = sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  const need = Math.max(1, Math.min(step > 1 ? Infinity : most, Math.round(reached / step))) * step;
  return { need, off: Math.abs(done.filter((n) => n >= need).length / done.length - share) };
}

/** Pick the two challenges, then let people play with them and set the amounts right. */
function setAsks(n, recipe, pace, sun, avoid) {
  const random = randomFrom(n * 977 + 3);
  const choices = candidates(n, recipe);
  const found = opportunities(n, recipe, pace, sun, [...new Set(choices.flat())]);
  const kindOfAsk = (text) => text.split(' ')[0];
  const picked = [];
  const doers = doersOf(n);
  doers.forEach((share, i) => {
    const sizes = found
      .filter(({ text }) => choices[i].some((choice) => text === choice || text.startsWith(`${choice} `)))
      .map((one) => ({ ...one, ...amountFor(one, share) }));
    const fits = sizes.filter(({ text, off }) => off < 0.2 && !picked.some((other) => kindOfAsk(other.text) === kindOfAsk(text)) && !avoid.includes(kindOfAsk(text)));
    const pool = fits.length ? fits : sizes.filter(({ text }) => !picked.some((other) => kindOfAsk(other.text) === kindOfAsk(text)));
    if (!pool.length) return;
    const ofKind = (kind) => pool.filter(({ text }) => kindOfAsk(text) === kind).length;
    picked.push(fits.length ? weighted(random, pool, ({ text, off }) => (WEIGHTS[kindOfAsk(text)][i] / ofKind(kindOfAsk(text))) * (1.2 - 4 * off)) : nearest(pool, ({ off }) => off));
  });
  const write = ({ text, need }) => (need > 1 ? `${text} ${need}` : text);

  // Now with the challenges in the game: a BOOM for each, and time to look for them.
  let best = null;
  for (let round = 0; round < 4; round++) {
    const asks = picked.map(write);
    const games = gamesOf(n, line({ ...recipe, asks }, pace, sun), 6, { from: 500 }).filter(({ won }) => won);
    const shares = picked.map((_, i) => games.filter(({ stars }) => stars[i + 1]).length / Math.max(1, games.length));
    const off = sum(shares.map((share, i) => Math.abs(share - doers[i])));
    if (!best || off < best.off) best = { asks, shares, off };
    let changed = false;
    picked.forEach((one, i) => {
      const { need, step = 1, most = 6, text } = one;
      if (kindOfAsk(text) === 'quick') return; // nobody here hurries on purpose
      const by = shares[i] > doers[i] + 0.15 ? 1 : shares[i] < doers[i] - 0.15 ? -1 : 0;
      const next = Math.max(step, Math.min(step > 1 ? Infinity : most, need + by * step * Math.max(1, Math.round(need / step / 8))));
      if (next !== need) { one.need = next; changed = true; }
    });
    if (!changed) break;
  }
  if (best.shares.length === 2 && best.shares[1] > best.shares[0] + 0.1 && !recipe.asks?.length) { best.asks.reverse(); best.shares.reverse(); }
  return best;
}

// ------------------------------------------------------------ one level

const STAND_INS = ['length 6 2', 'ends t 4']; // until the real challenges are known

function tune(n, choices, usual, avoid = []) {
  let best = null;
  for (const choice of choices) {
    const { toPace, easiest, hardest } = scaleFor(choice);
    const [type, ...more] = choice.goal.split(' ');
    let recipe = { ...choice, asks: STAND_INS, words: type === 'spell' ? more : undefined, pattern: type === 'wax' ? more[0] : undefined };
    let pace = isTurns(choice) ? toPace((easiest + hardest) / 2) : likely(n);
    recipe = { ...recipe, goal: setAmount(n, recipe, pace) };
    if (type === 'wax') [, recipe.pattern] = recipe.goal.split(' ');
    const first = setPace(n, recipe);
    const { tooHard } = first;
    const [least, most] = usual ? limits(recipe, usual) : [0, Infinity];
    pace = Math.min(most, Math.max(least, first.pace));
    recipe = { ...recipe, goal: setAmount(n, recipe, pace) };
    let sun = 0;
    if (recipe.perks.includes('sunset')) {
      const ends = gamesOf(n, line(recipe, pace, 999), 12, { from: 200 }).map(({ won, time }) => (won ? time : Infinity));
      sun = Math.min(Math.round(lengthOf(n) * 1.7 / 5) * 5, Math.ceil(median(ends, chanceOf(n) - 0.08) / 5) * 5);
    }
    const { asks, shares } = setAsks(n, { ...recipe, asks: choice.asks }, pace, sun, avoid);
    recipe = { ...recipe, asks };

    // With the real challenges it may have become quicker, or harder.
    let games;
    let time;
    for (let i = 0; i < 4; i++) {
      games = gamesOf(n, line(recipe, pace, sun), 8, { from: 300 + i * 20 });
      const won = games.filter((game) => game.won);
      time = won.length ? median(won.map((game) => game.time)) : 999;
      if (sun || i === 3) break;
      const off = shareOf(games) - chanceOf(n);
      const long = time / lengthOf(n);
      const goal = Math.abs(long - 1) > 0.1 && won.length > 5 ? scaled(recipe.goal, Math.min(1.4, Math.max(0.7, 1 / long))) : null;
      const next = isTurns(recipe) ? pace * (1 + off * 0.5) : pace * (1 - off * 0.5);
      const fair = isTurns(recipe) ? Math.min(8, Math.max(2, next)) : Math.min(3, Math.max(quickest(n), least, Math.min(most, next)));
      const moves = Math.abs(off) > 0.08 && Math.abs(fair - pace) > 0.01;
      if (!moves && (!goal || goal === recipe.goal)) break;
      if (moves) pace = fair;
      if (goal) recipe = { ...recipe, goal };
    }
    const text = line(recipe, pace, sun);
    const shuffles = sum(games.map((game) => game.shuffles)) / games.length;
    const alone = times(12, (i) => winsItself(parseLevel(text, n), i + 1)).filter(Boolean).length;
    const bad = (tooHard ? 2 : 0) + alone + Math.max(0, time / lengthOf(n) - 1.25) * 3 + Math.max(0, 0.75 - time / lengthOf(n)) * 3 + Math.max(0, shuffles - 1.2)
      + Math.max(0, Math.abs(chanceOf(n) - shareOf(games)) - 0.15) * 4 + (asks.length < 2 ? 3 : 0);
    if (!best || bad < best.bad) best = { n, text, bad, won: shareOf(games), time, shuffles, shares };
    if (choice.asks || bad < 0.3) break;
  }
  return best;
}

// ------------------------------------------------------------ all of it

const percent = (x) => `${Math.round(x * 100)}%`.padStart(4);

/** How simulated people of every sort get on with a level as it is. */
function report(n, games) {
  const row = {};
  for (const person of ['casual', 'average', 'good', 'expert']) {
    const all = times(games, (i) => play(levelAt(n), person, 1000 + i, { most: 900 }));
    const won = all.filter((game) => game.won);
    row[person] = {
      won: won.length / games,
      time: won.length ? median(won.map(({ time }) => time)) : NaN,
      stars: [1, 2].map((i) => won.filter(({ stars }) => stars[i]).length / (won.length || 1)),
    };
  }
  return { n, row };
}

/** What two levels should not have in common: [type of goal, ...ids of perks]. */
const looks = ({ goal, perks }) => ({ goal: goal.split(' ')[0], perks: perks.map(idOf) });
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
  const plain = made.filter((other) => other.n !== n && !parts(other.text).perks.some((perk) => PERKS[idOf(perk)].groups.some((group) => ['speed', 'rhythm'].includes(group))));
  const near = plain.sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n)).slice(0, 10);
  return median(near.map(({ text }) => Number(text.split('|')[2])));
}

/** The kinds of challenge on the levels just before and after. */
const asksAround = (n, made) => made.filter((other) => other.n !== n && Math.abs(other.n - n) <= 1)
  .flatMap(({ text }) => parts(text).asks.map((ask) => ask.split(' ')[0]));

/** Make levels again until none is too much like its neighbours, or breaks a promise. */
async function lookAgain(made, drafts) {
  for (let round = 1; round <= 5; round++) {
    const again = made.filter(({ n, text }) => {
      if (n <= FIRST.length) return false;
      const [least, most] = limits(parts(text), usualAt(n, made));
      const pace = Number(text.split('|')[2]);
      const before = made.filter((other) => other.n === n - 1);
      const repeats = asksAround(n, before).some((kind) => parts(text).asks.some((ask) => ask.startsWith(kind)));
      return repeats || isLikeOthers(n, parts(text), made, -3, -1) || pace < least * 0.95 || pace > most * 1.05;
    }).map(({ n }) => ({
      n, usual: usualAt(n, made), avoid: asksAround(n, made), choices: drafts[n - 1].filter((choice) => !isLikeOthers(n, choice, made, -3, 3)),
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
  await Promise.all(times(Math.max(1, availableParallelism() - 1), () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    const give = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate().then(resolve));
    worker.on('message', (result) => { results.push(result); give(); });
    worker.on('error', reject);
    give();
  })));
  return results.sort((a, b) => a.n - b.n);
}

if (!isMainThread) {
  parentPort.on('message', ({ n, choices, usual, avoid, games }) => parentPort.postMessage(choices ? tune(n, choices, usual, avoid) : report(n, games)));
} else if (process.argv[2] === 'check') {
  const games = Number(process.argv[3] ?? 20);
  for (const { n, row } of await share(times(LEVEL_COUNT, (i) => ({ n: i + 1, games })))) {
    const { goal, asks, perks, pace, perWord, hard } = levelAt(n);
    console.log(`${String(n).padStart(3)}${hard ? '!' : ' '} ${[goalText(goal), ...asks.map(challengeText)].join(', ').padEnd(96)} ${perks.join(' ').padEnd(34)} ${String(perWord ?? pace).padEnd(4)}`
      + Object.entries(row).map(([person, { won, time, stars }]) => ` ${person} ${percent(won)} ${String(Math.round(time)).padStart(3)}s ${stars.map(percent).join('')}`).join(' |'));
  }
} else if (process.argv[2] === 'draft') {
  draft().forEach(([{ goal, perks }], i) => console.log(`${String(i + 1).padStart(3)}${isHard(i + 1) ? '!' : ' '} ${goal.padEnd(16)} ${perks.join(' ')}`));
} else {
  const only = process.argv.slice(2).map(Number);
  const drafts = draft();
  const jobs = drafts.map((choices, i) => ({ n: i + 1, choices })).filter(({ n }) => !only.length || only.includes(n));
  let made = await share(jobs);
  if (!only.length) made = await lookAgain(made, drafts);
  for (const { n, text, bad, won, time, shuffles, shares } of made) {
    console.log(`${String(n).padStart(3)}${isHard(n) ? '!' : ' '} ${text.padEnd(90)} won ${percent(won)} of ${percent(chanceOf(n))}  ${Math.round(time)}s of ${Math.round(lengthOf(n))}s  stars ${shares.map(percent).join('')}  shuffles ${shuffles.toFixed(1)}${bad > 0.1 ? `  <- off by ${bad.toFixed(1)}` : ''}`);
  }
  if (!only.length) {
    const source = readFileSync(FILE, 'utf8');
    writeFileSync(FILE, source.replace(/(const LEVELS = `\n)[^`]*/, (_, start) => `${start}${made.map(({ text }) => text.trim()).join('\n')}\n`));
  }
}
