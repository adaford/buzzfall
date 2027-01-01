// Levels: what every perk, goal and challenge does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { challengeText, doesFor, kinds, parseChallenge, pickChallenge } from '../js/challenges.js';
import { Game, TUNING, fewestFor, lettersFor, powerFor, powersWith } from '../js/engine.js';
import { VALUES } from '../js/letters.js';
import { GOALS, clock, goalText } from '../js/goals.js';
import { COLS, ROWS } from '../js/hex.js';
import { LEVEL_COUNT, easier, isHard, levelAt, parseLevel } from '../js/levels.js';
import { Lexicon } from '../js/lexicon.js';
import { PERKS, RULES, describe, goTogether, rulesFor } from '../js/perks.js';
import { TOPICS } from '../js/topics.js';

const ALL = new Lexicon(readFileSync(new URL('../data/words.txt', import.meta.url), 'utf8'));
const QUIET = { ...TUNING, lowTiles: 0, bareTiles: 0, hurry: 1e9, swarm: 1e9, askFirst: 1e9, stuck: 1e9 };
const LIVELY = { ...TUNING, askFirst: 1e9 };

/**
 * A level with these perks. Columns are written bottom letter first, and an
 * entry may be a letter or [letter, what else the tile has]. Challenges are
 * written as on a level: "ends n 3".
 */
function level(perks, { columns, goal = { type: 'words', need: 1e6 }, asks = [], pace = 1e9, tuning = QUIET, seed = 7, ...stage } = {}) {
  const game = Game.create(ALL, { seed, tuning, stage: { n: 30, goal, asks: asks.map(parseChallenge), perks, pace, perWord: 4, sun: 100, ...stage } });
  if (columns) {
    game.s.columns = Array.from({ length: COLS }, (_, col) => (columns[col] ?? []).map((entry, row) => {
      const [ch, more = {}] = Array.isArray(entry) ? entry : [entry];
      return { id: game.s.nextId++, ch, power: null, y: row, vy: 0, hold: 0, ...more };
    }));
    game.s.bees = [];
    game.s.gifts = [];
    game.s.spawnIn = 1e9;
  } else run(game, 4); // let the first letters land
  return game;
}

/** Let time pass and return everything that happened. */
function run(game, seconds, input) {
  const events = [];
  for (let t = 0; t < seconds && !game.s.over; t += 1 / 60) {
    game.update(1 / 60, input);
    events.push(...game.events);
    game.events = [];
  }
  return events;
}

const ids = (game, cells) => cells.map(([col, row]) => game.tileAt(col, row).id);
const row = (word) => [...word].map((ch) => [ch]);
const flat = (n) => Array.from({ length: n }, (_, col) => [col, 0]);
/** Spell a word laid out along the floor. */
const spell = (perks, word, options = {}) => {
  const game = level(perks, { columns: row(word), ...options });
  return { game, result: game.submit(ids(game, flat(word.length))) };
};
const letters = (game) => game.s.columns.map((column) => column.map(({ ch, what }) => ch || `<${what}>`).join('')).join(' ');

/** What the bees bring, one tile after another. */
function dealt(perks, n = 500) {
  const game = level(perks, { pace: 0.25, tuning: { ...LIVELY, stuck: 1e9 } });
  const tiles = [];
  while (tiles.length < n) {
    game.update(1 / 30);
    for (const { type, id } of game.events) if (type === 'drop') tiles.push({ ...game.find(id).tile });
    game.events = [];
    if (game.count > 34) game.s.columns = game.s.columns.map((column) => column.slice(0, 2));
  }
  return tiles;
}
const share = (tiles, test) => tiles.filter(test).length / tiles.length;
const vowelsIn = (tiles) => share(tiles.filter(({ ch }) => ch.length === 1), ({ ch }) => 'aeiou'.includes(ch));

// -------------------------------------------------------------------- perks

test('every perk can be read and says what it changes', () => {
  for (const [id, { name, kind, text, groups, letters: choices = '-', rules }] of Object.entries(PERKS)) {
    assert.ok(name && groups.length, id);
    assert.ok(['good', 'bad', 'odd'].includes(kind), id);
    assert.ok(text.length <= 48 && /[.!]$/.test(text), `${id}: ${text}`);
    for (const letter of choices) {
      const perk = letter === '-' ? id : `${id}:${letter}`;
      const shown = describe(perk);
      assert.ok(!`${shown.name}${shown.text}`.includes('{'), perk);
      assert.notDeepEqual(rulesFor([perk]), RULES, `${perk} changes nothing`);
      for (const key of Object.keys(typeof rules === 'function' ? rules(letter) : rules)) assert.ok(key in RULES, `${perk}: ${key}`);
    }
  }
  assert.equal(describe('must:e').text, 'Every word needs an E.');
  assert.equal(describe('must:t').name, 'T or Nothing');
});

test('perks of one group never meet, whichever comes first', () => {
  assert.equal(goTogether('fast', 'slow'), false);
  assert.equal(goTogether('missing:e', 'flood:t'), false);
  assert.equal(goTogether('ice', 'ice'), false);
  assert.equal(goTogether('ice', 'storm'), true);
  for (const a of Object.keys(PERKS)) for (const b of Object.keys(PERKS)) assert.equal(goTogether(a, b), goTogether(b, a));
});

test('perks for letters: which ones the bees bring', () => {
  const plain = dealt([]);
  const ordinary = vowelsIn(plain);
  assert.ok(ordinary > 0.33 && ordinary < 0.5, `${ordinary}`);
  assert.ok(vowelsIn(dealt(['vowels'])) > 0.55);
  assert.ok(vowelsIn(dealt(['dry'])) < 0.33);
  const of = (tiles, list) => share(tiles, ({ ch }) => [...ch].some((c) => list.includes(c)));
  assert.ok(of(dealt(['tricky']), 'jkvwxz') > 2.5 * of(plain, 'jkvwxz'));
  assert.ok(of(dealt(['plural']), 's') > 2 * of(plain, 's'));
  for (const letter of PERKS.missing.letters) assert.equal(of(dealt([`missing:${letter}`], 200), letter), 0, letter);
  assert.equal(of(dealt(['missing:t', 'duos'], 300), 't'), 0, 'nor on a tile with two letters');
  for (const letter of PERKS.flood.letters) assert.ok(of(dealt([`flood:${letter}`], 300), letter) > 0.14, letter);
  for (const letter of PERKS.must.letters) assert.ok(of(dealt([`must:${letter}`], 300), letter) > 0.08, letter);
  assert.ok(dealt(['friendly', 'duos']).every(({ ch }) => [...ch].every((c) => 'aeiorstnldcmp'.includes(c))));
});

test('perks for letters: tiles with two letters, with ING, and with any', () => {
  const chance = (perk, isOne) => share(dealt([perk], 700), isOne);
  const near = (value, wanted) => assert.ok(value > wanted * 0.6 && value < wanted * 1.5, `${value} for ${wanted}`);
  near(chance('duos', ({ ch }) => ch.length === 2 && ch !== 'qu'), RULES.duos + 0.17);
  near(chance('ings', ({ ch }) => ch === 'ing'), 0.09);
  near(chance('jokers', ({ ch }) => ch === '*'), 0.07);
  const twins = dealt(['twins'], 200).map(({ ch }) => ch);
  const pairs = twins.filter((ch, i) => ch === twins[i + 1]).length;
  assert.ok(pairs >= 85, `${pairs} pairs`);

  assert.equal(spell([], ['s', 't', 'ing']).result.text, 'sting');
  assert.equal(spell([], ['th', 'e']).result.length, 3);
  const wild = spell([], ['h', 'o', 'n', '*', 'y']);
  assert.equal(wild.result.text, 'honey');
  assert.equal(wild.result.points, 10 * 3 * (VALUES.h + VALUES.o + VALUES.n + 1 + VALUES.y), 'a wild card is worth one');
  assert.equal(wild.game.count, 0, 'and goes with the rest of its word');
});

test('wild tiles do not pile up, as each one makes the search for words slower', () => {
  const game = level(['jokers'], { pace: 0.3, tuning: { ...LIVELY, stuck: 1e9 } });
  let most = 0;
  for (let i = 0; i < 6000; i++) {
    game.update(1 / 30);
    game.events = [];
    most = Math.max(most, game.tiles().filter(({ tile }) => tile.ch === '*').length);
    // Somebody who never uses them: only the other letters go.
    if (game.count > 48) game.s.columns = game.s.columns.map((column) => column.filter(({ ch }, r) => ch === '*' || r > 3));
  }
  assert.ok(most >= 3 && most <= 5, `${most} wild tiles`);
});

