// Levels: what every perk, goal and challenge does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kinds, isMet, pickChallenge } from '../js/challenges.js';
import { Game, TUNING } from '../js/engine.js';
import { VALUES } from '../js/letters.js';
import { GOALS, goalText } from '../js/goals.js';
import { COLS, ROWS, touching } from '../js/hex.js';
import { LEVEL_COUNT, easier, isHard, levelAt } from '../js/levels.js';
import { Lexicon } from '../js/lexicon.js';
import { PERKS, RULES, describe, goTogether, rulesFor } from '../js/perks.js';
import { TOPICS } from '../js/topics.js';

const ALL = new Lexicon(readFileSync(new URL('../data/words.txt', import.meta.url), 'utf8'));
const QUIET = { ...TUNING, lowTiles: 0, bareTiles: 0, hurry: 1e9, swarm: 1e9, askFirst: 1e9, stuck: 1e9 };
const LIVELY = { ...TUNING, askFirst: 1e9 };

/**
 * A level with these perks. Columns are written bottom letter first, and an
 * entry may be a letter or [letter, what else the tile has].
 */
function level(perks, { columns, goal = { type: 'words', need: 1e6 }, pace = 1e9, tuning = QUIET, seed = 7, ...stage } = {}) {
  const game = Game.create(ALL, { seed, tuning, stage: { n: 30, goal, perks, pace, perWord: 4, sun: 100, ...stage } });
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
  const last = spell([], ['h', 'o', 'n', 'e', '*']);
  assert.deepEqual([last.game.tileAt(4, 0).ch, last.game.tileAt(4, 0).power], [last.result.text[4], 'bomb'], 'it stays the letter it stood for');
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
    const game = level([], { goal: { type: 'spell', word: goal.toLowerCase() }, columns: row(letters) });
    game.s.goal.got = [...goal].map((ch) => ch === ch.toLowerCase());
    if (end) game.s.ask = { kind: 'ends', letter: end, text: '', left: 30, time: 45 };
    return game.preview(ids(game, flat(letters.length))).text;
  };
  assert.deepEqual([spelled('bee', '*ar'), spelled('Bee', '*ar')], ['ear', 'bar']);
  assert.deepEqual([spelled('sugar', 's*n'), spelled('sUgar', 's*n')], ['sin', 'sun']);
  assert.equal(spelled('Zebra', '*ee'), 'see', 'no odd word just for that');
  assert.deepEqual([spelled('suGar', '*et', 't'), spelled('suGar', 'ca*', 't')], ['get', 'cat'], 'both if it can, or the challenge');
});

test('Single File: each letter has to touch the one before', () => {
  // The s touches the c but not the t.
  const columns = [[], ['s'], ['c'], ['a', 't']];
  const path = (game) => ids(game, [[2, 0], [3, 0], [3, 1], [1, 0]]);
  const free = level([], { columns });
  assert.equal(touching({ col: 3, row: 1 }, { col: 1, row: 0 }), false);
  assert.equal(free.preview(path(free)).text, 'cats');
  assert.ok(free.preview(path(free)).ok);
  const strict = level(['single'], { columns });
  assert.equal(strict.preview(path(strict)).ok, false);
  assert.ok(strict.preview(path(strict).slice(0, 3)).ok, 'cat still works');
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
  assert.equal(game.submit(found.path).keeper.col, 4, 'the last one touched keeps the power');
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
  assert.equal(spell(['surge'], 'cat').result.power, 'honey');
  assert.equal(spell(['surge'], 'cats').result.power, 'bomb');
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
  assert.equal(gifts(['delivery'], 40).length, 2);
});

