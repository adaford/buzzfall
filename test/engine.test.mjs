import test from 'node:test';
import assert from 'node:assert/strict';
import { Lexicon, findWords } from '../js/lexicon.js';
import { VALUES } from '../js/letters.js';
import { Game, GIFTS, TUNING, powerFor } from '../js/engine.js';
import { COLS, ROWS, CELLS, around, dropHeight, lines, touching } from '../js/hex.js';
import { RULES } from '../js/perks.js';

const SMALL = new Lexicon([
  'ant', 'cat', 'cats', 'eat', 'heart', 'hearts', 'honey', 'quit', 'quite', 'quiz', 'rat',
  'rate', 'rates', 'sat', 'scat', 'stat', 'stinger', 'stingers', 'tea', 'teas', 'zap',
].join('\n'));

// Boards for testing words: no bee, challenge or shuffle comes unless a test
// sends for one.
const QUIET = { ...TUNING, lowTiles: 0, bareTiles: 0, hurry: 1e9, pace: [1e9], askFirst: 1e9, stuck: 1e9 };

/** A quiet game with this board. Columns are written bottom letter first. */
function board(columns, lexicon = SMALL, tuning = QUIET) {
  const game = Game.create(lexicon, { seed: 7, tuning });
  game.s.columns = Array.from({ length: COLS }, (_, col) => (columns[col] || []).map((entry, row) => {
    const [ch, power = null] = Array.isArray(entry) ? entry : [entry];
    return { id: game.s.nextId++, ch, power, y: row, vy: 0, hold: 0 };
  }));
  game.s.bees = [];
  game.s.spawnIn = 1e9;
  return game;
}

const ids = (game, cells) => cells.map(([col, row]) => game.tileAt(col, row).id);
const letters = (game) => game.s.columns.map((column) => column.map((t) => t.ch).join(''));
const settle = (game, seconds = 2) => { for (let t = 0; t < seconds; t += 1 / 60) game.update(1 / 60); };

// ------------------------------------------------------------------ lexicon

test('the dictionary accepts whole words only', () => {
  for (const word of ['ant', 'cats', 'stingers', 'zap']) assert.ok(SMALL.has(word), word);
  for (const word of ['', 'an', 'ca', 'catsx', 'sting', 'zzz', 'aaa', 'zapp']) assert.ok(!SMALL.has(word), word);
});

test('wild tiles match any letter, and qu counts as two', () => {
  assert.equal(SMALL.match(['c', null, 't']), 'cat');
  assert.ok(['cat', 'eat', 'rat', 'sat'].includes(SMALL.match([null, 'a', 't'])));
  assert.equal(SMALL.match([null, null, null, null, 'y']), 'honey');
  assert.equal(SMALL.match(['qu', 'i', null]), 'quit');
  assert.equal(SMALL.match(['z', null, 'z']), null);
  assert.equal(SMALL.match([]), null);
});

test('Windows line endings and a missing final newline do no harm', () => {
  const lexicon = new Lexicon('bee\r\nhive\r\nwax');
  assert.equal(lexicon.size, 3);
  assert.ok(lexicon.has('bee') && lexicon.has('hive') && lexicon.has('wax'));
});

test('a starred word counts but is never suggested', () => {
  const lexicon = new Lexicon('dip\nmap\nmapped*\nnip*\n');
  assert.ok(lexicon.has('nip') && lexicon.has('mapped') && lexicon.has('dip'));
  assert.ok(lexicon.suggests('dip') && lexicon.suggests('map'));
  assert.ok(!lexicon.suggests('nip') && !lexicon.suggests('mapped') && !lexicon.suggests('mapp'));
  assert.equal(lexicon.match(['n', 'i', 'p']), 'nip');
  assert.equal(lexicon.match([null, 'i', 'p']), 'dip', 'a wild tile prefers an everyday word');
  assert.equal(lexicon.match(['n', null, 'p']), 'nip', 'but takes the other kind when it must');
});

// ----------------------------------------------------------------- geometry

const centre = (col, row) => ({ x: col * Math.sqrt(3) / 2, y: row + (col % 2 === 0 ? 0.5 : 0) });
const everyCell = [];
for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) everyCell.push([col, row]);

