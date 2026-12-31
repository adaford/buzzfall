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
  assert.equal(phone.finished(1, 2), true);
  assert.deepEqual(stored().stars, [2]);
  assert.equal(phone.nextLevel(), 2);
});

test('playing a level again never costs stars, and clears its losses', async () => {
  have([1, 2, 3, 1]);
  const phone = await open();
  assert.equal(phone.lossesOn(3), 2);
  assert.equal(phone.finished(3, 1), false);
  assert.equal(phone.finished(1, 3), false);
  assert.deepEqual(stored().stars, [3, 2, 3, 1]);
  assert.equal(phone.lossesOn(3), 0);
});

test('a level that is out of reach does not count', async () => {
  have([1, 1]);
  const phone = await open();
  assert.equal(phone.finished(9, 3), false);
  assert.deepEqual(phone.progress.stars, [1, 1]);
  assert.deepEqual(stored().stars, [1, 1]);
});

test('a win in a window that fell behind the other one counts', async () => {
  have([2, 2, 2, 2]);
  const behind = await open();
  const ahead = await open();
  ahead.finished(5, 2);
  ahead.finished(6, 1);
  ahead.met(['fast']);
  assert.equal(behind.nextLevel(), 5);
  assert.equal(behind.finished(7, 3), true);
  assert.deepEqual(stored().stars, [2, 2, 2, 2, 2, 1, 3]);
  assert.deepEqual(stored().seen, ['ice', 'fast']);
  assert.equal(behind.nextLevel(), 8);
  assert.equal(ahead.nextLevel(), 7);
  ahead.catchUp();
  assert.equal(ahead.nextLevel(), 8);
});

test('without storage the game goes on for as long as it is open', async () => {
  broken = true;
  const phone = await open();
  phone.finished(1, 3);
  phone.finished(2, 1);
  phone.remember({ best: 500 });
  phone.saveGame('level', { v: 1 });
  assert.deepEqual(phone.progress.stars, [3, 1]);
  assert.equal(phone.record.best, 500);
  assert.deepEqual(phone.loadGame('level'), { v: 1 });
  phone.saveGame('level', null);
  assert.equal(phone.loadGame('level'), null);
});

test('damaged progress is put right, and what can be read is kept', async () => {
  storage.set('buzzfall.map', '{"stars":[2,"3",null,9,-4],"seen":["ice",7],"losses":[]}');
  const phone = await open();
  assert.deepEqual(phone.progress.stars, [2, 3, 1, 3, 1]);
  assert.deepEqual(phone.progress.seen, ['ice']);
  assert.equal(phone.lossesOn(1), 0);
  for (const text of ['', 'null', '[]', '{', '7', '{"stars":4}']) {
    storage.set('buzzfall.map', text);
    assert.deepEqual((await open()).progress.stars, []);
  }
});