test('perks for words: which ones count, and what the player is told', () => {
  const cases = [
    [['four'], 'cat', false, '4 letters or more'], [['four'], 'cats', true],
    [['five'], 'cats', false, '5 letters or more'], [['five'], 'honey', true],
    [['odd'], 'cats', false, '3, 5, 7 or 9 letters'], [['odd'], 'cat', true], [['odd'], 'honey', true],
    [['even'], 'honey', false, '4, 6, 8 or 10 letters'], [['even'], 'cats', true],
    [['must:e'], 'cat', false, 'No E in it'], [['must:e'], 'tea', true],
    [['noends'], 'cats', false, 'Can’t end in S'], [['noends'], 'sat', true],
    [['different'], 'noon', false, 'A letter comes twice'], [['different'], 'cats', true],
    [[], 'xqz', false, 'Not in our list'], [[], 'ca', false, '3 letters or more'],
  ];
  for (const [perks, word, ok, why = undefined] of cases) {
    const { game, result } = spell(perks, word);
    assert.deepEqual([result.ok, result.why], [ok, why], `${perks} ${word}`);
    if (!ok) assert.ok(game.words().every((found) => found.word !== word), `${word} is still suggested`);
  }
  const mixed = level(['norepeat'], { columns: [['c', 'c', 'c'], ['a', 'a', 'a'], ['t', 't', 't'], ['s']] });
  const why = (n) => { run(mixed, 1); return mixed.submit(ids(mixed, flat(n))).why; };
  assert.deepEqual([why(3), why(3), why(4), why(3)], [undefined, 'Not 3 letters again', undefined, undefined]);
});

test('a wild tile makes the word that the goal or the challenge needs', () => {
  /** What these letters spell when the goal still needs those in capitals. */
  const spelled = (goal, letters, end) => {
    const game = level([], { goal: { type: 'spell', words: [goal.toLowerCase()] }, asks: end ? [`ends ${end}`] : [], columns: row(letters) });
    game.s.goal.got = [...goal].map((ch) => ch === ch.toLowerCase());
    return game.preview(ids(game, flat(letters.length))).text;
  };
  assert.deepEqual([spelled('bee', '*ar'), spelled('Bee', '*ar')], ['ear', 'bar']);
  assert.deepEqual([spelled('sugar', 's*n'), spelled('sUgar', 's*n')], ['sin', 'sun']);
  assert.equal(spelled('Zebra', '*ee'), 'see', 'no odd word just for that');
  assert.deepEqual([spelled('suGar', '*et', 't'), spelled('suGar', 'ca*', 't')], ['get', 'cat'], 'both if it can, or the challenge');
  const done = level([], { asks: ['ends t'], goal: { type: 'spell', words: ['bun'] }, columns: row('ca*') });
  done.s.asks[0].done = true;
  assert.notEqual(done.preview(ids(done, flat(3))).text, 'cat', 'a challenge that is done has no say');
});

test('Backwards: the last letter first', () => {
  const { result } = spell(['backwards'], 'tac');
  assert.equal(result.text, 'cat');
  assert.deepEqual(result.letters, ['t', 'a', 'c'], 'what each tile stood for, in the order touched');
  const wrong = (word) => { const { text, why } = spell(['backwards'], word).result; return `${text}: ${why}`; };
  assert.deepEqual([wrong('xqz'), wrong('cat')], ['zqx: Not in our list', 'tac: Spell it backwards']);
  assert.ok(Game.restore(ALL, spell(['backwards'], 'neeu*').game.s), 'a Queen that ends as the Q of QUEEN');
  const game = level(['backwards'], { columns: row('yenoh') });
  const found = game.words().find(({ word }) => word === 'honey');
  assert.ok(game.preview(found.path).ok);
  assert.deepEqual(found.path, ids(game, flat(5)));
  assert.ok(game.submit(found.path).ok);
});

test('perks for speed', () => {
  const brought = (perks, seconds = 60) => {
    const game = level(perks, { columns: Array.from({ length: COLS }, () => ['x']), pace: 2, tuning: { ...QUIET, swarm: 0.1 } });
    game.s.spawnIn = 2;
    return run(game, seconds).filter(({ type }) => type === 'bee').length;
  };
  const plain = brought([]);
  assert.ok(Math.abs(plain - 30) <= 1, `${plain}`);
  assert.ok(Math.abs(brought(['slow']) - 30 * 0.72) <= 1.5);
  assert.ok(Math.abs(brought(['fast'], 40) - 20 * 1.35) <= 1.5);
  const early = level(['snowball'], { pace: 2 }).pace;
  const later = level(['snowball'], { pace: 2 });
  later.s.time = 120;
  assert.ok(early > 2 && later.pace < early * 0.6);

  // Rush Hour: hardly any bees, then many at once.
  const gaps = (game) => {
    const at = [];
    for (let t = 0; t < 70; t += 1 / 60) for (const { type } of run(game, 1 / 60)) if (type === 'bee') at.push(t);
    return at.slice(1).map((t, i) => t - at[i]);
  };
  const waves = level(['waves'], { columns: Array.from({ length: COLS }, () => ['x']), pace: 2 });
  waves.tuning = { ...QUIET, swarm: 0.1 };
  waves.s.spawnIn = 1;
  const all = gaps(waves);
  assert.ok(all.some((gap) => gap > 2) && all.filter((gap) => gap < 0.4).length >= 6, all.map((gap) => gap.toFixed(1)).join(' '));
});

test('Your Move: nothing falls until a word is made', () => {
  // There is another word to find, or the bees would come to help.
  const columns = [['c', 'x', 'x', 'x', 'x'], ['a', 'x', 'x', 'x', 'x'], ['t', 'x', 'x', 'x'], ['x', 'x', 'x'], ['e', 'x', 'x'], ['a', 'x', 'x'], ['t', 'x', 'x']];
  const game = level(['turns'], { columns, tuning: { ...QUIET, swarm: 0.1 } });
  game.s.spawnIn = 0;
  assert.equal(run(game, 30).filter(({ type }) => type === 'bee').length, 0);
  assert.ok(game.submit(ids(game, flat(3))).ok);
  assert.equal(run(game, 10).filter(({ type }) => type === 'drop').length, 4, 'four letters for a word');
  assert.equal(run(game, 20).filter(({ type }) => type === 'bee').length, 0);
});

test('Row by Row: one letter for every column at a time', () => {
  const game = level(['rows'], { columns: Array.from({ length: COLS }, () => ['x', 'x']), pace: 1.5 });
  game.s.spawnIn = 0.1;
  run(game, 4);
  assert.deepEqual(game.s.columns.map((column) => column.length), Array(COLS).fill(3));
});

test('Row by Row: a row that comes in a hurry does not bring a second one along', () => {
  const columns = Array.from({ length: COLS }, (_, col) => ['cat'[col] ?? 'x', 'x', ...(col < 4 ? ['x'] : [])]);
  const game = level(['rows'], { columns, pace: 0.8, tuning: LIVELY });
  const rows = [];
  for (let t = 0; t < 10; t += 1 / 60) if (run(game, 1 / 60).some(({ type }) => type === 'bee')) rows.push(t);
  assert.ok(rows[0] < 3, `the first one after ${rows[0]} s`);
  assert.ok(Math.abs(rows[1] - rows[0] - COLS * 0.8) < 0.1, `the next one ${rows[1] - rows[0]} s later`);
});

test('Windy and Butterfingers: where letters land', () => {
  const heights = (perks) => {
    const game = level(perks, { columns: [], pace: 0.4 });
    game.s.spawnIn = 0;
    run(game, 15);
    return game.s.columns.map((column) => column.length);
  };
  const [left, right, messy, even] = [['windy:l'], ['windy:r'], ['messy'], []].map(heights);
  assert.ok(left[0] - left[6] >= 3 && right[6] - right[0] >= 3, `${left} | ${right}`);
  const spread = (list) => Math.max(...list) - Math.min(...list);
  assert.ok(spread(even) <= 1 && spread(messy) >= 3, `${even} | ${messy}`);
});

test('perks for the hive: its size, how full it starts, and how long you have', () => {
  const sizes = (perks) => { const game = level(perks); return [game.open.length, game.rules.rows, game.cells]; };
  assert.deepEqual(sizes([]), [7, 8, 56]);
  assert.deepEqual(sizes(['low']), [7, 6, 42]);
  assert.deepEqual(sizes(['narrow']), [5, 8, 40]);
  assert.equal(Game.create(ALL, { stage: levelLike(['crowded']) }).count, 42);
  for (const [perks, seconds] of [[[], 10], [['patient'], 20], [['short'], 5]]) {
    for (const extra of [[], ['low'], ['narrow']]) {
      const game = level([...perks, ...extra], { pace: 0.2, tuning: { ...LIVELY, stuck: 1e9 } });
      const events = [];
      let [full, over] = [0, 0];
      for (let t = 0; t < 200 && !over; t += 1 / 60) {
        const now = run(game, 1 / 60);
        events.push(...now);
        if (now.some(({ type }) => type === 'full')) full = t;
        if (now.some(({ type }) => type === 'over')) over = t;
      }
      assert.equal(game.count, game.cells, `${perks} ${extra}`);
      assert.ok(Math.abs(over - full - seconds) < 0.1, `${perks} ${extra}: ${over - full}`);
    }
  }
});