test('someone who keeps losing a level gets a queen when the hive fills up, and calmer bees', () => {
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
    let before = stage;
    for (let losses = 2; losses < 12; losses++) {
      const now = easier(stage, losses);
      assert.deepEqual(now.help, ['queen']);
      assert.ok(now.pace >= before.pace && now.pace <= stage.pace * 2 && !(now.perWord > before.perWord) && !(now.sun < before.sun), `level ${n}`);
      before = now;
    }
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
  assert.ok(!tops(['tidy'], { goal: { type: 'spell', word: 'xx' } }).includes('x'));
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
  assert.equal(wins(one({ type: 'powers', need: 1 }, 'cat').events), 0);
  assert.equal(wins(one({ type: 'powers', need: 1 }, 'cats').events), 1);
  assert.equal(wins(one({ type: 'wax', cells: ['00', '10', '20'] }, 'cat').events), 1);
  const wax = one({ type: 'wax', cells: ['00', '01', '30'] }, 'cats').game;
  assert.deepEqual([wax.s.goal.have, wax.s.goal.cells], [2, ['01']], 'a letter that stays, charged, clears its cell too');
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

  const bee = one({ type: 'spell', word: 'bee' }, 'cable').game;
  assert.deepEqual(bee.s.goal.got, [true, true, false]);
  const fee = one({ type: 'spell', word: 'bee' }, 'feed');
  assert.deepEqual(fee.game.s.goal.got, [false, true, true]);
  assert.equal(wins(one({ type: 'spell', word: 'bee' }, 'beet').events), 1);

  const hold = level([], { goal: { type: 'hold', need: 6 }, columns: row('cat') });
  assert.equal(wins(run(hold, 5.8)), 0);
  assert.equal(wins(run(hold, 0.4)), 1);
  for (const goal of [{ type: 'long', need: 3, size: 6 }, { type: 'score', need: 12000 }, { type: 'babies', need: 1 }]) assert.ok(!goalText(goal).includes('undefined'));
  assert.equal(goalText({ type: 'babies', need: 1 }), 'Bring down 1 baby bee');
  assert.equal(goalText({ type: 'score', need: 12000 }), 'Score 12,000 points');
});