test('neighbours are exactly the cells one hexagon away', () => {
  for (const [col, row] of everyCell) {
    const here = centre(col, row);
    const expected = everyCell.filter(([c, r]) => {
      const there = centre(c, r);
      return Math.abs(Math.hypot(here.x - there.x, here.y - there.y) - 1) < 1e-9;
    }).map(String).sort();
    assert.deepEqual(around(col, row).map(String).sort(), expected, `${col},${row}`);
    for (const [c, r] of around(col, row)) assert.ok(touching({ col: c, row: r }, { col, row }));
  }
});

test('lightning lines are exactly the three straight lines through a cell', () => {
  for (const [col, row] of everyCell) {
    const here = centre(col, row);
    const expected = everyCell.filter(([c, r]) => {
      if (c === col && r === row) return false;
      const there = centre(c, r);
      const angle = Math.atan2(there.y - here.y, there.x - here.x) / (Math.PI / 6);
      return Math.abs(angle - Math.round(angle)) < 1e-9 && Math.round(angle) % 2 !== 0;
    }).map(String).sort();
    assert.deepEqual(lines(col, row).map((cell) => String([cell.col, cell.row])).sort(), expected, `${col},${row}`);
  }
});

// -------------------------------------------------------------------- words

test('a word clears its letters and the ones above fall', () => {
  const game = board([['c', 'x'], ['a', 'a'], ['t', 'z']]);
  const result = game.submit(ids(game, [[0, 0], [1, 1], [2, 0]]));
  assert.equal(result.ok, true);
  assert.equal(result.text, 'cat');
  assert.equal(result.power, null);
  assert.equal(result.points, 10 * (VALUES.c + VALUES.a + VALUES.t));
  settle(game);
  assert.deepEqual(letters(game).slice(0, 3), ['x', 'a', 'z']);
  game.s.columns.flat().forEach((tile) => assert.ok(Number.isInteger(tile.y)));
});

test('nothing changes for a word that is short, unknown, broken or repeats a tile', () => {
  const game = board([['c', 't'], ['a'], ['t'], ['s']]);
  const before = JSON.stringify(game.s);
  const [c, topT] = ids(game, [[0, 0], [0, 1]]);
  const [a] = ids(game, [[1, 0]]);
  const [t] = ids(game, [[2, 0]]);
  const [s] = ids(game, [[3, 0]]);
  for (const path of [[], [c], [c, a], [t, a, c], [c, t, a], [c, a, a], [s, t, a, t], [c, a, s], [c, a, 999999]]) {
    assert.equal(game.submit(path).ok, false, String(path));
  }
  assert.equal(JSON.stringify(game.s), before);
  assert.ok(game.submit([c, a, t]).ok);
  assert.ok(topT);
});

test('each letter has to touch the one before it, not just any of the word', () => {
  // The s touches the c, but not the t.
  const game = board([[], ['s'], ['c'], ['a', 't']]);
  const path = ids(game, [[2, 0], [3, 0], [3, 1], [1, 0]]);
  assert.equal(touching({ col: 1, row: 0 }, { col: 2, row: 0 }), true);
  assert.equal(touching({ col: 1, row: 0 }, { col: 3, row: 1 }), false);
  assert.deepEqual([game.preview(path).ok, game.preview(path).text], [false, 'cats']);
  assert.ok(!game.words().some(({ word }) => word === 'cats'), 'nor is it ever suggested');
  assert.ok(game.submit(path.slice(0, 3)).ok, 'cat is fine');
});

const along = (n) => Array.from({ length: n }, (_, col) => [col, 0]);

test('a longer word goes, all of it, and a letter beside it gets the power', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8, 12].map((n) => powerFor(n, RULES)),
    [null, null, 'bomb', 'bolt', 'queen', 'queen', 'queen']);
  // Both o and z touch the last letter of the word, and o is the handier one.
  const game = board([['r', 'e'], ['a'], ['t'], ['e', 'z'], ['s', 'o', 'e']]);
  const [heir] = ids(game, [[4, 1]]);
  const result = game.submit(ids(game, along(5)));
  assert.deepEqual([result.power, result.charged, result.gone.length], ['bomb', heir, 5]);
  settle(game);
  assert.deepEqual(letters(game), ['e', '', '', 'z', 'oe', '', '']);
  assert.deepEqual(game.tiles().filter(({ tile }) => tile.power).map(({ tile }) => tile.id), [heir]);
  assert.equal(game.tileAt(4, 0).power, 'bomb');
  assert.equal(game.s.made.bomb, 1);
});