test('Second Chance: the first full hive bursts, the next one does not', () => {
  const game = level(['second'], { pace: 0.2, tuning: { ...LIVELY, stuck: 1e9 } });
  const first = [];
  while (!first.some(({ type }) => type === 'blast')) first.push(...run(game, 1 / 60));
  assert.ok(!first.some(({ type }) => type === 'full'));
  assert.ok(game.count < 25, `${game.count} left`);
  const rest = run(game, 100);
  assert.ok(rest.some(({ type }) => type === 'full') && game.s.over);
});

test('Second Chance waits for the word under the finger', () => {
  const game = level(['second'], { pace: 0.2, tuning: { ...LIVELY, stuck: 1e9 } });
  while (game.count < 40) run(game, 0.1);
  const { path } = game.words({ min: 3, max: 3 })[0];
  const held = [];
  while (!game.s.full) held.push(...run(game, 0.1, { path }));
  held.push(...run(game, RULES.grace - 1, { path }));
  assert.ok(game.s.full && !held.some(({ type }) => type === 'blast'));
  assert.ok(path.every((id) => game.find(id)));
  const after = run(game, 0.1);
  assert.deepEqual(after.map(({ type }) => type).filter((type) => ['blast', 'over'].includes(type)), ['blast']);
  assert.ok(game.s.grace > 9.5, 'and leaves all the time for the next one');
});

test('any word made in time saves a full hive, also with two letters on a tile', () => {
  for (const [perk, tiles] of [['ings', ['k', 'ing']], ['duos', ['th', 'en']]]) {
    const full = Array.from({ length: COLS }, () => Array(ROWS).fill('x'));
    tiles.forEach((ch, col) => { full[col][0] = ch; });
    const game = level([perk], { columns: full, pace: 0.4, tuning: { ...LIVELY, stuck: 1e9 } });
    game.s.spawnIn = 0;
    run(game, 5);
    assert.ok(game.s.full);
    assert.ok(game.submit(ids(game, flat(2))).ok, `${tiles}`);
    assert.ok(run(game, 1).some(({ type }) => type === 'freed'), `${tiles} is not enough`);
  }
});

test('stones, ice and goo: useless until a word is spelled beside them', () => {
  for (const [tile, isGone] of [
    [['', { what: 'rock' }], true], [['', { what: 'goo' }], true], [['e', { ice: true }], false],
  ]) {
    const game = level([], { columns: [['c', tile], ['a'], ['t']] });
    const { id } = game.tileAt(0, 1);
    assert.equal(game.canPick(id), false);
    assert.equal(game.preview([id, ...ids(game, [[1, 0], [2, 0]])]).ok, false);
    assert.ok(game.words().every(({ path }) => !path.includes(id)));
    const result = game.submit(ids(game, flat(3)));
    assert.equal(Boolean(game.find(id)), !isGone);
    if (!isGone) {
      assert.deepEqual(result.thawed.map((spot) => spot.tile.id), [id]);
      assert.ok(game.canPick(id));
    }
  }
  const far = level([], { columns: [['c'], ['a'], ['t'], [], ['', { what: 'rock' }].length ? [['', { what: 'rock' }]] : []] });
  far.submit(ids(far, flat(3)));
  assert.equal(far.count, 1, 'one further off stays');
  const kinds = (perk) => dealt([perk], 700);
  assert.ok(share(kinds('ice'), ({ ice }) => ice) > 0.12);
  assert.ok(share(kinds('rocks'), ({ what }) => what === 'rock') > 0.05);
});

test('Sticky Goo spreads to the letters beside it, but never takes the whole hive', () => {
  const columns = Array.from({ length: COLS }, (_, col) => (col === 3 ? ['x', ['', { what: 'goo' }], 'x'] : ['x', 'x', 'x']));
  const game = level(['goo'], { columns });
  const goos = () => game.tiles().filter(({ tile }) => tile.what === 'goo').length;
  const events = run(game, 16);
  assert.ok(goos() >= 3 && events.filter(({ type }) => type === 'spread').length === goos() - 1);
  run(game, 300);
  assert.ok(goos() < 21, `${goos()}`);
});

test('Ticking Letters turn to stone, but not in your hand', () => {
  const game = level(['ticking'], { columns: [[['c', { tick: 3 }]], [['a', { tick: 3 }]], ['t']] });
  const held = ids(game, [[0, 0]]);
  const events = run(game, 4, { path: held });
  assert.deepEqual(events.filter(({ type }) => type === 'stone').map(({ col }) => col), [1]);
  assert.equal(letters(game).trim(), 'c <rock> t');
  assert.ok(share(dealt(['ticking']), ({ tick }) => tick > 0) > 0.07);
});

test('Fickle Letters keep changing, but not in your hand', () => {
  const game = level(['fickle'], { columns: [[['q', { fickle: 1 }]], [['q', { fickle: 1 }]]] });
  const held = ids(game, [[0, 0]]);
  const events = run(game, 20, { path: held });
  assert.ok(events.filter(({ type }) => type === 'change').length >= 3);
  assert.ok(events.every(({ type, id }) => type !== 'change' || id !== held[0]));
  assert.equal(game.tileAt(0, 0).ch, 'q');
});

test('Mystery Letters show themselves once touched', () => {
  const game = level(['mystery'], { columns: [[['c', { hidden: true }]]] });
  const [id] = ids(game, [[0, 0]]);
  game.reveal(id);
  assert.ok(!game.find(id).tile.hidden);
  assert.ok(share(dealt(['mystery']), ({ hidden }) => hidden) > 0.15);
});

test('perks for powers', () => {
  for (const perk of Object.keys(PERKS)) assert.equal(powerFor(4, rulesFor([perk])), null, `${perk}: four letters never make one`);
  assert.deepEqual(['cats', 'honey', 'friend', 'rainbow'].map((word) => spell(['surge'], word).result.power), [null, 'bolt', 'queen', 'queen']);
  const letters = (...perks) => ['bomb', 'bolt', 'queen'].map((power) => lettersFor(power, rulesFor(perks)));
  assert.deepEqual([letters(), letters('surge'), letters('nopower')], [[5, 6, 7], [undefined, 5, 6], [undefined, undefined, undefined]]);
  assert.deepEqual([letters('odd'), letters('even')], [[5, undefined, 7], [undefined, 6, 8]], 'only of a length that counts there');
  assert.deepEqual([letters('odd', 'surge'), letters('even', 'surge')], [[undefined, 5, 7], [undefined, undefined, 6]]);
  for (const perk of Object.keys(PERKS)) { // what the help and the key say is what the words do
    const rules = rulesFor([perk]);
    for (let n = 5; n <= 10; n++) {
      if (rules.odd !== null && rules.odd !== (n % 2 === 1)) continue;
      assert.equal(powersWith(rules).find(({ from, power }) => (power === 'queen' ? n >= from : n === from))?.power ?? null, powerFor(n, rules), `${perk}: ${n}`);
    }
  }
  assert.equal(spell(['nopower'], 'honey').result.power, null);
  assert.equal(spell(['nopower'], 'honey').game.count, 0);
  const wide = (perks) => {
    const columns = Array.from({ length: COLS }, () => ['x', 'x', 'x', 'x', 'x']);
    columns[2][2] = 'c'; columns[3][2] = ['a', { power: 'bomb' }]; columns[4][2] = 't';
    const game = level(perks, { columns });
    return game.submit(ids(game, [[2, 2], [3, 2], [4, 2]])).extra;
  };
  assert.deepEqual([wide([]), wide(['bigbombs'])], [4, 16], 'six cells around it, then eighteen');
  const gifts = (perks, seconds) => {
    const game = Game.create(ALL, { seed: 3, tuning: { ...LIVELY, stuck: 1e9 }, stage: levelLike(perks) });
    return run(game, seconds).filter(({ type, power }) => type === 'drop' && power).map(({ power }) => power);
  };
  assert.deepEqual(gifts(['queen'], 8), ['queen']);
  assert.deepEqual(gifts(['bigbombs'], 8), ['bomb']);
  assert.deepEqual([gifts(['queen', 'turns'], 4), gifts(['bigbombs', 'turns'], 4)], [['queen'], ['bomb']], 'before any word');
  const brought = gifts(['delivery'], 40);
  assert.ok(brought.length === 2 && brought.every((power) => ['bomb', 'bolt', 'queen'].includes(power)), `${brought}`);
});

