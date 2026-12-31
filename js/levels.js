// The levels of the map, one a line:
//
//   goal | perks | pace | daylight
//
// pace is the seconds between bees or, on levels with "turns", how many letters
// each word brings. daylight is the seconds there are on levels with "sunset".
//
// The first 15 introduce the game bit by bit and the rest are random mixtures
// of perks. `node tools/levels.mjs` makes them: it has simulated people play
// each one, and sets the amounts and the pace so that enough of them win.

import { COLS, apart } from './hex.js';
import { rulesFor } from './perks.js';

const LEVELS = `
words 5 |  | 2.60
words 7 | duos | 2.48
spell bee | vowels | 2.35
long 4 4+ | surge | 2.23
words 9 | ice slow | 2.10
wax floor | storm | 2.02
babies 2 | leak | 1.94
words 7 | four jokers | 1.86
words 10 | turns | 8.00
score 2000 | fast delivery | 1.70
words 12 | upside friendly | 1.83
spell honey | dry ings | 1.62
wax bowl | rows bigbombs | 1.58
words 10 | five hints | 1.54
words 15 | goo storm | 1.50
babies 2 | rocks | 1.46
powers 10 | twins | 1.42
spell daisy | slow upside | 1.38
score 5250 | queen rows | 1.34
long 4 5+ | jokers windy:r | 1.30
powers 9 | duos dry | 1.28
babies 2 | freeze | 1.45
wax block | ings sunset | 1.41 | 150
long 5 5+ | plural | 1.22
words 9 | storm four | 1.20
hold 90 | bigbombs mystery | 1.18
powers 12 | tidy fast | 1.25
words 15 | queen rows ice | 1.22
hold 90 | delivery flood:t | 1.12
wax bowl | streak mystery turns vowels | 7.93
score 5000 | surge shuffle | 1.13
long 4 5+ | leak upside | 1.06
hold 100 | doubleblast five | 1.07
words 14 | patient ice | 1.02
powers 12 | plural rows sunset | 1.42 | 175
babies 2 | friendly fickle turns | 7.04
hold 100 | bigbombs must:s | 1.06
score 4500 | second shuffle fast | 0.96
long 4 5+ | delivery twins dry | 0.92
powers 11 | duos crowded rocks | 1.04
wax walls | streak waves | 1.13
babies 3 | jokers turns flood:l | 6.47
score 5000 | queen tumbled | 1.41
hold 100 | hints nopower | 0.89
words 16 | leak noends vowels | 0.86
powers 11 | storm twins | 0.85
score 3750 | vowelblast turns | 6.98
words 17 | slow missing:t | 0.83
spell nectar | leak sunset | 0.82 | 55
long 4 5+ | surge low | 0.91
babies 2 | patient messy four | 1.61
words 15 | streak norepeat goo | 1.08
powers 13 | friendly queen fickle crowded | 0.97
long 6 5+ | second ticking | 0.82
babies 2 | tidy odd missing:t | 1.15
spell butter | freeze waves goo | 0.76
words 17 | ings thief | 0.84
wax bowl | vowelblast moon sunset | 1.00 | 95
hold 110 | surge flood:o snowball | 1.23
words 8 | tidy friendly tumbled five | 0.73
powers 11 | freeze narrow | 1.21
wax bowl | patient carousel nopower | 0.71
words 17 | ings windy:r | 1.04
babies 3 | hints thief tricky | 1.24
long 3 6+ | duos even rocks | 0.68
wax floor | delivery different dry | 0.86
score 6250 | storm five | 0.66
babies 2 | doubleblast ings flicker narrow | 1.28
powers 10 | duos carousel strict | 1.42
long 2 6+ | queen fast rocks | 0.66
words 18 | bigbombs moon short | 1.09
score 4500 | friendly messy rising | 1.50
hold 110 | doubleblast windy:l single | 1.06
words 15 | vowelblast odd | 1.13
babies 2 | freeze backwards shuffle short | 1.13
spell pollen | tidy waves low | 0.73
wax block | second norepeat | 0.69
words 17 | jokers must:e ticking | 0.94
powers 11 | freeze upside | 1.11
spell sunshine | storm surge different | 0.55
words 19 | plural windy:l | 1.06
score 5500 | second sunset | 0.96 | 130
words 13 | freeze backwards fickle snowball | 1.64
wax bowl | hints ings tricky | 0.86
words 9 | plural shuffle five | 0.92
long 2 6+ | friendly turns goo | 8.00
babies 2 | jokers even ticking | 1.49
score 5250 | queen leak different | 0.81
words 18 | delivery norepeat | 0.89
wax arch | patient moon must:e | 0.66
spell raspberry | surge messy strict rising | 0.88
babies 2 | jokers tricky goo | 0.69
score 4750 | ings tumbled | 0.85
hold 120 | friendly noends | 1.10
spell mushroom | streak norepeat shuffle snowball | 0.84
words 21 | bigbombs mystery flood:n rising | 1.56
score 4750 | vowelblast sunset ice | 1.16 | 150
babies 2 | ings thief upside narrow | 1.03
powers 23 | hints different fickle noends | 1.06
words 20 | second single | 0.92
wax walls | surge twins fast | 1.06
words 19 | jokers must:t rising | 1.46
babies 4 | hints thief four | 1.05
powers 14 | vowelblast waves fickle | 1.12
score 6750 | surge norepeat strict tricky | 1.24
words 17 | delivery messy noends | 0.80
spell ladybug | tidy vowels | 0.55
powers 15 | vowelblast flicker | 1.04
babies 3 | surge waves missing:t | 1.17
score 5250 | delivery flood:n narrow | 0.98
hold 130 | leak snowball | 1.03
words 14 | streak flicker four | 1.36
spell honeycomb | second shuffle crowded | 0.55
words 19 | bigbombs ings different | 1.01
wax block | tidy moon upside | 0.88
hold 130 | duos thief tricky | 0.98
babies 5 | hints slow windy:r | 0.79
spell lavender | storm nopower five | 0.55
words 20 | streak flicker | 1.05
powers 16 | bigbombs carousel missing:a strict | 1.13
words 19 | leak ings narrow | 0.86
wax block | friendly rows fast | 1.01
words 11 | tidy even must:i snowball | 1.56
powers 13 | queen streak low missing:r | 1.02
long 2 6+ | freeze flicker | 0.55
spell sunflower | doubleblast tumbled vowels | 0.66
score 4750 | delivery odd snowball | 1.01
wax block | surge friendly thief moon | 0.60
long 6 5+ | slow must:e strict | 0.74
spell orchard | jokers windy:r dry | 0.55
babies 2 | doubleblast odd ice | 1.38
wax stripes | freeze shuffle tricky | 0.88
powers 12 | leak backwards ticking | 1.04
hold 130 | bigbombs hints narrow | 0.96
babies 2 | patient even waves single | 1.78
words 19 | storm rocks | 0.55
spell buttercup | surge norepeat shuffle fast | 0.73
words 21 | leak rows missing:a | 0.94
babies 2 | slow tumbled even nopower | 1.15
powers 18 | plural duos mystery | 1.22
long 5 5+ | storm must:t crowded | 0.55
wax block | second norepeat snowball | 0.68
babies 4 | queen ings twins | 0.90
score 5750 | vowelblast tumbled four | 1.05
words 17 | streak windy:r dry ice | 1.02
wax bowl | friendly different crowded | 1.04
words 25 | hints must:e odd | 1.10
wax block | leak carousel goo | 0.71
hold 130 | ings twins waves nopower | 1.22
score 8250 | doubleblast mystery tricky snowball | 2.23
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
  if (type === 'spell') return { type, word: first };
  if (type === 'wax') {
    const { closed, rows } = rulesFor(perks);
    const cells = [];
    for (let col = closed; col < COLS - closed; col++) {
      for (let row = 0; row < rows; row++) if (WAX[first](col, row)) cells.push(`${col}${row}`);
    }
    return { type, cells };
  }
  return { type, need: Number(first), ...(type === 'long' && { size: parseInt(second, 10) }) };
}

/** Turn a line like the ones above into what the engine plays. */
export function parseLevel(line, n) {
  const [goal, perks = '', pace = '2.4', sun = '0'] = line.split('|').map((part) => part.trim());
  const stage = { n, goal: null, perks: perks ? perks.split(' ') : [], pace: Number(pace), hard: isHard(n) };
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
 * The same level for someone who has lost it this many times running. It gets a
 * little calmer each time, so that nobody is stuck for ever.
 */
export function easier(stage, losses) {
  if (losses < 2) return stage;
  const calmer = Math.min(2, 1.12 ** (losses - 2));
  return {
    ...stage,
    help: ['queen'], // she comes when the hive fills up
    pace: stage.pace * calmer,
    ...(stage.perWord && { perWord: stage.perWord / calmer }),
    ...(stage.sun && { sun: Math.round(stage.sun * calmer) }),
  };
}

/** Every world ends in a hard level, and later ones have another half-way. */
export function isHard(n) {
  return n % 15 === 0 || (n > 30 && n % 15 === 8);
}