test('the power goes to a plain letter that has landed, near or far', () => {
  const special = [['o', 'bolt'], ['o', 'queen'], '*'];
  const game = board([['r'], ['a'], ['t', special[0]], ['e', special[1], special[2]], ['s', 'x', 'e'], ['u'], ['i']]);
  Object.assign(game.tileAt(4, 1), { what: 'rock', ch: '' });
  game.tileAt(4, 2).gold = true;
  game.tileAt(5, 0).y = 3; // still falling
  const result = game.submit(ids(game, along(5)));
  assert.equal(game.find(result.charged).tile.ch, 'i');
  assert.equal(game.find(result.charged).tile.power, 'bomb');
});

test('with no letter left to get it, the next bee brings the power', () => {
  const game = board([['r'], ['a'], ['t'], ['e'], ['s']]);
  const result = game.submit(ids(game, along(5)));
  assert.deepEqual([result.power, result.charged, game.count], ['bomb', null, 0]);
  assert.equal(game.s.made.bomb, 1);
  game.events = [];
  settle(game, 4);
  assert.deepEqual(game.events.filter(({ type }) => type === 'drop').map(({ power }) => power), ['bomb']);
});

test('qu is one tile and two letters', () => {
  const game = board([['qu'], ['i'], ['t'], ['e']]);
  const result = game.submit(ids(game, along(4)));
  assert.equal(result.text, 'quite');
  assert.equal(result.length, 5);
  assert.equal(result.power, 'bomb');
  assert.equal(result.points, 10 * (VALUES.qu + VALUES.i + VALUES.t + VALUES.e) * 3);
});

test('a word of four letters makes no power letter, and a power letter in it adds nothing to its points', () => {
  for (const power of [null, 'bomb', 'bolt', 'queen']) {
    const game = board([['c'], [['a', power]], ['t'], ['s']]);
    const path = ids(game, along(4));
    const worth = 10 * (VALUES.c + VALUES.a + VALUES.t + VALUES.s) * 2;
    assert.deepEqual([game.preview(path).points, game.preview(path).power], [worth, null]);
    const { points, charged } = game.submit(path);
    assert.deepEqual([points, charged, game.s.gifts], [worth, null, []], String(power));
  }
});

test('a bomb pops the letters around it and scores them', () => {
  const game = board([['x', 'x', 'x'], ['c', 'a', 'x', 'j'], ['x', ['t', 'bomb'], 'x', 'k'], ['x', 'x', 'x', 'x'], ['v']]);
  // c(1,0) a(1,1) t(2,1): the bomb at (2,1) touches (2,2) (2,0) (1,2) (1,1) (3,2) (3,1)
  const result = game.submit(ids(game, [[1, 0], [1, 1], [2, 1]]));
  assert.equal(result.text, 'cat');
  assert.equal(result.extra, 5);
  assert.equal(result.points, 50 + 5 * TUNING.blastPoints);
  settle(game);
  assert.deepEqual(letters(game).slice(0, 5), ['xxx', 'j', 'k', 'xx', 'v']);
});

test('lightning clears its column and both diagonals', () => {
  const full = Array.from({ length: COLS }, () => Array(ROWS).fill('x'));
  full[2][3] = 'c';
  full[3][3] = ['a', 'bolt'];
  full[4][3] = 't';
  const game = board(full);
  const result = game.submit(ids(game, [[2, 3], [3, 3], [4, 3]]));
  assert.equal(result.ok, true);
  const zapped = new Set(lines(3, 3).map(({ col, row }) => `${col},${row}`));
  for (const key of ['2,3', '4,3']) zapped.delete(key);
  assert.equal(result.extra, zapped.size);
  assert.equal(game.s.columns[3].length, 0);
});

test('one blast sets off another', () => {
  const game = board([['c'], [['a', 'bomb']], ['t', ['x', 'bomb'], 'z'], ['x', 'x', 'x'], []]);
  // The bomb at (1,0) touches (2,0) and (0,0) only, so reach the second through (1,1).
  game.s.columns[1].push({ id: game.s.nextId++, ch: 'x', power: 'bomb', y: 1, vy: 0, hold: 0 });
  game.s.columns[1].push({ id: game.s.nextId++, ch: 'x', power: null, y: 2, vy: 0, hold: 0 });
  const result = game.submit(ids(game, [[0, 0], [1, 0], [2, 0]]));
  // (1,0) pops (1,1), which pops (1,2) and the bomb at (2,1), which pops (2,2), (3,1), (3,2).
  assert.equal(result.extra, 6);
  assert.equal(result.points, 50 + 6 * TUNING.blastPoints);
  settle(game);
  assert.deepEqual(letters(game).slice(0, 4), ['', '', '', 'x']);
});