test('someone who keeps losing a level gets a queen when the hive fills up, calmer bees and less to do', () => {
  for (const perks of [[], ['turns']]) {
    const columns = Array.from({ length: COLS }, () => ['c', 'a', 't', 's', 'x']);
    const game = level(perks, { columns, help: ['queen'], tuning: { ...QUIET, swarm: 0.1 } });
    const queens = (seconds) => run(game, seconds).filter(({ type, power }) => type === 'drop' && power === 'queen').length;
    assert.equal(queens(3), 0, 'not yet');
    for (const column of game.s.columns) column.push({ id: game.s.nextId++, ch: 'x', power: null, y: 5, vy: 0, hold: 0 });
    assert.equal(queens(4), 1, `${perks}`);
    assert.equal(queens(20), 0, 'only one');
  }
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const stage = levelAt(n);
    assert.deepEqual([easier(stage, 0), easier(stage, 1)], [stage, stage]);
    const toDo = ({ goal }) => (goal.cells ?? goal.words)?.length ?? goal.need;
    let before = stage;
    for (let losses = 2; losses < 12; losses++) {
      const now = easier(stage, losses);
      assert.deepEqual(now.help, ['queen']);
      assert.ok(now.pace > stage.pace && now.pace >= before.pace && now.pace <= stage.pace * 2, `level ${n}`);
      assert.ok(!(now.perWord > before.perWord) && !(now.sun < before.sun), `level ${n}`);
      assert.ok(!(now.perWord < stage.perWord * 0.75), `level ${n}: too few letters for long words`);
      assert.ok(losses > 2 ? toDo(now) <= toDo(before) : toDo(now) === toDo(stage), `level ${n}`);
      assert.deepEqual([now.asks, easier(stage, losses, true).goal], [stage.asks, stage.goal], 'its challenges, and the goal of a level that was won before, stay');
      before = now;
    }
    const most = ['long', 'powers'].includes(stage.goal.type) ? 0.56 : 0.72; // more time does not make long words any likelier
    assert.ok(toDo(before) < toDo(stage) * most && toDo(before) >= toDo(stage) * 0.5, `level ${n}: ${toDo(before)} of ${toDo(stage)}`);
    assert.ok(goalText(before.goal).length <= (before.goal.words ? 90 : 31), `level ${n}: ${goalText(before.goal)}`);
    assert.ok(Game.restore(ALL, JSON.parse(JSON.stringify(Game.create(ALL, { stage: before }).s))));
  }
});

function levelLike(perks, more) {
  return { n: 30, goal: { type: 'words', need: 1e6 }, perks, pace: 2.5, perWord: 4, sun: 100, ...more };
}

test('Vowel Power, Double Trouble and Hot Streak set off more than the word', () => {
  const around = (perks, word) => {
    const columns = Array.from({ length: COLS }, (_, col) => (col < word.length ? [word[col], 'x', 'x', 'x'] : ['x', 'x', 'x', 'x']));
    const game = level(perks, { columns });
    return game.submit(ids(game, flat(word.length))).extra;
  };
  assert.equal(around([], 'eat'), 0);
  assert.ok(around(['vowelblast'], 'eat') > 0 && around(['vowelblast'], 'cat') === 0);
  assert.ok(around(['doubleblast'], 'bee') > 0 && around(['doubleblast'], 'cat') === 0);

  const streak = (wait) => {
    const game = level(['streak'], { columns: [['c', 'c', 'c', 'x'], ['a', 'a', 'a', 'x'], ['t', 't', 't', 'x']] });
    return [0, 1, 2].map(() => {
      const { extra } = game.submit(ids(game, flat(3)));
      run(game, wait);
      return extra;
    });
  };
  assert.deepEqual(streak(6), [0, 0, 0]);
  const quick = streak(1);
  assert.ok(quick[0] === 0 && quick[1] === 0 && quick[2] > 0, `${quick}`);

  const long = level(['streak'], { columns: row('cat') });
  const counted = Array.from({ length: 12 }, () => {
    long.s.columns = level([], { columns: row('cat') }).s.columns;
    const { streak: count, blasts } = long.submit(ids(long, flat(3)));
    run(long, 3);
    return `${count}${blasts.length ? '!' : ''}`;
  });
  assert.equal(counted.join(' '), '1 2 3! 4 5 6! 7 8 9! 10 11 12!');
});

test('Brain Freeze keeps the bees away for a while, but not when there is nothing to spell', () => {
  const after = (word, above = []) => {
    const game = level(['freeze'], { columns: [...word].map((ch, i) => [ch, ...(above[i] ?? [])]), pace: 1 });
    game.s.spawnIn = 1;
    assert.ok(game.submit(ids(game, flat(word.length))).ok);
    const events = [...game.events, ...run(game, 6.5)];
    return { bees: events.filter(({ type }) => type === 'bee').length, isAnnounced: events.some(({ type }) => type === 'frozen') };
  };
  assert.deepEqual(after('honey', ['cats', 'cats', 'cats', 'cats']), { bees: 0, isAnnounced: true });
  for (const few of [after('cats', ['cats', 'cats', 'cats', 'cats']), after('honey')]) assert.ok(few.bees >= 5 && !few.isAnnounced, JSON.stringify(few));
});

test('Strict Bees bring two letters for a wrong word, but not for two letters', () => {
  const game = level(['strict'], { columns: row('xqzcat'), tuning: { ...QUIET, swarm: 0.1 } });
  assert.equal(game.submit(ids(game, [[3, 0], [4, 0]])).strict, undefined);
  assert.equal(run(game, 4).filter(({ type }) => type === 'drop').length, 0);
  assert.equal(game.submit(ids(game, flat(3))).strict, true);
  assert.equal(run(game, 4).filter(({ type }) => type === 'drop').length, 2);
});

test('things that happen by themselves', () => {
  const full = () => Array.from({ length: COLS }, () => ['c', 'a', 't', 'e', 'r']);
  const during = (perk, seconds) => {
    const game = level([perk], { columns: full() });
    return { game, events: run(game, seconds) };
  };
  const storm = during('storm', 21);
  assert.equal(storm.events.filter(({ type, why }) => type === 'blast' && why === 'storm').length, 1);
  assert.ok(storm.game.count < 32);
  assert.ok(storm.game.s.score > 0);

  const tidy = during('tidy', 21).events.filter(({ type, by }) => type === 'taken' && by === 'helper');
  assert.ok(tidy.length >= 4 && tidy.every(({ row: r }) => r >= 1), JSON.stringify(tidy));
  const leak = during('leak', 21).events.filter(({ by }) => by === 'drip');
  assert.ok(leak.length >= 4 && leak.every(({ row: r }) => r === 0));
  const charged = level(['leak'], { columns: Array.from({ length: COLS }, () => [['q', { power: 'bomb' }], 'a', 't']) });
  assert.equal(run(charged, 21).filter(({ type }) => type === 'taken').length, 0, 'charged letters stay');
  // Of the letters on top the helper leaves the ones that every word or the goal needs.
  const tops = (perks, options) => run(level(perks, { columns: Array.from({ length: COLS }, (_, col) => ['a', 'e', col < 5 ? 't' : 'x']), ...options }), 9)
    .filter(({ type }) => type === 'taken').map(({ tile }) => tile.ch);
  assert.deepEqual([tops(['tidy']), tops(['tidy', 'must:t'])], [['x', 'x'], ['x', 'x']]);
  assert.ok(!tops(['tidy'], { goal: { type: 'spell', words: ['xx'] } }).includes('x'));
  for (const ask of ['starts x 3', 'chunk ax 2']) assert.ok(!tops(['tidy'], { asks: [ask] }).includes('x'), ask);
  const thief = during('thief', 30).events.filter(({ by }) => by === 'wasp');
  assert.ok(thief.length >= 3 && thief.every(({ tile }) => 'aeiou'.includes(tile.ch)));

  const shuffled = during('shuffle', 15);
  assert.equal(shuffled.events.filter(({ type, why }) => type === 'moves' && why === 'perk').length, 1);
  assert.equal(shuffled.game.count, 35);
  assert.equal([...letters(shuffled.game).replaceAll(' ', '')].sort().join(''), 'a'.repeat(7) + 'c'.repeat(7) + 'e'.repeat(7) + 'r'.repeat(7) + 't'.repeat(7));

  const round = level(['carousel'], { columns: [['a'], ['b', 'b'], ['c'], ['d'], ['e'], ['f'], ['g']] });
  run(round, 8.5);
  assert.equal(letters(round), 'g a bb c d e f');

  const rising = level(['rising'], { columns: [['x'], ['x', 'x'], [], ['x'], ['x'], ['x'], Array(ROWS).fill('x')] });
  const ups = run(rising, 25).filter(({ type }) => type === 'rise');
  assert.equal(ups.length, 1);
  assert.deepEqual(rising.s.columns.map((column) => column.length), [2, 3, 1, 2, 2, 2, ROWS]);
  assert.equal(rising.s.columns[0][1].ch, 'x', 'the new one is underneath');

  const dark = during('flicker', 14).events.map(({ type }) => type).filter((type) => ['dark', 'light'].includes(type));
  assert.deepEqual(dark, ['dark', 'light']);
});

test('nothing moves by itself while a word is being spelled', () => {
  for (const perk of ['storm', 'shuffle', 'carousel', 'rising']) {
    const game = level([perk], { columns: Array.from({ length: COLS }, () => ['c', 'a', 't', 'e', 'r']) });
    const places = () => game.tiles().map(({ tile }) => tile.id).join();
    const before = places();
    run(game, 60, { path: ids(game, [[0, 0], [1, 0]]) });
    assert.equal(places(), before, perk);
    run(game, 1);
    assert.notEqual(places(), before, `${perk} then does what it was going to`);
  }
});

