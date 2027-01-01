// The levels of the map, one a line:
//
//   goal, challenge, challenge | perks | pace | daylight
//
// The goal wins the level and gives a star. Each of the two challenges gives
// another. pace is the seconds between bees or, on levels with "turns", how many
// letters each word brings. daylight is the seconds there are on levels with
// "sunset".
//
// The first 15 introduce the game bit by bit and the rest are random mixtures
// of perks. `node tools/levels.mjs` makes them: it has simulated people play
// each one, and sets the amounts and the pace so that it takes as long and is as
// hard as it should be.

import { parseChallenge } from './challenges.js';
import { smaller } from './goals.js';
import { COLS, apart } from './hex.js';
import { rulesFor } from './perks.js';

const LEVELS = `
words 26, length 5 5, power bolt |  | 1.30
words 26, chunk th, length 6 2 | duos | 1.25
spell bee honey rose hive, topic animal 2, vowels 4 | vowels | 1.30
long 20 4+, power bolt 3, clear 25 | surge | 1.25
words 26, ends t 5, length 6 2 | ice slow | 1.00
wax block 2, starts s 6, points 600 2 | bigbombs | 1.20
babies 7, topic food 5, points 400 2 | leak | 1.05
words 24, length 6 4, topic animal 6 | four jokers | 1.25
words 29, has b 4, length 7 | turns | 5.80
score 9750, power bolt 4, clear 40 | fast delivery | 1.10
words 29, gold 6, points 400 3 | rows storm | 0.60
score 11000, twice e 4, chunk sh 2 | five leak | 0.60
words 24, ends d 6, same 6 | upside friendly | 1.25
spell honey sunny daisy nectar, chunk ing 6, without e 6 5 | dry ings | 1.00
long 15 5+, ends y 6, score 14750 | goo delivery | 0.60
babies 6, without s 6, points 700 | rocks | 1.10
spell song beetle leaf lemon candy, chunk ou 2, score 8500 | twins | 1.11
words 25, topic job 2, clear 18 | slow upside | 0.86
score 5000, starts b 5, mirror 3 | queen rows | 1.21
long 14 5+, power bolt 3, points 700 3 | jokers windy:r | 0.88
hold 170, score 8000, chunk ing 2 | duos dry | 1.00
babies 7, twice o 3, length 6 5 | freeze | 0.80
wax block 2, power queen, clear 30 | ings sunset | 1.00 | 250
long 19 5+, ends p 5, points 700 3 | plural | 0.77
score 13750, without a 6 4, topic animal 6 | surge four | 0.60
spell summer lemon fern berry plum turtle seed maple sugar branch, length 6 2, chunk er 5 | bigbombs mystery | 0.91
powers 15, starts f 5, power bolt 4 | tidy fast | 0.94
words 40, has w 6, points 1200 | queen rows ice | 0.99
hold 180, chunk ai 3, length 8 | delivery flood:t | 0.63
spell bees lily peach sunlight flower syrup, has f 6, twice l 4 | streak leak vowels | 0.54
score 12750, mirror 4, without s 6 6 | surge shuffle | 0.72
words 33, twice a 2, topic body 6 | duos upside | 0.99
spell clover robin sunny beetle, ends l 2, starts e 3 | doubleblast five | 0.73
words 39, topic family 2, points 1200 | patient ice | 0.82
powers 19, length 7 2, chunk ch 5 | jokers vowels | 0.74
babies 9, mirror 5, score 10250 | friendly fickle turns | 5.60
hold 190, ends m, clear 30 | bigbombs must:s | 0.85
score 11000, topic job 5, without a 7 2 | second tidy ice | 0.64
long 18 5+, score 16000, chunk ing 3 | delivery twins dry | 0.51
hold 190, twice n 3, has j 2 | leak crowded | 0.72
score 9250, power bolt 3, points 1000 | jokers waves | 1.09
words 40, starts c 5, twice a 5 | slow flood:r | 0.58
score 8500, topic clothes 6, without e 6 3 | queen tumbled | 0.93
hold 190, chunk ll 3, points 600 | hints nopower | 0.84
words 51, clear 20, score 11500 | leak noends vowels | 0.71
spell shower sunshine pancake carrot umbrella thunder, has j 5, length 9 | jokers fast delivery | 0.83
score 8250, mirror 4, topic family 6 | vowelblast turns | 6.20
words 42, points 700 2, without e 6 3 | slow missing:t | 0.59
spell finch clover cinnamon morning sunburn candy rainbow, starts g 6, twice n 4 | hints nopower | 0.84
long 21 5+, score 17000, chunk ck 3 | surge low | 0.50
babies 7, has w 5, power bolt 5 | patient messy four | 0.76
words 42, topic vehicle 3, vowels 4 2 | streak norepeat goo | 0.56
hold 220, power queen 2, score 15250 | friendly queen fickle crowded | 0.69
long 20 5+, without a 6 5, chunk ck 3 | second ticking | 0.53
babies 7, score 6500, points 600 2 | tidy odd missing:t | 0.92
spell honey stripe salad lemonade sunshine weather, starts b 6, topic number 5 | freeze waves goo | 0.79
score 9750, twice r 3, chunk th 5 | slow thief | 0.55
words 44, topic plant 5, power queen | duos moon noends | 0.87
hold 200, ends m 6, chunk ing 2 | surge flood:o snowball | 0.87
words 32, starts d 5, length 7 6 | tidy friendly tumbled five | 0.57
score 8500, ends h 4, has x 2 | freeze narrow | 0.74
spell tomato beetle turtle stinger butterfly raspberry branch, mirror 4, length 8 | streak carousel | 0.72
words 49, starts f 6, chunk tr 5 | ings windy:r | 0.70
babies 10, score 9000, twice r 5 | hints thief tricky | 0.74
score 7250, has y 3, vowels 3 5 | vowelblast even ice | 1.04
hold 210, ends y 6, power bolt 3 | streak different flood:d | 0.69
score 14000, has j 4, length 7 6 | jokers narrow | 0.74
words 53, topic job 5, vowels 4 2 | slow flicker fickle | 0.67
powers 19, twice o 4, clear 30 | duos carousel strict | 0.86
long 9 6+, ends m 5, has x 3 | queen fast rocks | 0.70
words 49, score 12000, points 900 2 | bigbombs moon short | 0.81
score 7250, topic vehicle 4, without e 7 | friendly messy rising | 0.98
hold 210, score 11250, power bolt 4 | doubleblast windy:l crowded | 0.83
words 39, points 800, ends k 5 | vowelblast odd | 0.91
babies 8, chunk ou 2, topic number 4 | freeze backwards shuffle short | 1.20
spell salad peach popcorn honeycomb raspberry pollen, power bolt 2, score 9500 | tidy waves low | 0.85
long 25 5+, topic family 3, without s 7 6 | ings noends | 0.52
words 43, ends p 6, points 800 4 | jokers must:e ticking | 0.76
wax block 3, power bomb 7, score 9500 | freeze upside | 0.72
spell marmalade buttercup turtle sunburn rainbow, topic color 3, chunk ou 5 | storm surge different short | 0.42
words 50, score 10250, has v 6 | plural windy:l | 0.75
babies 13, length 7 3, clear 40 | friendly thief | 0.70
words 64, without e 6 2, score 12000 | freeze mystery strict | 0.88
spell mushroom popcorn meadow blossom garden picnic, starts h 6, points 800 | tidy low | 0.70
words 27, ends e 6, power queen 2 | plural shuffle five | 0.71
long 11 6+, topic job 6, length 7 5 | friendly turns goo | 8.00
babies 7, starts o 5, vowels 4 3 | jokers even ticking | 0.94
score 10750, ends h 4, has x 3 | queen leak different | 0.72
words 52, without a 7 3, score 21250 | delivery norepeat | 0.51
hold 260, clear 30, has x 2 | streak shuffle four | 0.60
spell lavender pancake branch shower buttercup, power queen 3, score 15000 | surge messy strict rising | 0.83
words 47, starts m 6, points 450 4 | duos different thief rocks | 0.74
score 12750, twice t 5, length 9 | ings tumbled | 0.70
hold 220, vowels 4 2, score 11250 | friendly noends | 0.76
spell barbecue bumble raspberry sunset flower, length 7 2, twice a 5 | streak norepeat shuffle snowball | 0.97
words 33, starts w 2, topic plant 4 | plural even short | 1.13
wax arch 3, twice o 5, score 10750 | freeze flood:n nopower | 0.66
babies 10, topic job 3, length 9 | ings thief upside narrow | 0.77
powers 35, score 16250, vowels 4 | hints different fickle noends | 0.55
wax block 3, chunk ee 6, clear 30 | second dry | 0.73
long 26 5+, ends h 6, score 17000 | duos flicker | 0.64
words 43, twice o 6, length 8 2 | jokers must:t rising | 1.13
babies 12, has v 6, score 16750 | hints thief four | 0.58
powers 22, twice o 6, clear 35 | vowelblast waves fickle | 0.80
score 18750, chunk ck 2, topic number 5 | surge norepeat strict tricky | 0.65
words 47, length 6 6, twice r 6 | delivery messy noends | 0.49
babies 12, score 8250, points 700 2 | bigbombs mystery missing:e | 0.86
words 51, topic job 5, power queen | vowelblast thief snowball | 1.04
babies 10, without e 7 3, chunk th 4 | ings moon four | 0.68
score 11750, twice a 4, length 7 3 | delivery flood:n narrow | 0.63
long 26 5+, score 22500, without e 7 2 | surge doubleblast windy:r noends | 0.43
hold 230, twice r 5, power bolt 6 | friendly waves short | 0.98
spell stinger buttercup campfire biscuit honeydew spider, vowels 4, has x 3 | second shuffle crowded | 0.64
long 12 6+, power bomb 6, score 17000 | leak fickle carousel strict | 0.56
score 13500, topic family 5, chunk tr 5 | queen thief rocks | 0.57
hold 230, ends g 6, length 7 3 | vowelblast bigbombs waves short | 0.69
babies 11, twice t 6, score 12250 | hints slow windy:r | 0.50
score 7500, starts g 3, topic job 2 | patient must:i tumbled | 1.13
words 53, clear 25, chunk ck 3 | streak flicker | 0.60
powers 31, points 900 4, length 8 | bigbombs carousel missing:a strict | 0.53
long 11 6+, chunk ou 3, has x 2 | duos vowelblast backwards | 0.55
babies 12, length 7 3, score 15750 | second shuffle goo | 0.68
long 28 5+, ends k 6, vowels 4 3 | patient noends | 0.52
hold 230, chunk th 4, clear 30 | queen streak low missing:r | 0.56
long 26 5+, twice a 5, length 7 4 | leak flicker | 0.57
spell tomato blossom lemonade muffin raspberry butter, ends g 6, score 11750 | doubleblast tumbled vowels | 0.80
score 12000, points 800 4, chunk nd 4 | delivery odd snowball | 1.32
wax block 3, topic job 4, has x 2 | plural messy thief nopower | 0.72
long 24 5+, starts m 6, without a 7 3 | slow must:e strict | 0.58
spell mushroom marmalade picnic raspberry morning lemonade butterfly, clear 25, score 13500 | jokers different rising | 0.97
babies 6, double 6, ends y 6 | doubleblast odd ice | 1.05
wax block 3, chunk ed 5, clear 35 | freeze shuffle tricky | 0.69
powers 20, topic number 2, length 7 3 | leak backwards ticking | 0.58
hold 230, vowels 4, score 13500 | bigbombs hints narrow | 0.69
powers 27, chunk ed 6, clear 30 | slow flicker ice low | 0.53
words 53, score 19750, without e 6 5 | storm rocks short | 0.42
long 30 5+, points 400 4, length 7 4 | tidy nopower sunset | 0.71 | 285
words 60, chunk ing 2, ends h 6 | leak rows missing:a | 0.70
score 7250, power bolt 2, clear 25 | streak backwards messy vowels | 1.12
powers 56, topic animal 4, has j | plural duos mystery | 0.43
words 65, score 14000, power queen 2 | second ticking | 0.68
long 25 5+, chunk ou 2, without e 7 2 | vowelblast moon dry | 0.63
babies 13, vowels 4, length 9 | queen ings twins | 0.63
long 28 5+, clear 30, points 1000 3 | leak flood:o | 0.49
words 54, length 7 4, score 20000 | tidy storm strict narrow | 0.44
long 20 6+, points 1200 3, ends m | doubleblast messy low five | 0.57
words 47, topic number 2, twice t 2 | hints must:e odd | 1.00
score 10500, points 700, length 8 | freeze thief flood:l | 0.54
hold 240, topic vehicle 4, vowels 4 | ings twins waves nopower | 1.14
words 65, clear 18, score 12250 | plural different rows ticking | 0.73
`.trim().split('\n');