test('the queen is wild and clears the hive', () => {
  const full = Array.from({ length: COLS }, () => ['x', 'x', 'x']);
  full[0][0] = 'c';
  full[1][0] = ['v', 'queen'];
  full[2][0] = 't';
  const game = board(full);
  const path = ids(game, [[0, 0], [1, 0], [2, 0]]);
  assert.equal(game.preview(path).text, 'cat');
  const result = game.submit(path);
  assert.equal(result.extra, COLS * 3 - 3);
  assert.equal(game.count, 0);
});

test('the letter with the new power is not taken by a blast from its own word', () => {
  const game = board([['r'], ['a', 'x'], ['t', 'x'], ['e', 'x'], [['s', 'bomb'], 'x'], ['i']]);
  const result = game.submit(ids(game, along(5)));
  assert.equal(result.text, 'rates');
  settle(game);
  assert.deepEqual(letters(game).slice(0, 6), ['', 'x', 'x', '', '', ''], 'the bomb took the three beside it');
  assert.deepEqual([game.tileAt(2, 0).id, game.tileAt(2, 0).power], [result.charged, 'bomb']);
});

// ------------------------------------------------------------------- levels

test('levels rise with letters spelled, not letters blasted', () => {
  const game = board([['c'], [['a', 'queen']], ['t', 'x', 'x', 'x', 'x', 'x', 'x', 'x'], Array(ROWS).fill('x')]);
  game.s.cleared = game.goal - 4;
  game.submit(ids(game, [[0, 0], [1, 0], [2, 0]]));
  assert.equal(game.s.level, 1);
  game.s.columns = board([['c'], ['a'], ['t']]).s.columns;
  assert.equal(game.submit(ids(game, [[0, 0], [1, 0], [2, 0]])).levels, 1);
  assert.equal(game.s.level, 2);
  assert.equal(game.s.cleared, 2);
});

test('each new level sends a bee with a power letter, one kind after another', () => {
  // With few letters left the other bees rush, and on a quiet board none would
  // come at all. The gift comes at once either way and takes its time, so you
  // can see what it is.
  for (const tuning of [TUNING, QUIET]) {
    const got = [];
    for (let level = 1; level <= 6; level++) {
      const game = board([['c', 'c'], ['a', 'a'], ['t', 't']], SMALL, { ...tuning, goal: () => 3 });
      game.s.level = level;
      game.s.spawnIn = 3;
      assert.equal(game.submit(ids(game, [[0, 0], [1, 0], [2, 0]])).levels, 1);
      // It must come out the same after a saved game is picked up again.
      game.s = Game.restore(SMALL, JSON.parse(JSON.stringify(game.s))).s;
      const gifts = [];
      for (let t = 0; t < 4; t += 1 / 60) {
        game.events = [];
        game.update(1 / 60);
        for (const event of game.events) if (event.type === 'drop' && event.power) gifts.push({ ...event, t });
      }
      assert.equal(gifts.length, 1);
      const [{ id, power, t }] = gifts;
      assert.ok(t > 1.7 && t < 2.3, `let go after ${t.toFixed(2)} seconds`);
      assert.equal(game.find(id).tile.power, power);
      got.push(power);
    }
    assert.deepEqual(got, ['bomb', 'bolt', 'bomb', 'queen', 'bomb', 'bolt']);
  }
});

test('every level is at least as fast as the one before', () => {
  const game = Game.create(SMALL);
  let last = Infinity;
  for (let level = 1; level <= 60; level++) {
    game.s.level = level;
    assert.ok(game.pace <= last && game.pace >= TUNING.fastest, `level ${level}`);
    last = game.pace;
  }
  assert.equal(last, TUNING.fastest);
});

// ------------------------------------------------------------------ falling