test('the word that the bees point out helps with the goal', () => {
  const pointedOut = (goal, columns) => {
    const game = level([], { goal, columns });
    const words = Array.from({ length: 30 }, () => game.preview(game.hint()).text);
    return [...new Set(words)].sort().join(' ');
  };
  const two = [...row('catx'), ...row('dog')];
  assert.equal(pointedOut({ type: 'words', need: 9 }, two), 'cat dog god');
  assert.equal(pointedOut({ type: 'spell', word: 'dig' }, two), 'dog god');
  assert.equal(pointedOut({ type: 'wax', cells: ['00', '10', '40', '27'] }, two), 'cat');
  assert.equal(pointedOut({ type: 'score', need: 9000 }, [...row('catx'), ...row('zoo')]), 'zoo');
  assert.equal(pointedOut({ type: 'babies', need: 9 }, [...row('catx'), ['d', ['', { what: 'baby' }]], ['o'], ['g']]), 'dog god');
  assert.equal(pointedOut({ type: 'powers', need: 9 }, row('cats')), 'cats');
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

test('a challenge is always possible, but never what most words would do', () => {
  const seen = new Set();
  const perKind = {};
  for (let seed = 1; seed <= 120; seed++) {
    const stage = seed % 3 ? levelLike([], { n: 1 + (seed * 7) % 150 }) : null;
    const game = Game.create(ALL, { seed, stage, tuning: TUNING });
    run(game, 5 + (seed % 9));
    game.oneOf(game.tiles()).tile.power = 'bomb';
    game.s.longest = 'cats';
    game.s.ask = null;
    game.s.asked = [];
    const ask = pickChallenge(game);
    if (!ask) continue;
    game.s.ask = ask;
    seen.add(ask.kind);
    perKind[ask.kind] = (perKind[ask.kind] ?? 0) + 1;
    assert.ok(ask.text.length <= 30, ask.text);
    assert.ok(ask.left === ask.time && ask.time >= 40);
    if (ask.kind === 'quick') continue;
    const words = game.words({ max: 9 });
    const fit = words.filter(({ path }) => isMet(ask, game.preview(path), game));
    assert.ok(fit.length, `nothing on the board does "${ask.text}"`);
    assert.ok(fit.length < words.length * 0.5, `"${ask.text}": ${fit.length} of ${words.length}`);
  }
  assert.ok(seen.size >= kinds.length - 2, `only ${[...seen]}`);
  assert.ok(Math.max(...Object.values(perKind)) < 40, JSON.stringify(perKind));
});

test('nobody has to be quick where short words do not count', () => {
  const kindsWith = (perk) => {
    const game = level([perk], { columns: Array.from({ length: COLS }, () => ['s', 'a', 't', 'e', 'r']) });
    return new Set(Array.from({ length: 90 }, () => pickChallenge(game)?.kind));
  };
  assert.ok(kindsWith('slow').has('quick'));
  for (const perk of ['four', 'five', 'even', 'odd', 'must:e', 'backwards', 'turns']) assert.ok(!kindsWith(perk).has('quick'), perk);
});

test('doing a challenge blows up most of the hive and earns a star', () => {
  const columns = Array.from({ length: COLS }, () => ['x', 'x', 'x', 'x', 'x', 'x']);
  [columns[0][0], columns[1][0], columns[2][0]] = ['c', 'a', 't'];
  columns[6][5] = ['', { what: 'baby' }];
  const game = level([], { columns });
  game.s.ask = { kind: 'ends', letter: 't', text: '', left: 30, time: 45 };
  const path = ids(game, flat(3));
  assert.equal(game.preview(path).met, true);
  const before = game.count;
  const result = game.submit(path);
  assert.ok(result.boom);
  assert.ok(result.gone.length > before * 0.6 && result.gone.length < before * 0.75, `${result.gone.length} of ${before}`);
  assert.equal(game.s.stars, 1);
  assert.equal(game.s.ask, null);
  assert.equal(game.tiles().filter(({ tile }) => tile.what === 'baby').length, 1);
  const delays = result.gone.filter(({ cause }) => cause === 'boom').map(({ delay }) => delay);
  assert.ok(Math.min(...delays) > 0.3, 'the word goes first');

  const wrong = level([], { columns: row('tea') });
  wrong.s.ask = { kind: 'ends', letter: 't', text: '', left: 30, time: 45 };
  assert.equal(wrong.submit(ids(wrong, flat(3))).boom, null);
  assert.ok(wrong.s.ask);
});

test('challenges come one after another, and wait while a word is being spelled', () => {
  const game = level([], { pace: 3, tuning: TUNING });
  const first = run(game, 9).filter(({ type }) => type === 'ask');
  assert.equal(first.length, 1);
  const path = [...game.s.columns[0]].slice(0, 2).map(({ id }) => id);
  const held = run(game, game.s.ask.time + 5, { path });
  assert.equal(held.filter(({ type }) => type === 'expired').length, 0);
  const next = run(game, 12);
  assert.deepEqual(next.map(({ type }) => type).filter((type) => ['expired', 'ask'].includes(type)), ['expired', 'ask']);
  assert.notEqual(game.s.asked.at(-1), game.s.asked.at(-2));
});

test('the next challenge comes soon while it still gives a star', () => {
  const wait = (stars, stage = level([], { columns: row('cat'), tuning: { ...QUIET, askFirst: 1 } })) => {
    stage.s.stars = stars;
    stage.s.ask = { kind: 'ends', letter: 't', text: '', left: 30, time: 45 };
    assert.ok(stage.submit(ids(stage, flat(3))).boom);
    return stage.s.askIn;
  };
  assert.deepEqual([wait(0), wait(1), wait(2)], [TUNING.askSoon, TUNING.askNext, TUNING.askNext]);
  const endless = Game.create(ALL, { tuning: QUIET });
  endless.s.columns = level([], { columns: row('cat') }).s.columns;
  assert.equal(wait(0, endless), TUNING.askNext);
});

test('a challenge for points counts what the word sets off', () => {
  const columns = () => [['c', 'x', 'x'], [['a', { power: 'bomb' }], 'x', 'x'], ['t', 'x', 'x']];
  const points = level([], { columns: columns() });
  const shown = points.submit(ids(points, flat(3))).points;
  for (const [n, boom] of [[shown, true], [shown + 1, false]]) {
    const game = level([], { columns: columns() });
    game.s.ask = { kind: 'points', n, text: '', left: 30, time: 45 };
    assert.equal(Boolean(game.submit(ids(game, flat(3))).boom), boom, `${n} points`);
  }
});

test('a challenge to set off a power counts one that another blast sets off', () => {
  const column = ['x', 'x', 'x'];
  for (const [power, boom] of [['bomb', true], ['bolt', true], ['honey', false]]) {
    const game = level([], { columns: [['c', 'x', 'x'], ['a', 'x', 'x'], [['t', { power: 'bolt' }], 'x', ['x', { power: 'bomb' }]], column, column] });
    game.s.ask = { kind: 'power', power, text: '', left: 30, time: 45 };
    assert.equal(Boolean(game.submit(ids(game, flat(3))).boom), boom, power);
  }
});

test('the golden letter is replaced when it goes, and only used up in a word', () => {
  const game = level([], { columns: row('cats') });
  const { id } = game.tileAt(3, 0);
  game.s.ask = { kind: 'gold', id, text: '', left: 30, time: 45 };
  game.tileAt(3, 0).gold = true;
  assert.equal(game.preview(ids(game, flat(3))).met, false);
  assert.equal(game.preview(ids(game, flat(4))).met, true);
  game.s.columns[3] = [];
  run(game, 0.1);
  assert.equal(game.tiles().filter(({ tile }) => tile.gold).length, 1);
});

test('three quick words in a row', () => {
  const go = (wait) => {
    const game = level([], { columns: [['c', 'c', 'c'], ['a', 'a', 'a'], ['t', 't', 't']] });
    game.s.ask = { kind: 'quick', n: 3, seconds: 12, since: 0, text: '', left: 45, time: 45 };
    return [0, 1, 2].map(() => {
      const { boom } = game.submit(ids(game, flat(3)));
      run(game, wait);
      return Boolean(boom);
    });
  };
  assert.deepEqual(go(3), [false, false, true]);
  assert.deepEqual(go(8), [false, false, false]);
});

test('topics hold only words from our list, and enough of them', () => {
  for (const [name, { ask, words }] of Object.entries(TOPICS)) {
    assert.ok(ask.length <= 26 && words.size > 100, name);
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
    const { goal, perks, pace } = stage;
    const what = `level ${n}: ${goal.type} ${perks}`;
    perks.forEach((perk, i) => {
      used.add(perk.split(':')[0]);
      assert.ok(perks.every((other, k) => k === i || goTogether(perk, other)), what);
    });
    assert.ok(perks.length <= 4 && (n === 1 || perks.length), what);
    assert.ok(goal.type in GOALS && (goal.need > 0 || goal.word || goal.cells.length >= 5), what);
    assert.ok(pace >= 0.45 && pace <= 3.3, `${what}: ${pace}`);
    if (perks.includes('turns')) assert.ok(stage.perWord >= 2 && stage.perWord <= 8, what);
    if (perks.includes('sunset')) assert.ok(stage.sun >= 45, `${what}: ${stage.sun}`);
    assert.notEqual(`${goal.type} ${perks}`, before, what);
    before = `${goal.type} ${perks}`;

    const game = Game.create(ALL, { seed: n, stage });
    const { missing, only, min, powers } = game.rules;
    if (goal.type === 'spell') assert.ok([...goal.word].every((ch) => !missing.includes(ch) && (!only || only.includes(ch))), what);
    if (goal.type === 'long') assert.ok(goal.size > min || n < 10, what);
    if (goal.type === 'powers') assert.ok(powers, what);
    if (goal.type === 'hold') assert.ok(!perks.includes('turns'), what);
    run(game, 6);
    assert.ok(game.words({ limit: 3 }).length || game.count < 20, `${what}: nothing to spell`);
    assert.ok(Game.restore(ALL, JSON.parse(JSON.stringify(game.s))), `${what}: cannot be saved`);
  }
  assert.deepEqual(Object.keys(PERKS).filter((id) => !used.has(id)), [], 'every perk is on the map');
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
    { type: 'words', need: 20 }, { type: 'long', need: 5, size: 5 }, { type: 'score', need: 5000 }, { type: 'spell', word: 'stinger' },
    { type: 'powers', need: 6 }, { type: 'wax', cells: ['10', '21', '32', '51'] }, { type: 'babies', need: 3 }, { type: 'hold', need: 90 },
  ];
  for (let round = 0; round < 64; round++) {
    const perks = [Object.keys(PERKS)[round]];
    for (let i = 0; i < 9 && perks.length < 4; i++) {
      const other = one(Object.keys(PERKS));
      if (perks.every((perk) => goTogether(perk, other))) perks.push(other);
    }
    const lettered = perks.map((perk) => (PERKS[perk].letters ? `${perk}:${one([...PERKS[perk].letters])}` : perk));
    const what = `${one(goals).type} ${lettered}`;
    let game = Game.create(ALL, { seed: round, stage: levelLike(lettered, { goal: goals[round % goals.length], pace: 0.8 + random(), n: 1 + round * 2 }) });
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
        if (result.ok) assert.equal(game.count, before - result.gone.length, what);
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
