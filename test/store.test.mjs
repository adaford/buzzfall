// What the phone remembers, also with the game open in two windows. Each of them
// has its own copy of the module, and they share one storage.

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const storage = new Map();
let broken = false;
const attempt = (run) => {
  if (broken) throw new Error('no storage');
  return run();
};
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => attempt(() => storage.get(key) ?? null),
    setItem: (key, value) => attempt(() => storage.set(key, String(value))),
    removeItem: (key) => attempt(() => storage.delete(key)),
  },
});

/** Which stars: the goal, the first challenge and the second. */
const [goalOnly, first, second, all] = [[true, false, false], [true, true, false], [true, false, true], [true, true, true]];

let windows = 0;
const open = () => import(`../js/store.js?window=${++windows}`);
const stored = () => JSON.parse(storage.get('buzzfall.map'));
const have = (stars) => storage.set('buzzfall.map', JSON.stringify({ v: 1, stars, seen: ['ice'], losses: { 3: 2 } }));

beforeEach(() => {
  storage.clear();
  broken = false;
});

test('the first level ever is kept', async () => {
  const phone = await open();
  assert.equal(phone.nextLevel(), 1);
  assert.equal(phone.finished(1, first), true);
  assert.deepEqual([stored().stars, stored().done], [[2], [3]]);
  assert.equal(phone.nextLevel(), 2);
});

test('playing a level again never costs stars, and clears its losses', async () => {
  have([1, 2, 3, 1]);
  const phone = await open();
  assert.equal(phone.lossesOn(3), 2);
  assert.equal(phone.finished(3, goalOnly), false);
  assert.equal(phone.finished(1, all), false);
  assert.deepEqual(stored().stars, [3, 2, 3, 1]);
  assert.equal(phone.lossesOn(3), 0);
});

test('each star is for one thing, and a missing one can be added later', async () => {
  const phone = await open();
  assert.equal(phone.knowsStars(), false);
  phone.finished(1, goalOnly);
  assert.equal(phone.knowsStars(), false);
  phone.finished(1, second);
  assert.deepEqual([phone.starsOf(1), phone.starsFor(1), phone.knowsStars()], [2, second, true]);
  phone.finished(1, first);
  assert.deepEqual([phone.starsOf(1), phone.starsFor(1)], [3, all]);
  assert.deepEqual(phone.starsFor(2), [false, false, false]);
});

test('stars from before it was kept what they were for still count', async () => {
  have([1, 2, 3]);
  const phone = await open();
  assert.deepEqual([1, 2, 3].map(phone.starsFor), [goalOnly, first, all]);
  assert.equal(phone.finished(2, goalOnly), false);
  assert.equal(phone.starsOf(2), 2);
  phone.finished(2, second);
  assert.deepEqual([stored().stars, stored().done], [[1, 3, 3], [0, 7]]);
});

test('a level that is out of reach does not count', async () => {
  have([1, 1]);
  const phone = await open();
  assert.equal(phone.finished(9, all), false);
  assert.deepEqual(phone.progress.stars, [1, 1]);
  assert.deepEqual(stored().stars, [1, 1]);
});

test('a win in a window that fell behind the other one counts', async () => {
  have([2, 2, 2, 2]);
  const behind = await open();
  const ahead = await open();
  ahead.finished(5, second);
  ahead.finished(6, goalOnly);
  ahead.met(['fast']);
  assert.equal(behind.nextLevel(), 5);
  assert.equal(behind.finished(7, all), true);
  assert.deepEqual(stored().stars, [2, 2, 2, 2, 2, 1, 3]);
  assert.deepEqual(stored().done, [0, 0, 0, 0, 5, 1, 7]);
  behind.finished(5, first);
  assert.equal(behind.starsOf(5), 3, 'one from each window');
  assert.deepEqual(stored().seen, ['ice', 'fast']);
  assert.equal(behind.nextLevel(), 8);
  assert.equal(ahead.nextLevel(), 7);
  ahead.catchUp();
  assert.equal(ahead.nextLevel(), 8);
});

test('without storage the game goes on for as long as it is open', async () => {
  broken = true;
  const phone = await open();
  phone.finished(1, all);
  phone.finished(2, goalOnly);
  phone.remember({ best: 500 });
  phone.saveGame('level', { v: 1 });
  assert.deepEqual(phone.progress.stars, [3, 1]);
  assert.equal(phone.record.best, 500);
  assert.deepEqual(phone.loadGame('level'), { v: 1 });
  phone.saveGame('level', null);
  assert.equal(phone.loadGame('level'), null);
});

test('damaged progress is put right, and what can be read is kept', async () => {
  storage.set('buzzfall.map', '{"stars":[2,"3",null,9,-4],"done":["x",null,-1,99],"seen":["ice",7],"losses":[]}');
  const phone = await open();
  assert.deepEqual(phone.progress.stars, [2, 3, 1, 3, 1]);
  assert.deepEqual(phone.progress.done, [0, 0, 0, 3]);
  assert.deepEqual(phone.progress.seen, ['ice']);
  assert.equal(phone.lossesOn(1), 0);
  for (const text of ['', 'null', '[]', '{', '7', '{"stars":4}']) {
    storage.set('buzzfall.map', text);
    assert.deepEqual((await open()).progress.stars, []);
  }
});