test('bees keep dropping letters, and a full hive ends the game after the countdown', () => {
  const game = Game.create(SMALL, { seed: 3 });
  const seen = new Set();
  let fullAt = null;
  let overAt = null;
  for (let t = 0; t < 400 && overAt === null; t += 1 / 60) {
    game.update(1 / 60);
    for (const event of game.events) seen.add(event.type);
    if (game.events.some((e) => e.type === 'full')) fullAt = t;
    if (game.s.over) overAt = t;
    game.events.length = 0;
    assert.ok(game.s.columns.every((column) => column.length <= ROWS));
  }
  assert.ok(['bee', 'drop', 'land', 'full', 'over'].every((type) => seen.has(type)), [...seen].join());
  assert.equal(game.count, CELLS);
  assert.ok(Math.abs(overAt - fullAt - RULES.grace) < 0.1, `${overAt - fullAt}`);
});

test('a word made during the countdown saves the game', () => {
  const full = Array.from({ length: COLS }, () => Array(ROWS).fill('x'));
  [full[0][0], full[1][0], full[2][0]] = ['c', 'a', 't'];
  const game = board(full);
  game.s.spawnIn = 0;
  settle(game, 6);
  assert.equal(game.s.full, true);
  const left = game.s.grace;
  assert.ok(left < RULES.grace);
  assert.ok(game.submit(ids(game, [[0, 0], [1, 0], [2, 0]])).ok);
  settle(game, 1);
  assert.equal(game.s.full, false);
  assert.equal(game.s.over, false);
  assert.ok(game.s.grace > left);
  assert.ok(game.s.grace < left + 2 * TUNING.graceRefill, 'the time used comes back slowly');
});

test('bees that waited fly to the free cells before they let go', () => {
  // STAT on two tiles opens two cells. Here both are in the first column, the
  // word has started just in time, and the clock has already run out.
  const full = Array.from({ length: COLS }, () => Array(ROWS).fill('x'));
  [full[0][0], full[0][1]] = ['st', 'at'];
  const game = board(full);
  const bee = { ch: 'e', power: null, col: 3, in: 0.1, lead: 1, side: 1, waiting: false };
  game.s.bees = [{ ...bee, id: 900, col: 0 }, { ...bee, id: 901 }];
  settle(game, 0.5);
  assert.ok(game.s.full && game.s.bees.every(({ waiting }) => waiting));
  game.s.grace = -0.3;
  assert.ok(game.submit(ids(game, [[0, 0], [0, 1]])).ok);
  const drops = [];
  for (let t = 0; t < 0.65; t += 1 / 60) {
    game.events = [];
    game.update(1 / 60);
    assert.deepEqual([game.s.over, game.s.full], [false, false]);
    for (const { type, id } of game.events) if (type === 'drop') drops.push({ t, from: game.find(id).tile.y });
  }
  assert.equal(game.count, CELLS);
  assert.deepEqual(drops.map(({ from }) => from), [dropHeight(0), dropHeight(0)], 'each from under its bee');
  assert.ok(drops[0].t > 0.25 && drops[1].t > drops[0].t + 0.2, 'one after the other');
});

test('the last free cell is kept for the bee that set off for it first', () => {
  const full = Array.from({ length: COLS }, () => Array(ROWS).fill('x'));
  full[3].pop();
  const game = board(full);
  const bee = { ch: 'e', col: 3, lead: 1.8, side: 1, waiting: false };
  game.s.bees = [{ ...bee, id: 900, power: 'queen', in: 1 }, { ...bee, id: 901, power: null, in: 0.3 }];
  settle(game, 0.6);
  assert.deepEqual([game.count, game.s.full], [CELLS - 1, true], 'the faster one waits');
  settle(game, 0.6);
  assert.deepEqual([game.count, game.s.full], [CELLS, true]);
  assert.equal(game.tileAt(3, ROWS - 1).power, 'queen');
});

test('at any speed, one short word during the countdown is enough', () => {
  for (const level of [1, 8, 16, 30]) {
    for (const [word, cells] of [['cat', ['c', 'a', 't']], ['quit', ['qu', 'i', 't']]]) {
      const full = Array.from({ length: COLS }, () => Array(ROWS).fill('x'));
      cells.forEach((ch, col) => { full[col][0] = ch; });
      full[6].pop();
      const game = board(full, SMALL, TUNING);
      Object.assign(game.s, { level, spawnIn: 0 });
      while (!game.s.full) game.update(1 / 60);
      settle(game, 2);
      assert.ok(game.submit(ids(game, cells.map((_, col) => [col, 0]))).ok, word);
      game.events.length = 0;
      settle(game, 1);
      assert.ok(game.events.some(({ type }) => type === 'freed'), `${word} at level ${level}`);
    }
  }
});

