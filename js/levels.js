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
words 26, length 5 5, power honey 6 |  | 1.30
words 26, chunk th, length 6 2 | duos | 1.25
spell bee honey rose hive, topic animal 2, vowels 4 | vowels | 1.30
long 20 4+, power bolt 3, clear 25 | surge | 1.00
words 26, ends t 5, length 6 2 | ice slow | 1.00
wax block 2, starts s 6, points 800 2 | bigbombs | 1.20
babies 7, topic food 4, double 6 | leak | 1.05
words 24, length 6 4, topic animal 6 | four jokers | 1.25
words 29, has b 4, length 7 | turns | 5.80
score 10000, power bolt 4, clear 35 | fast delivery | 1.10
words 31, ends d 6, same 6 | upside friendly | 1.00
spell honey sunny daisy nectar meadow, chunk ing 6, without e 5 6 | dry ings | 0.82
words 34, gold 6, clear 15 | rows storm | 0.78
score 16500, twice e 5, length 7 | five hints | 0.74
long 18 5+, topic food 6, score 20000 | goo delivery | 0.59
babies 4, without s 6 2, gold 6 | rocks | 0.78
spell song beetle leaf lemon candy wings, points 500 3, score 13500 | twins | 0.95
powers 27, vowels 3 5, length 8 | slow upside | 0.75
score 10250, ends g 4, clear 30 | queen rows | 1.01
long 19 5+, starts g 5, length 7 5 | jokers windy:r | 0.67
spell branch candy tree, has h 4, mirror | duos dry | 1.60
babies 5, twice o 5, topic color 6 | freeze | 0.66
wax walls 3, gold 6, starts w 5 | ings sunset | 0.70 | 185
long 22 5+, has y 6, ends l 5 | plural | 0.65
score 15000, without a 6 3, topic animal 6 | storm four | 0.57
spell summer lemon fern berry plum turtle seed maple, twice t, chunk er 6 | bigbombs mystery | 0.81
powers 35, starts f 3, clear 20 | tidy fast | 0.71
words 40, has w 6, points 1200 | queen rows ice | 0.99
hold 180, chunk ai 3, power queen 5 | delivery flood:t | 0.63
spell bees lily peach sunlight flower syrup, topic body 6, ends g 6 | streak leak vowels | 0.54
score 18500, mirror 3, without s 6 6 | surge shuffle | 0.58
words 37, twice a 4, quick 4 12 | duos upside | 1.06
spell clover robin sunny, without s 6 3, starts c 5 | doubleblast five | 0.71
words 48, topic family 5, points 1200 2 | patient ice | 0.75
powers 37, length 7 3, ends h 6 | jokers vowels | 0.72
babies 7, twice o 6, score 14750 | friendly fickle turns | 5.67
hold 190, ends m, clear 30 | bigbombs must:s | 0.85
score 13500, topic job 5, without a 7 2 | second tidy ice | 0.64
long 20 5+, chunk er 6, points 800 4 | delivery twins dry | 0.51
hold 190, twice n 4, has j 2 | leak crowded | 0.71
score 12000, power bolt 3, chunk ou 6 | jokers waves | 0.98
words 40, vowels 3 6, twice a 6 | slow flood:r | 0.62
score 11750, topic job 6, clear 35 | queen tumbled | 0.97
hold 190, chunk ll 5, points 600 3 | hints nopower | 0.88
words 62, starts h 6, power bolt 3 | leak noends vowels | 0.68
spell shower sunshine pancake carrot umbrella thunder robin cricket, without e 6 6, twice n 6 | jokers fast | 0.83
score 9750, clear 35, power bolt 5 | vowelblast turns | 6.27
words 42, points 800 2, without e 6 3 | slow missing:t | 0.59
spell finch clover cinnamon morning sunburn candy rainbow tomato, chunk ed 5, length 8 | hints nopower | 0.87
long 21 5+, starts m 5, points 1200 4 | surge low | 0.46
babies 5, gold 6, power bolt 3 | patient messy four | 0.74
words 42, topic vehicle 3, vowels 4 2 | streak norepeat goo | 0.56
powers 46, power queen 5, length 7 6 | friendly queen fickle crowded | 0.61
long 25 5+, topic plant 6, vowels 4 2 | second ticking | 0.56
babies 5, score 6500, chunk er 6 | tidy odd missing:t | 0.86
spell honey stripe salad lemonade sunshine weather, starts b 6, topic number 5 | freeze waves goo | 0.73
score 12000, twice r 3, mirror 4 | slow thief | 0.49
words 44, topic plant 5, power queen | duos moon noends | 0.87
hold 200, ends m 6, vowels 4 | surge flood:o snowball | 0.93
words 32, starts d 5, length 7 6 | tidy friendly tumbled five | 0.57
powers 37, ends g 6, twice a 6 | freeze narrow | 0.53
spell tomato beetle turtle stinger butterfly raspberry branch, topic plant 6, points 1000 4 | streak carousel | 0.54
words 54, has y 6, twice l 6 | ings windy:r | 0.72
babies 8, clear 20, length 8 | hints thief tricky | 0.81
score 12500, topic number, vowels 3 5 | vowelblast even ice | 1.17
hold 210, power bolt 2, ends k 6 | streak different flood:d | 0.61
score 16750, has j 4, length 7 6 | jokers narrow | 0.74
words 54, topic number 4, mirror 4 | slow flicker fickle | 0.67
powers 38, twice o 5, clear 30 | duos carousel strict | 1.02
long 10 6+, length 7 2, power bomb 6 | queen fast rocks | 0.70
words 49, score 14000, points 1200 2 | bigbombs moon short | 0.81
score 13500, topic vehicle 5, clear 35 | friendly messy rising | 0.79
hold 210, score 13000, power bolt 4 | doubleblast windy:l crowded | 0.83
words 39, points 800, ends k 4 | vowelblast odd | 0.91
babies 8, topic color, length 7 2 | freeze backwards shuffle short | 0.87
spell salad peach popcorn honeycomb raspberry, points 800 2, clear 20 | tidy waves low | 0.86
long 28 5+, topic plant 6, score 21250 | ings noends | 0.48
words 50, chunk ai 2, length 9 | jokers must:e ticking | 0.72
powers 38, power bolt 3, points 1000 2 | freeze upside | 0.69
spell marmalade buttercup turtle sunburn rainbow lantern carrot, topic color 5, quick 4 12 | storm surge different | 0.42
words 54, clear 20, starts b 6 | plural windy:l | 0.71
babies 9, mirror 4, topic family 6 | friendly thief | 0.70
words 64, length 7, clear 30 | freeze mystery strict | 0.83
spell mushroom popcorn meadow breeze, starts h 6, points 1200 | tidy low | 0.67
words 27, ends e 5, power queen 2 | plural shuffle five | 0.70
long 14 6+, length 7 5, topic job 6 | friendly turns goo | 8.00
babies 4, starts o 4, chunk ll 5 | jokers even ticking | 0.95
score 13500, ends h 6, has x 2 | queen leak different | 0.68
words 52, starts n 5, score 19750 | delivery norepeat | 0.49
hold 260, clear 30, has x 2 | streak shuffle four | 0.60
spell lavender pancake branch shower buttercup, power queen 5, twice a 6 | surge messy strict rising | 0.80
words 47, starts c 6, topic job 4 | duos different thief rocks | 0.73
score 18500, points 800 4, length 9 2 | ings tumbled | 0.61
hold 220, mirror 3, chunk tr 6 | friendly noends | 0.66
spell barbecue bumble raspberry sunset flower, length 7 2, twice a 5 | streak norepeat shuffle snowball | 0.97
words 37, power bolt 4, starts e 6 | plural even short | 1.06
wax arch 2, twice o 3, topic color 5 | freeze flood:n nopower | 0.59
babies 9, starts p 6, clear 35 | ings thief upside narrow | 0.76
powers 48, power bomb 6, points 1200 2 | hints different fickle noends | 0.68
wax block 3, chunk ee 6, clear 30 | second dry | 0.73
long 22 5+, starts m 6, topic vehicle 6 | duos flicker | 0.60
words 43, twice o 6, length 8 2 | jokers must:t rising | 1.13
babies 10, gold 5, chunk er 6 | hints thief four | 0.56
powers 42, twice o 6, clear 35 | vowelblast waves fickle | 0.80
score 22000, chunk ck 3, topic number 6 | surge norepeat strict tricky | 0.65
words 47, length 6 6, twice r 6 | delivery messy noends | 0.49
babies 9, score 5750, clear 18 | bigbombs mystery missing:e | 0.76
words 58, topic number 4, has z 3 | vowelblast thief snowball | 1.10
babies 7, ends m, chunk th 3 | ings moon four | 0.64
score 18000, has w 5, length 7 3 | delivery flood:n narrow | 0.58
wax bowl 3, ends d 6, topic plant 6 | surge doubleblast windy:r noends | 0.45
hold 230, power bolt 5, score 15500 | friendly waves short | 0.91
spell stinger buttercup campfire biscuit honeydew spider, vowels 4, has x 3 | second shuffle crowded | 0.64
long 13 6+, power bomb 4, score 16500 | leak fickle carousel strict | 0.45
score 16000, topic family 5, chunk tr 5 | queen thief rocks | 0.57
hold 230, topic family 5, twice n 6 | vowelblast bigbombs thief short | 0.53
babies 10, has v 5, vowels 4 2 | hints slow windy:r | 0.50
score 10000, starts g 2, power queen 2 | patient must:i tumbled | 1.10
words 53, clear 30, chunk ck 3 | streak flicker | 0.58
powers 53, topic family 6, twice t 6 | bigbombs carousel missing:a strict | 0.64
long 11 6+, score 15500, chunk ou 4 | duos vowelblast backwards | 0.54
babies 6, has g 5, points 800 3 | second shuffle goo | 0.66
wax block 3, gold 6, topic color 6 | patient noends | 0.52
powers 44, starts w 6, clear 35 | queen streak low missing:r | 0.50
long 10 6+, power queen 2, without a 7 3 | freeze flicker | 0.42
spell tomato blossom lemonade muffin raspberry, has k 3, topic vehicle 6 | doubleblast tumbled vowels | 0.83
score 16000, without s 7, ends y 6 | delivery odd snowball | 1.03
wax bowl 3, starts h 6, twice a 6 | plural messy thief nopower | 0.68
long 27 5+, topic job 4, without a 7 3 | slow must:e strict | 0.54
spell mushroom marmalade picnic raspberry morning lemonade, clear 25, quick 5 15 | jokers different rising | 0.98
babies 4, double 3, topic body 3 | doubleblast odd ice | 0.94
wax block 3, chunk st 3, clear 35 | freeze shuffle tricky | 0.57
powers 32, topic number 2, length 7 3 | leak backwards ticking | 0.80
hold 230, vowels 4 2, score 21500 | bigbombs hints narrow | 0.67
babies 8, without e 6, points 400 4 | slow flicker ice low | 0.70
words 60, score 22500, topic job 6 | storm rocks | 0.42
long 13 6+, ends y 6, twice r 6 | tidy nopower sunset | 0.69 | 255
words 70, topic number 6, power queen | leak rows missing:a | 0.68
score 10500, has p 6, clear 25 | streak backwards messy vowels | 0.98
powers 59, score 23250, without s 7 | plural duos mystery | 0.78
words 67, chunk th 5, length 7 5 | second ticking | 0.61
long 29 5+, vowels 3 6, without e 7 2 | vowelblast moon dry | 0.52
babies 11, chunk ea 6, power queen 4 | queen ings twins | 0.59
long 27 5+, starts w 6, clear 35 | leak flood:o | 0.48
words 54, mirror 4, without s 7 | tidy storm strict | 0.42
long 22 6+, points 600 4, ends m | doubleblast messy low five | 0.50
words 53, topic number, chunk ea 6 | hints must:e odd | 0.80
score 13250, vowels 4 2, length 8 2 | freeze thief flood:l | 0.50
hold 240, has h 6, starts f 6 | ings twins waves nopower | 0.88
words 78, clear 18, score 13250 | plural different rows ticking | 0.64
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
 * More time does not make long words any likelier, so fewer of those will do.
 * Nor would fewer letters after each word, so "turns" levels keep most of them.
 */
export function easier(stage, losses, won = false) {
  if (losses < 2) return stage;
  const calmer = Math.min(2, 1.25 ** (losses - 1));
  const share = stage.goal.type === 'long' ? Math.max(0.5, 0.75 ** (losses - 2)) : Math.max(0.6, 0.85 ** (losses - 2));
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