export const LEVEL_COUNT = LEVELS.length;

/** Where the honey is on levels that want it cleared. */
export const WAX = {
  flower: (col, row) => apart({ col, row }, { col: 3, row: 1 }) <= 1,
  stripes: (col, row) => col % 2 === 1 && row < 4,
  arch: (col, row) => Math.abs(apart({ col, row }, { col: 3, row: 0 }) - 2.3) < 0.8,
  floor: (_, row) => row < 2,
  checks: (col, row) => (col + row) % 2 === 0 && row < 4,
  hill: (col, row) => row <= 3 - Math.abs(col - 3),
  walls: (col, row) => (col < 2 || col > 4) && row < 4,
  bowl: (col, row) => row <= Math.abs(col - 3),
  slab: (_, row) => row < 3,
  block: (_, row) => row < 4,
};

function parseGoal(text, perks) {
  const [type, first, second] = text.split(' ');
  if (type === 'spell') return { type, words: text.split(' ').slice(1) };
  if (type === 'wax') { // a pattern, and how many layers
    const { closed, rows } = rulesFor(perks);
    const layer = [];
    for (let col = closed; col < COLS - closed; col++) {
      for (let row = 0; row < rows; row++) if (WAX[first](col, row)) layer.push(`${col}${row}`);
    }
    return { type, cells: Array(Number(second ?? 1)).fill(layer).flat() };
  }
  return { type, need: Number(first), ...(type === 'long' && { size: parseInt(second, 10) }) };
}