test('a countdown that runs out mid-word waits for the finger, but not for ever', () => {
  const full = () => {
    const game = board(Array.from({ length: COLS }, () => Array(ROWS).fill('x')));
    game.s.spawnIn = 0;
    game.s.grace = 0.5;
    return game;
  };
  const waits = (path) => {
    const game = full();
    let t = 0;
    while (!game.s.over && t < 60) { game.update(1 / 60, { path }); t += 1 / 60; }
    return t;
  };
  const extra = waits([1, 2]) - waits([]);
  assert.ok(extra > 1.9 && extra < 2.1, `${extra}`);
});

test('letters go to the lowest columns, so the hive fills evenly', () => {
  const game = board([Array(6).fill('x'), [], ['x'], [], Array(4).fill('x')], SMALL, { ...TUNING, pace: [0.3] });
  game.s.spawnIn = 0;
  let uneven = 0;
  while (game.count < CELLS && !game.s.over) {
    const before = game.s.columns.map((column) => column.length);
    game.update(1 / 60);
    game.s.columns.forEach((column, col) => {
      // Bees choose as they set off, so allow for the letters still on their way.
      if (column.length > before[col] && before[col] > Math.min(...before) + 1) uneven++;
    });
  }
  assert.equal(game.count, CELLS);
  assert.equal(uneven, 0);
});

test('a nearly empty hive refills quickly', () => {
  const game = board([['c'], ['a'], ['t']], SMALL, TUNING); // a word to find, so that is not why they hurry
  game.s.spawnIn = 3;
  let t = 0;
  while (game.count < TUNING.lowTiles - 2 && t < 30) { game.update(1 / 60); t += 1 / 60; }
  assert.ok(t < 8, `took ${t.toFixed(1)} seconds`);
});

test('the bees also hurry when there is no word to find', () => {
  const letters = (first) => {
    const game = board(Array.from({ length: COLS }, (_, col) => [first[col] ?? 'x', 'x', 'x', 'x']), SMALL, TUNING);
    game.s.spawnIn = 3;
    for (let i = 0; i < 60 * 3; i++) game.update(1 / 60);
    return game.count;
  };
  const before = COLS * 4;
  assert.equal(letters('cat'), before);
  assert.ok(letters('') >= before + 4, `${letters('')}`);
});

// ------------------------------------------------------------------- saving

test('a saved game carries on exactly where it stopped', () => {
  const run = (game, seconds) => { for (let i = 0; i < seconds * 60; i++) game.update(1 / 60); };
  const first = Game.create(SMALL, { seed: 11 });
  run(first, 9.3);
  const copy = Game.restore(SMALL, JSON.parse(JSON.stringify(first.s)));
  run(first, 20);
  run(copy, 20);
  assert.deepEqual(copy.s, first.s);
});

test('a game saved by an older version still opens and plays on', () => {
  const old = JSON.parse(JSON.stringify(Game.create(SMALL, { seed: 3 }).s));
  old.v = 1; // a new number would throw away every game in progress
  delete old.gifts; // came later, as did the power a bee may carry
  delete old.asks; // there was one at most, with its text
  old.ask = { kind: 'ends', letter: 't', text: 'End a word with T', left: 30, time: 45 };
  old.bees = [{ id: 900, ch: 'e', col: 2, in: 0.4, lead: 1, side: 1, waiting: false }];
  const game = Game.restore(SMALL, old);
  settle(game, 5);
  assert.equal(game.find(game.s.columns[2][3].id).tile.power, null);
  assert.deepEqual(game.s.gifts, []);
  assert.deepEqual(game.s.asks.map(({ kind, need, have }) => [kind, need, have]), [['ends', 1, 0]]);
  assert.equal(game.s.ask, undefined);
});