test('Race the Sun: the level is lost when it is dark', () => {
  const game = level(['sunset'], { columns: row('cat'), sun: 5 });
  assert.equal(run(game, 4.9).filter(({ type }) => type === 'over').length, 0);
  assert.deepEqual(run(game, 0.3).filter(({ type }) => type === 'over').map(({ why }) => why), ['dark']);
});

test('a hive with nothing to spell in it is shuffled until there is', () => {
  const jumble = Array.from({ length: COLS }, (_, col) => ['x', 'v', 'j', 'z', { 0: 'c', 3: 'a', 6: 't' }[col] ?? 'q']);
  const game = level([], { columns: jumble, tuning: { ...QUIET, stuck: 1 } });
  assert.equal(game.words({ limit: 1 }).length, 0);
  const events = run(game, 3);
  assert.ok(events.some(({ type, why }) => type === 'moves' && why === 'stuck'));
  assert.ok(game.words({ limit: 1 }).length);
});

// -------------------------------------------------------------------- goals

test('every goal can be read, counts what it should, and wins once', () => {
  const wins = (events) => events.filter(({ type }) => type === 'won').length;
  const after = (game, action) => { action(); const events = [...game.events]; game.events = []; return events; };

  const one = (goal, word, perks = []) => {
    const game = level(perks, { goal, columns: row(word) });
    return { game, events: after(game, () => game.submit(ids(game, flat(word.length)))) };
  };
  assert.equal(wins(one({ type: 'words', need: 1 }, 'cat').events), 1);
  assert.equal(wins(one({ type: 'words', need: 2 }, 'cat').events), 0);
  assert.equal(wins(one({ type: 'long', need: 1, size: 5 }, 'cats').events), 0);
  assert.equal(wins(one({ type: 'long', need: 1, size: 5 }, 'honey').events), 1);
  assert.equal(wins(one({ type: 'score', need: 50 }, 'cat').events), 1);
  assert.equal(wins(one({ type: 'powers', need: 1 }, 'cats').events), 0);
  assert.equal(wins(one({ type: 'powers', need: 1 }, 'honey').events), 1);
  assert.equal(wins(one({ type: 'wax', cells: ['00', '10', '20'] }, 'cat').events), 1);
  const wax = one({ type: 'wax', cells: ['00', '01', '30'] }, 'cats').game;
  assert.deepEqual([wax.s.goal.have, wax.s.goal.cells], [2, ['01']]);
  const deep = one({ type: 'wax', cells: ['00', '00', '10', '10', '10'] }, 'cat').game;
  assert.deepEqual([deep.s.goal.need, deep.s.goal.have, deep.s.goal.cells], [5, 2, ['00', '10', '10']], 'one layer at a time');
  assert.deepEqual([goalText(deep.s.goal), goalText({ ...deep.s.goal, cells: [] })], Array(2).fill('Clear 3 layers of honey'), 'as deep as it was');
  const floor = Array.from({ length: COLS }, (_, col) => `${col}0`);
  const leaky = level(['leak'], { goal: { type: 'wax', cells: floor }, columns: floor.map(() => ['c', 'a', 't']) });
  assert.equal(run(leaky, 6).filter(({ type }) => type === 'taken').length, 1);
  assert.equal(leaky.s.goal.have, 1, 'and so does one that drips out');

  // Letters up to the second row: honey there can be reached, honey above it cannot.
  const hurried = (cells) => {
    const game = level([], { goal: { type: 'wax', cells }, columns: Array.from({ length: COLS }, () => ['c', 'a', 't', 's']), pace: 30, tuning: { ...LIVELY, lowTiles: 0, stuck: 1e9 } });
    game.s.spawnIn = 20;
    return run(game, 3).filter(({ type }) => type === 'drop').length;
  };
  assert.equal(hurried(['01', '37']), 0);
  assert.ok(hurried(['36', '37']) >= 3);

  const collect = (...words) => ({ type: 'spell', words });
  const bee = one(collect('bee'), 'cable').game;
  assert.deepEqual(bee.s.goal.got, [true, true, false]);
  const fee = one(collect('bee'), 'feed');
  assert.deepEqual(fee.game.s.goal.got, [false, true, true]);
  assert.equal(wins(one(collect('bee'), 'beet').events), 1);
  const two = one(collect('at', 'bee'), 'cable').game;
  assert.deepEqual([two.s.goal.at, two.s.goal.have, two.wanted], [0, 1, ['t']], 'only for the first word of the two');
  two.s.columns = level([], { columns: row('beet') }).s.columns;
  assert.equal(two.submit(ids(two, flat(4))).filled.length, 1);
  assert.deepEqual([two.s.goal.at, two.s.goal.have, two.wanted, two.s.won], [1, 2, ['b', 'e', 'e'], false], 'then comes the next, from its first letter');
  two.s.columns = level([], { columns: row('beet') }).s.columns;
  two.submit(ids(two, flat(4)));
  assert.ok(two.s.won);

  const hold = level([], { goal: { type: 'hold', need: 6 }, columns: row('cat') });
  assert.equal(wins(run(hold, 5.8)), 0);
  assert.equal(wins(run(hold, 0.4)), 1);
  const texts = ['long 12 5+', 'score 12000', 'babies 1', 'hold 150', 'wax floor', 'wax floor 3', 'spell bee', 'spell bee hive honey'].map((line) => goalText(parseLevel(line, 9).goal));
  assert.deepEqual(texts, [
    'Spell 12 words of 5+ letters', 'Score 12,000 points', 'Bring down 1 baby bee', 'Hold out for 2:30', 'Clear the letters on honey',
    'Clear 3 layers of honey', 'Collect the letters of BEE', 'Collect the letters of BEE, HIVE and HONEY',
  ]);
  assert.deepEqual([['bee'], ['bee', 'hive']].map((words) => goalText({ type: 'spell', words }, true)), ['Collect the letters of BEE', 'Collect the letters of 2 words']);
  assert.deepEqual([0, 9.2, 60, 119.5].map(clock), ['0:00', '0:10', '1:00', '2:00']);
});

test('the word that the bees point out helps with the goal', () => {
  const pointedOut = (goal, columns) => {
    const game = level([], { goal, columns });
    const words = Array.from({ length: 30 }, () => game.preview(game.hint()).text);
    return [...new Set(words)].sort().join(' ');
  };
  const two = [...row('catx'), ...row('dog')];
  assert.equal(pointedOut({ type: 'words', need: 9 }, two), 'cat dog god');
  assert.equal(pointedOut({ type: 'spell', words: ['dig', 'cat'] }, two), 'dog god');
  assert.equal(pointedOut({ type: 'wax', cells: ['00', '10', '40', '27'] }, two), 'cat');
  assert.equal(pointedOut({ type: 'score', need: 9000 }, [...row('catx'), ...row('zoo')]), 'zoo');
  assert.equal(pointedOut({ type: 'babies', need: 9 }, [...row('catx'), ['d', ['', { what: 'baby' }]], ['o'], ['g']]), 'dog god');
  assert.equal(pointedOut({ type: 'powers', need: 9 }, row('honey')), 'honey');
  assert.equal(pointedOut({ type: 'long', need: 9, size: 5 }, row('honey')), 'honey');
  const wild = (tile) => level([], { columns: [['c'], [['a', tile]], ['t']] }).hint();
  assert.equal(wild({ power: 'queen' }), null, 'the queen is for the player to use');
  assert.equal(wild({ ch: '*' }).length, 3, 'a wild tile only when nothing else is left');
});

test('baby bees come one at a time, ride on the letters and leave through the floor', () => {
  const game = level([], { goal: { type: 'babies', need: 2 }, pace: 3, tuning: LIVELY });
  const babies = () => game.tiles().filter(({ tile }) => tile.what === 'baby');
  assert.equal(babies().length, 1);
  let [most, home] = [0, 0];
  for (let i = 0; i < 400 && !game.s.over; i++) {
    const [baby] = babies();
    if (baby) game.s.columns[baby.col] = game.s.columns[baby.col].filter(({ what }, r) => what || r > 0);
    for (const { type, by } of run(game, 0.5)) if (type === 'taken' && by === 'home') home++;
    most = Math.max(most, babies().length);
  }
  assert.deepEqual([most, home, game.s.won], [1, 2, true]);

  // Nothing blows them up, not even the queen.
  const blast = level([], { goal: { type: 'babies', need: 9 }, columns: [['c'], [['a', { power: 'queen' }]], ['t', ['', { what: 'baby' }]], ['x', 'x']] });
  blast.submit(ids(blast, flat(3)));
  assert.equal(letters(blast).trim(), '<baby>');
});