/** Turn a line like the ones above into what the engine plays. */
export function parseLevel(line, n) {
  const [stars, perks = '', pace = '2.4', sun = '0'] = line.split('|').map((part) => part.trim());
  const [goal, ...asks] = stars.split(', ');
  const stage = { n, goal: null, asks: asks.map(parseChallenge), perks: perks ? perks.split(' ') : [], pace: Number(pace), hard: isHard(n) };
  stage.goal = parseGoal(goal, stage.perks);
  if (stage.perks.includes('turns')) Object.assign(stage, { perWord: Number(pace), pace: 1.6 });
  if (stage.perks.includes('sunset')) stage.sun = Number(sun);
  return stage;
}

/** Level n of the map. After the last one the second half comes round again. */
export function levelAt(n) {
  const half = Math.floor(LEVEL_COUNT / 2);
  const line = n <= LEVEL_COUNT ? n - 1 : LEVEL_COUNT - half + ((n - LEVEL_COUNT - 1) % half);
  return parseLevel(LEVELS[line], n);
}

/**
 * The same level for someone who has lost it this many times running, so that
 * nobody is stuck for ever. After two a queen comes and the bees are calmer, and
 * they get calmer every time. After three there is also less to do, but not for
 * those who have won it before: they are after its stars, and need the time.
 *
 * More time does not make long words any likelier, so fewer of those will do, and
 * of the power letters that they make.
 * Nor would fewer letters after each word, so "turns" levels keep most of them.
 */
export function easier(stage, losses, won = false) {
  if (losses < 2) return stage;
  const calmer = Math.min(2, 1.25 ** (losses - 1));
  const share = ['long', 'powers'].includes(stage.goal.type) ? Math.max(0.5, 0.75 ** (losses - 2)) : Math.max(0.6, 0.85 ** (losses - 2));
  return {
    ...stage,
    goal: won || share === 1 ? stage.goal : smaller(stage.goal, share),
    help: ['queen'], // she comes when the hive fills up
    pace: stage.pace * calmer,
    ...(stage.perWord && { perWord: stage.perWord / 1.25 }),
    ...(stage.sun && { sun: Math.round(stage.sun * calmer) }),
  };
}

/** Every world ends in a hard level, and later ones have another half-way. */
export function isHard(n) {
  return n % 15 === 0 || (n > 30 && n % 15 === 8);
}