test('a game from when four letters made a honey letter goes on with plain letters', () => {
  const old = JSON.parse(JSON.stringify(board([[['c', 'honey'], ['x', 'bomb']], ['a'], [['t', 'honey']]]).s));
  const offer = { need: 1, have: 0, left: 30, time: 45 };
  Object.assign(old, {
    made: { honey: 3, bomb: 1, bolt: 0, queen: 0 },
    gifts: ['honey', 'queen'],
    bees: [{ id: 900, ch: 'e', power: 'honey', col: 5, in: 9, lead: 9, side: 1, waiting: false }],
    asks: [{ kind: 'power', power: 'honey', ...offer }],
  });
  const game = Game.restore(SMALL, old);
  assert.deepEqual(game.tiles().map(({ tile }) => tile.power), [null, 'bomb', null, null]);
  assert.deepEqual([game.s.bees[0].power, game.s.gifts, game.s.asks, game.s.made], [null, ['queen'], [], { bomb: 1, bolt: 0, queen: 0 }]);
  assert.ok(!JSON.stringify(game.s).includes('honey'));
  assert.equal(game.submit(ids(game, along(3))).points, 50);
  const asks = [{ kind: 'points', n: 200, ...offer }];
  assert.deepEqual(Game.restore(SMALL, { ...old, asks }).s.asks, asks, 'any other challenge stays');
  // An old copy of the game went on with a new one: its gift came without being counted.
  const back = Game.restore(SMALL, { ...old, made: { bomb: 1, bolt: 0, queen: 0 } });
  assert.ok(back && !JSON.stringify(back.s).includes('honey'));
});

test('damaged or finished saves are refused, not crashed on', () => {
  const good = JSON.parse(JSON.stringify(Game.create(SMALL, { seed: 5 }).s));
  assert.ok(Game.restore(SMALL, structuredClone(good)));
  const ask = { kind: 'ends', letter: 't', need: 1, have: 0, left: 30, time: 45 };
  assert.ok(Game.restore(SMALL, { ...good, asks: [ask] }));
  for (const bad of [
    { ...good, asks: [{ ...ask, kind: 'dance' }] }, { ...good, asks: [{ ...ask, have: null }] }, { ...good, asks: 7 },
    null, undefined, 5, 'x', {}, [], { ...good, v: 0 }, { ...good, over: true }, { ...good, columns: [] },
    { ...good, score: 'lots' }, { ...good, level: 0 }, { ...good, bees: null }, { ...good, gifts: ['cake'] },
    { ...good, columns: good.columns.map(() => [{ id: 1, ch: '!', y: 0 }]) }, { ...good, columns: null, made: { honey: 1 } },
  ]) assert.equal(Game.restore(SMALL, bad), null, JSON.stringify(bad)?.slice(0, 60));
});

// --------------------------------------------------------------- everything

test('findWords only reports paths the rules accept', () => {
  const game = board([['c', 'e'], ['a', 'a'], ['t', 't'], ['s', 'x']]);
  const words = game.words();
  assert.ok(words.length);
  for (const { word, path } of words) {
    const { ok, text } = game.preview(path);
    assert.deepEqual([ok, text], [true, word]);
  }
  assert.ok(findWords(SMALL, []).length === 0);
});

test('hundreds of random plays never break the board', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const game = Game.create(SMALL, { seed });
    let score = 0;
    for (let step = 0; step < 2500 && !game.s.over; step++) {
      game.update(1 / 30);
      game.events.length = 0;
      if (step % 7 === 0) {
        // Hand out charges so chains, wilds and big clears all get exercised.
        const tiles = game.s.columns.flat();
        const tile = tiles[Math.floor(game.random() * tiles.length)];
        if (tile) tile.power = ['bomb', 'bolt', 'queen'][Math.floor(game.random() * 3)];
      }
      if (step % 20 === 0) {
        const words = game.words({ limit: 40 });
        if (words.length) {
          const before = game.count;
          const { path } = words[Math.floor(game.random() * words.length)];
          const result = game.submit(path);
          assert.equal(result.ok, true);
          assert.equal(game.count, before - result.gone.length);
        }
      }
      const tiles = game.s.columns.flat();
      assert.equal(new Set(tiles.map((t) => t.id)).size, tiles.length);
      game.s.columns.forEach((column) => column.forEach((tile, row) => {
        assert.ok(tile.y >= row - 1e-9, 'a letter sank below its place');
        if (row) assert.ok(tile.y >= column[row - 1].y + 1 - 1e-9, 'two letters overlap');
      }));
      assert.ok(game.s.score >= score);
      score = game.s.score;
      assert.ok(Number.isFinite(game.s.grace) && game.s.spawnIn >= 0);
    }
  }
});