test('a baby bee wriggles past its last letter in time, but not from under a finger', () => {
  const begin = (under) => level([], { goal: { type: 'babies', need: 1 }, columns: [[...under, ['', { what: 'baby' }]], ['a', 'b', 'c']] });
  const home = (events) => events.some(({ type, by }) => type === 'taken' && by === 'home');
  const game = begin(['q']);
  assert.equal(home(run(game, TUNING.wriggle - 1)), false);
  assert.equal(home(run(game, 2, { path: [game.tileAt(1, 0).id] })), false, 'a word is being spelled');
  assert.equal(home(run(game, 1)), true);
  assert.deepEqual([letters(game).trim(), game.s.won], ['q abc', true]);

  const rock = begin([['', { what: 'rock' }]]);
  assert.equal(home(run(rock, TUNING.wriggle + 1)), true, 'past a rock too');
  const high = begin(['q', 'x']);
  run(high, TUNING.wriggle * 3);
  assert.equal(letters(high).trim(), 'qx<baby> abc', 'two letters are too many');
});

test('after a win what is left bursts for points', () => {
  const game = level([], { goal: { type: 'words', need: 1 }, columns: [['c', 'x'], ['a', ['x', { power: 'bomb' }]], ['t']] });
  game.submit(ids(game, flat(3)));
  assert.ok(game.s.won && game.s.over);
  const before = game.s.score;
  const left = game.finale();
  assert.equal(left.length, 2);
  assert.equal(game.s.score, before + 40 + 200);
  assert.equal(game.count, 0);
});

// --------------------------------------------------------------- challenges

/** An endless game with these letters, and no challenge but the ones a test gives it. */
function endless(columns, { tuning = QUIET, seed = 7 } = {}) {
  const game = Game.create(ALL, { seed, tuning });
  if (columns) Object.assign(game.s, { columns: level([], { columns }).s.columns, bees: [], spawnIn: 1e9, nextId: 999 });
  return game;
}
const offered = (ask) => ({ ...parseChallenge(ask), have: 0, left: 30, time: 45 });

test('a challenge of the endless game is always possible, but never what most words would do', () => {
  const seen = new Set();
  const perKind = {};
  for (let seed = 1; seed <= 120; seed++) {
    const game = Game.create(ALL, { seed, tuning: TUNING });
    game.s.level = 1 + (seed % 14);
    run(game, 5 + (seed % 9));
    game.oneOf(game.tiles()).tile.power = 'bomb';
    game.s.longest = 'cats';
    game.s.asks = [];
    game.s.asked = [];
    const ask = pickChallenge(game);
    if (!ask) continue;
    game.s.asks = [ask];
    seen.add(ask.kind);
    perKind[ask.kind] = (perKind[ask.kind] ?? 0) + 1;
    assert.ok(ask.need === 1 && ask.left === ask.time && ask.time >= 40);
    if (ask.kind === 'quick') continue;
    const words = game.words({ max: 9 });
    const fit = words.filter(({ path }) => game.preview(path).asks[0]);
    assert.ok(fit.length, `nothing on the board does "${challengeText(ask)}"`);
    assert.ok(fit.length < words.length * 0.5, `"${challengeText(ask)}": ${fit.length} of ${words.length}`);
  }
  const some = kinds.filter((kind) => !['clear', 'score'].includes(kind)); // for levels only
  assert.ok(seen.size >= some.length - 2, `only ${[...seen]}`);
  assert.ok(Math.max(...Object.values(perKind)) < 40, JSON.stringify(perKind));
});

test('a challenge says in a few words what to do, once and more often', () => {
  const say = (...asks) => asks.map((ask) => challengeText(parseChallenge(ask)));
  assert.deepEqual(say('ends n', 'ends n 3', 'topic food', 'topic animal 2', 'length 7', 'length 6 2', 'power bomb 3', 'power queen', 'has x', 'has b 2'), [
    'End a word with N', 'End 3 words with N', 'Spell a food or drink', 'Spell 2 animals', 'Spell a word of 7+ letters', 'Spell 2 words of 6+ letters',
    'Use 3 Bomb letters', 'Use a Queen', 'Use an X in a word', 'Use a B in 2 words',
  ]);
  assert.deepEqual(say('points 800', 'vowels 4', 'vowels 4 2', 'twice o', 'twice o 3'), [
    'Make an 800-point word', 'Spell a word with 4 vowels', '2 words with 4 vowels each', 'Spell a word with two O’s', 'Spell 3 words with two O’s',
  ]);
  assert.deepEqual(say('points 250', 'points 250 2', 'clear 15', 'score 4000', 'quick 4 12', 'same 3', 'without e 5 2', 'gold 3'), [
    'Make a 250-point word', 'Make two 250-point words', 'Clear 15 letters with one word', 'Score 4,000 points', 'Make 4 words in 12 seconds',
    'Same first and last letter ×3', 'Spell 2 words of 5+ with no E', 'Use 3 golden letters',
  ]);
});

test('a challenge of a level counts up, then blows up most of the hive and earns its star', () => {
  const columns = Array.from({ length: COLS }, () => ['x', 'x', 'x', 'x', 'x', 'x']);
  [columns[0][0], columns[1][0], columns[2][0]] = ['c', 'a', 't'];
  [columns[4][0], columns[5][0], columns[6][0]] = ['r', 'a', 't'];
  columns[3][5] = ['', { what: 'baby' }];
  const game = level([], { columns, asks: ['ends t 2', 'length 7'] });
  const [cat, rat] = [flat(3), [[4, 0], [5, 0], [6, 0]]].map((cells) => ids(game, cells));
  assert.deepEqual([game.preview(cat).asks, game.preview(cat).done], [[1, 0], []]);
  assert.equal(game.submit(cat).boom, null, 'once is not enough');
  assert.deepEqual([game.s.asks[0].have, game.stars], [1, [false, false, false]]);

  assert.deepEqual(game.preview(rat).done, [0]);
  const before = game.count;
  const result = game.submit(rat);
  assert.ok(result.boom);
  assert.ok(result.gone.length > before * 0.6 && result.gone.length < before * 0.75, `${result.gone.length} of ${before}`);
  assert.deepEqual([game.s.asks[0].done, game.s.asks[1].done, game.stars], [true, false, [false, true, false]]);
  assert.equal(game.tiles().filter(({ tile }) => tile.what === 'baby').length, 1);
  const delays = result.gone.filter(({ cause }) => cause === 'boom').map(({ delay }) => delay);
  assert.ok(Math.min(...delays) > 0.3, 'the word goes first');

  game.s.columns = level([], { columns: row('cat') }).s.columns;
  const again = game.submit(ids(game, flat(3)));
  assert.deepEqual([again.boom, again.asks, game.s.asks[0].have], [null, [0, 0], 2], 'it is done only once');
});

test('the boom of a challenge does not take the letter that the word has just charged', () => {
  const columns = Array.from({ length: COLS }, () => ['x', 'x', 'x', 'x', 'x']);
  [...'honey'].forEach((ch, col) => { columns[col][0] = ch; });
  const game = level([], { columns, asks: ['ends y'] });
  const { boom, charged } = game.submit(ids(game, flat(5)));
  assert.ok(boom);
  assert.equal(game.find(charged).tile.power, 'bomb');
});

test('what a boom brings on top of the word is kept apart, but power letters it sets off are used', () => {
  const play = (asks, word = 'cat') => {
    const columns = Array.from({ length: COLS }, () => ['x', 'x', 'x', 'x']);
    [...word].forEach((ch, col) => { columns[col][0] = ch; });
    for (const col of [1, 2, 3]) columns[col][1] = ['x', { power: 'bomb' }];
    const game = level([], { columns, asks });
    return { game, result: game.submit(ids(game, flat(word.length))) };
  };
  const own = 10 * (VALUES.c + VALUES.a + VALUES.t);

  const { game, result } = play(['ends t', 'power bomb 4']);
  assert.deepEqual([game.s.asks[1].have, result.asks, result.done, game.stars], [3, [1, 3], [0], [false, true, false]]);
  assert.deepEqual([result.points, game.s.best.points], [own, own]);
  assert.equal(game.s.score, own + result.boom.points);
  assert.equal(result.boom.points, (result.gone.length - 3) * TUNING.blastPoints);

  const both = play(['ends t', 'power bomb 3']);
  assert.deepEqual([both.result.done, both.game.stars], [[0, 1], [false, true, true]]);
  for (const ask of ['points 300', 'clear 10']) assert.equal(play(['ends t', ask]).game.s.asks[1].have, 0, ask);

  // Its points may do the other one. Then one boom is enough, and it spares the new power letter.
  const score = play(['ends y', 'score 800'], 'honey');
  assert.deepEqual(score.game.stars, [false, true, true]);
  assert.deepEqual(score.game.events.map(({ type }) => type).filter((type) => type !== 'goal'), ['done'], 'no blast');
  assert.equal(score.game.find(score.result.charged).tile.power, 'bomb');
});

test('the challenges of a level are there from the start, and none comes or goes', () => {
  const game = level([], { asks: ['ends n 3', 'length 7'], pace: 3, tuning: TUNING });
  const events = run(game, 100);
  assert.ok(game.s.time > 60);
  assert.equal(events.filter(({ type }) => ['ask', 'expired'].includes(type)).length, 0);
  assert.deepEqual(game.s.asks.map(({ kind, need, have, done }) => [kind, need, have, done]), [['ends', 3, 0, false], ['length', 1, 0, false]]);
});

test('challenges of the endless game come one after another, and wait while a word is being spelled', () => {
  const game = endless(null, { tuning: { ...TUNING, pace: [3] } });
  const first = run(game, 9).filter(({ type }) => type === 'ask');
  assert.equal(first.length, 1);
  const path = [...game.s.columns[0]].slice(0, 2).map(({ id }) => id);
  const held = run(game, game.s.asks[0].time + 5, { path });
  assert.equal(held.filter(({ type }) => type === 'expired').length, 0);
  const next = run(game, 12);
  assert.deepEqual(next.map(({ type }) => type).filter((type) => ['expired', 'ask'].includes(type)), ['expired', 'ask']);
  assert.notEqual(game.s.asked.at(-1), game.s.asked.at(-2));

  const done = endless(row('cat'));
  done.s.asks = [offered('ends t')];
  assert.ok(done.submit(ids(done, flat(3))).boom);
  assert.deepEqual([done.s.asks, done.s.askIn], [[], TUNING.askNext]);
});

test('a challenge for points counts what the word sets off, and so does one to clear letters', () => {
  const columns = [['c', 'x', 'x'], [['a', { power: 'bomb' }], 'x', 'x'], ['t', 'x', 'x']];
  const shown = level([], { columns });
  const { points, gone } = shown.submit(ids(shown, flat(3)));
  assert.ok(gone.length > 3);
  for (const [ask, isDone] of [[`points ${points}`, true], [`points ${points + 1}`, false], [`clear ${gone.length}`, true], [`clear ${gone.length + 1}`, false]]) {
    const game = level([], { columns, asks: [ask] });
    assert.equal(game.preview(ids(game, flat(3))).done.length, Number(isDone), ask);
    assert.equal(Boolean(game.submit(ids(game, flat(3))).boom), isDone, ask);
  }
});

test('a challenge to use a power counts every one, also those that another blast sets off', () => {
  const column = ['x', 'x', 'x'];
  for (const [power, n] of [['bomb', 2], ['bolt', 1], ['queen', 0]]) {
    const columns = [['c', 'x', 'x'], ['a', 'x', 'x'], [['t', { power: 'bolt' }], ['x', { power: 'bomb' }], ['x', { power: 'bomb' }]], column, column];
    const game = level([], { columns, asks: [`power ${power} 2`] });
    assert.equal(game.preview(ids(game, flat(3))).asks[0], n, power);
    assert.deepEqual([Boolean(game.submit(ids(game, flat(3))).boom), game.s.asks[0].have], [n === 2, n], power);
  }
});

test('while a challenge wants golden letters there is always one, until it is done', () => {
  const game = level([], { columns: [...row('cats'), ['x', 'x'], ['x', 'x'], ['x', 'x']], asks: ['gold 2'] });
  const golden = () => game.tiles().filter(({ tile }) => tile.gold);
  for (const have of [1, 2]) {
    const gilded = run(game, 0.1).filter(({ type }) => type === 'gild');
    assert.deepEqual([gilded.length, golden().length, golden()[0].tile.id], [1, 1, gilded[0]?.id]);
    for (const { tile } of game.tiles()) delete tile.gold;
    game.s.columns = level([], { columns: [...row('cats'), ['x'], ['x'], ['x']] }).s.columns.map((column) => column.map((tile) => ({ ...tile, id: tile.id + have * 1000 })));
    game.tileAt(3, 0).gold = true;
    assert.deepEqual([game.preview(ids(game, flat(3))).asks, game.preview(ids(game, flat(4))).asks], [[0], [1]]);
    game.submit(ids(game, flat(4)));
    assert.equal(game.s.asks[0].have, have);
  }
  assert.equal(run(game, 0.5).filter(({ type }) => type === 'gild').length, 0);
});

test('a golden letter is one of an everyday word, and moves on when it is of no use for long', () => {
  const columns = [...row('cat'), ['x', 'x', 'x'], ['x', 'x', 'x'], ['x', 'x', 'x']];
  for (let seed = 1; seed < 12; seed++) {
    const game = level([], { columns, asks: ['gold 2'], seed });
    const where = () => game.tiles().find(({ tile }) => tile.gold)?.col;
    run(game, 0.1);
    assert.ok(where() < 3, `column ${where()}`);
    run(game, 15);
    assert.ok(where() < 3);

    const old = game.tiles().find(({ tile }) => tile.gold).tile;
    delete old.gold;
    const dull = game.tileAt(5, 1);
    dull.gold = true;
    assert.equal(run(game, 30, { path: [dull.id] }).length, 0, 'not from under the finger');
    assert.equal(run(game, 8.5).length, 0);
    assert.deepEqual(run(game, 3).map(({ type }) => type), ['gild']);
    assert.deepEqual([where() < 3, game.tiles().filter(({ tile }) => tile.gold).length], [true, 1]);
  }
});

test('a few quick words in a row', () => {
  const go = (wait) => {
    const game = level([], { columns: [['c', 'c', 'c'], ['a', 'a', 'a'], ['t', 't', 't']], asks: ['quick 3 12'] });
    return [0, 1, 2].map(() => {
      const { boom } = game.submit(ids(game, flat(3)));
      run(game, wait);
      return Boolean(boom);
    });
  };
  assert.deepEqual(go(3), [false, false, true]);
  assert.deepEqual(go(8), [false, false, false]);
});

test('a challenge for the score is done by a word, by lightning, or by the letters left after a win', () => {
  const full = Array.from({ length: COLS }, () => ['x', 'x', 'x', 'x']);
  const worth = 10 * (VALUES.c + VALUES.a + VALUES.t);
  const columns = [['c', 'x', 'x', 'x'], ['a', 'x', 'x', 'x'], ['t', 'x', 'x', 'x'], ...full.slice(3)];
  const word = level([], { columns, asks: [`score ${worth}`, 'length 9'] });
  assert.deepEqual(word.preview(ids(word, flat(3))).done, [0]);
  assert.ok(word.submit(ids(word, flat(3))).boom);
  assert.deepEqual(word.stars, [false, true, false]);

  const storm = level([], { columns: full, asks: ['length 9', `score ${4 * TUNING.blastPoints}`] });
  storm.blast('storm', { spots: storm.tiles().slice(0, 3) });
  assert.deepEqual([storm.s.asks[1].have, storm.stars], [3 * TUNING.blastPoints, [false, false, false]]);
  storm.events = [];
  storm.blast('storm', { spots: storm.tiles().slice(0, 1) });
  assert.deepEqual(storm.events.map(({ type, why }) => why ?? type), ['storm', 'done', 'challenge'], 'with a boom of its own');
  assert.deepEqual(storm.stars, [false, false, true]);

  for (const [more, isEarned] of [[0, true], [1, false]]) {
    const left = columns.flat().length - 3;
    const won = level([], { columns, goal: { type: 'words', need: 1 }, asks: [`score ${worth + left * 40 + more}`, 'length 9'] });
    won.submit(ids(won, flat(3)));
    assert.deepEqual([won.s.won, won.stars], [true, [true, isEarned, false]]);
    won.finale();
    assert.deepEqual(won.stars, [true, isEarned, false], 'and it stays that way');
  }
});

test('a level in progress is kept with its challenges, but not one from before they were fixed', () => {
  const game = level([], { columns: [...row('cat'), ['x'], ['x']], asks: ['ends t 3', 'length 7'] });
  game.submit(ids(game, flat(3)));
  const saved = JSON.parse(JSON.stringify(game.s));
  assert.deepEqual(Game.restore(ALL, saved).s.asks, game.s.asks);
  const { asks, ...old } = saved;
  assert.equal(Game.restore(ALL, { ...old, stars: 1, ask: null }), null);
});

test('a level from when four letters made a honey letter goes on, unless it counted those or the points', () => {
  const goesOn = (goal, ...asks) => {
    const { s } = level([], { goal, asks });
    s.made.honey = 2;
    s.columns[3][0].power = 'honey';
    const game = Game.restore(ALL, JSON.parse(JSON.stringify(s)));
    if (game) assert.deepEqual([game.tileAt(3, 0).power, game.s.asks.length, game.s.made.honey], [null, asks.length, undefined]);
    return Boolean(game);
  };
  assert.ok(goesOn({ type: 'words', need: 30 }, 'ends n 2', 'power bomb'));
  for (const type of ['powers', 'score']) assert.ok(!goesOn({ type, need: 30 }, 'ends n 2', 'length 6'), type);
  for (const ask of ['power honey 2', 'points 600', 'score 9000']) assert.ok(!goesOn({ type: 'words', need: 30 }, 'ends n 2', ask), ask);
});

test('topics hold only words from our list, and enough of them', () => {
  for (const [name, { ask, many, words }] of Object.entries(TOPICS)) {
    assert.ok(ask.length <= 26 && many.length <= 20 && words.size > 100, name);
    for (const word of words) assert.ok(ALL.has(word), `${word} in ${name}`);
  }
  const { animal, food, color, body } = TOPICS;
  for (const [topic, word] of [[animal, 'cats'], [food, 'pie'], [color, 'red'], [body, 'toe']]) assert.ok(topic.words.has(word), word);
});

// --------------------------------------------------------------- the levels

test('every level is a mixture that goes together and can be done', () => {
  assert.ok(LEVEL_COUNT >= 150);
  const used = new Set();
  let before = '';
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const stage = levelAt(n);
    const { goal, asks, perks, pace } = stage;
    const what = `level ${n}: ${goal.type} ${perks}`;
    perks.forEach((perk, i) => {
      used.add(perk.split(':')[0]);
      assert.ok(perks.every((other, k) => k === i || goTogether(perk, other)), what);
    });
    assert.ok(perks.length <= 4 && (n === 1 || perks.length), what);
    assert.ok(goal.type in GOALS && (goal.need > 0 || goal.words?.length || goal.cells.length >= 5), what);
    assert.ok(pace >= 0.4 && pace <= 3.3, `${what}: ${pace}`);
    if (perks.includes('turns')) assert.ok(stage.perWord >= 2 && stage.perWord <= 8, what);
    if (perks.includes('sunset')) assert.ok(stage.sun >= 45, `${what}: ${stage.sun}`);
    assert.notEqual(`${goal.type} ${perks}`, before, what);
    before = `${goal.type} ${perks}`;

    const game = Game.create(ALL, { seed: n, stage });
    const { missing, only, min, powers } = game.rules;
    const comes = (letters) => [...letters].every((ch) => !missing.includes(ch) && (!only || only.includes(ch)));
    if (goal.type === 'spell') assert.ok(comes(goal.words.join('')) && new Set(goal.words).size === goal.words.length, what);
    if (goal.type === 'long') assert.ok(goal.size > min || n < 10, what);
    if (goal.type === 'powers') assert.ok(powers, what);
    if (goal.type === 'wax') assert.ok(goal.cells.length <= new Set(goal.cells).size * 3, `${what}: a fourth layer would cover the letters`);
    if (goal.type === 'hold') assert.ok(!perks.includes('turns'), what);

    // Two challenges that differ, can be done here, and can be read at a glance.
    assert.equal(asks.length, 2, what);
    assert.notEqual(asks[0].kind, asks[1].kind, what);
    for (const ask of asks) {
      const text = challengeText(ask);
      assert.ok(ask.need >= 1 && text.length <= 32 && !/undefined|NaN/.test(text), `${what}: ${text}`);
      assert.ok(comes(ask.letter ?? ask.chunk ?? ''), `${what}: ${text}`);
      const size = { long: goal.size, powers: fewestFor(game.rules) }[goal.type] ?? min; // every word that the goal needs has these
      if (ask.kind === 'length') assert.ok(ask.n > size, `${what}: ${text}`);
      if (ask.kind === 'power') assert.ok(lettersFor(ask.power, game.rules) && lettersFor(ask.power, game.rules) !== size, `${what}: ${text}`);
      if (ask.kind === 'score') assert.notEqual(goal.type, 'score', what);
      if (ask.kind === 'quick') assert.ok(min === 3 && !['turns', 'odd', 'even', 'backwards', 'must'].some((id) => perks.join().includes(id)), `${what}: ${text}`);
    }
    assert.ok(goalText(goal).length <= (goal.type === 'spell' ? 90 : 31), `${what}: ${goalText(goal)}`);
    run(game, 6);
    assert.ok(game.words({ limit: 3 }).length || game.count < 20, `${what}: nothing to spell`);
    assert.ok(Game.restore(ALL, JSON.parse(JSON.stringify(game.s))), `${what}: cannot be saved`);
  }
  assert.deepEqual(Object.keys(PERKS).filter((id) => !used.has(id)), [], 'every perk is on the map');
});

test('letters come slower where only words of five letters or more count', () => {
  const all = Array.from({ length: LEVEL_COUNT }, (_, i) => levelAt(i + 1));
  const isLong = ({ perks }) => rulesFor(perks).min >= 5;
  const isPlain = ({ perks }) => !perks.some((perk) => PERKS[perk.split(':')[0]].groups.some((group) => ['speed', 'rhythm'].includes(group)));
  const long = all.filter((stage) => isLong(stage) && isPlain(stage));
  assert.ok(long.length >= 5);
  for (const { n, pace } of long) {
    const near = all.filter((stage) => !isLong(stage) && isPlain(stage)).sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n)).slice(0, 10);
    const usual = near.map((stage) => stage.pace).sort((a, b) => a - b)[5];
    assert.ok(pace > usual * 1.25, `level ${n}: a letter every ${pace} s, and every ${usual} s on the levels around`);
  }
});

test('lightning does not win a level all by itself, except where it shows what it can do', () => {
  for (let n = 7; n <= LEVEL_COUNT; n++) {
    if (!levelAt(n).perks.includes('storm')) continue;
    for (let seed = 1; seed <= 6; seed++) {
      const game = Game.create(ALL, { seed, stage: levelAt(n) });
      while (!game.s.over && game.s.time < 400) {
        game.update(1 / 10);
        game.events = [];
      }
      assert.ok(!game.s.won, `level ${n}`);
    }
  }
});

test('the map goes on after the last level', () => {
  const strip = ({ n, hard, ...stage }) => stage;
  assert.equal(levelAt(LEVEL_COUNT + 1).n, LEVEL_COUNT + 1);
  assert.deepEqual(strip(levelAt(LEVEL_COUNT + 1)), strip(levelAt(LEVEL_COUNT / 2 + 1)));
  assert.deepEqual(strip(levelAt(LEVEL_COUNT * 1.5)), strip(levelAt(LEVEL_COUNT)));
  assert.ok(levelAt(5000).goal);
  assert.ok(isHard(15) && isHard(38) && !isHard(8) && !isHard(16));
});

test('any mixture of perks and goals can be played without breaking', () => {
  let state = 5;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 2 ** 32; };
  const one = (list) => list[Math.floor(random() * list.length)];
  const goals = [
    { type: 'words', need: 20 }, { type: 'long', need: 5, size: 5 }, { type: 'score', need: 5000 }, { type: 'spell', words: ['stinger', 'hive'] },
    { type: 'powers', need: 6 }, { type: 'wax', cells: ['10', '21', '32', '51'] }, { type: 'babies', need: 3 }, { type: 'hold', need: 90 },
  ];
  const tests = ['ends t 2', 'length 5 3', 'topic animal 2', 'gold 3', 'quick 3 15', 'score 900', 'clear 12', 'power bomb 2', 'points 200', 'double 2', 'without e 4 2'];
  for (const [round, first] of Object.keys(PERKS).entries()) {
    const perks = [first];
    for (let i = 0; i < 9 && perks.length < 4; i++) {
      const other = one(Object.keys(PERKS));
      if (perks.every((perk) => goTogether(perk, other))) perks.push(other);
    }
    const lettered = perks.map((perk) => (PERKS[perk].letters ? `${perk}:${one([...PERKS[perk].letters])}` : perk));
    const what = `${one(goals).type} ${lettered}`;
    const asks = [one(tests), one(tests)].map(parseChallenge);
    let game = Game.create(ALL, { seed: round, stage: levelLike(lettered, { goal: goals[round % goals.length], asks, pace: 0.8 + random(), n: 1 + round * 2 }) });
    let path = [];
    let next = 2;
    for (let step = 0; step < 30 * 70 && !game.s.over; step++) {
      game.update(1 / 30, { path });
      game.events = [];
      if (step % 500 === 250 && !game.s.over) {
        game = Game.restore(ALL, JSON.parse(JSON.stringify(game.s)));
        assert.ok(game, `${what}: the save is refused`);
      }
      const tiles = game.tiles();
      assert.equal(new Set(tiles.map(({ tile }) => tile.id)).size, tiles.length, what);
      for (const { tile, col, row: r } of tiles) {
        assert.ok(game.open.includes(col) && r < game.rules.rows, `${what}: a letter outside the hive`);
        assert.ok(tile.what || /^([a-z]{1,3}|\*)$/.test(tile.ch), `${what}: ${JSON.stringify(tile)}`);
        if (r) assert.ok(tile.y >= game.s.columns[col][r - 1].y + 1 - 1e-6 || tile.y <= r, `${what}: two letters overlap`);
      }
      assert.ok(path.every((id) => game.find(id)), `${what}: a letter vanished from under the finger`);
      if (game.s.over || game.s.time < next) continue;
      if (path.length) {
        const before = game.count;
        const result = game.submit(random() < 0.8 ? path.whole : path);
        // The points of one boom may do a challenge for the score, which brings another.
        const more = game.events.filter(({ type }) => type === 'blast').flatMap(({ gone }) => gone).length;
        if (result.ok) assert.equal(game.count, before - result.gone.length - more, what);
        path = [];
        next = game.s.time + 1 + random() * 3;
      } else {
        const words = game.words({ max: 8 });
        if (!words.length) continue;
        const whole = one(words).path;
        assert.ok(game.preview(whole).ok, `${what}: suggests a word that does not count`);
        path = Object.assign(whole.slice(0, 2), { whole });
        next = game.s.time + 0.4;
      }
    }
  }
});
