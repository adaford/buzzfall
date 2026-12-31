import test from 'node:test';
import assert from 'node:assert/strict';
import { Lexicon } from '../js/lexicon.js';
import { Game } from '../js/engine.js';
import { COLS } from '../js/hex.js';
import { Drag, joins } from '../js/drag.js';

const WORDS = new Lexicon(['cart', 'cat', 'cats', 'rat', 'star', 'start'].join('\n'));

// Around the C, clockwise from the top: A, T, R, S, O, N. Each touches the C
// and its two neighbours, and nothing else in the ring.
const RING = { c: [3, 3], a: [3, 4], t: [4, 3], r: [4, 2], s: [3, 2], o: [2, 2], n: [2, 3] };

function ring(letters = {}) {
  const game = Game.create(WORDS, { seed: 1 });
  game.s.columns = Array.from({ length: COLS }, () => []);
  const id = {};
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < 5; row++) {
      const name = Object.keys(RING).find((key) => RING[key][0] === col && RING[key][1] === row);
      const tile = { id: game.s.nextId++, ch: letters[name] ?? name ?? 'x', power: null, y: row, vy: 0, hold: 0 };
      if (name) id[name] = tile.id;
      game.s.columns[col].push(tile);
    }
  }
  return { game, id };
}

/** Slide over these tiles and report the letters picked at the end. */
function slide({ game, id }, names) {
  const drag = new Drag(game);
  for (const name of names) drag.touch(id[name]);
  return game.parts(drag.path).join('');
}

test('sliding over touching letters picks them in order', () => {
  const board = ring();
  assert.equal(slide(board, 'cat'), 'cat');
  assert.ok(board.game.preview([board.id.c, board.id.a, board.id.t]).ok);
});

test('a letter that touches nothing picked is ignored', () => {
  assert.equal(slide(ring(), 'ar'), 'a');
  assert.equal(slide(ring(), 'aso'), 'a');
});

test('sliding back takes letters off one at a time', () => {
  assert.equal(slide(ring(), 'cata'), 'ca');
  assert.equal(slide(ring(), 'catac'), 'c');
  assert.equal(slide(ring(), 'catacc'), 'c');
  assert.equal(slide(ring(), 'catat'), 'cat');
});

test('a letter may touch any letter picked, not just the last', () => {
  // The S touches only the C. The finger passes over the C on its way there.
  const board = ring();
  assert.equal(slide(board, 'catcs'), 'cats');
  const path = [...'cats'].map((name) => board.id[name]);
  assert.ok(board.game.submit(path).ok);
  assert.deepEqual(joins(ring().game, path), [board.id.c, board.id.a, board.id.c]);
});

test('sliding back from such a letter goes over the one it hangs on', () => {
  assert.equal(slide(ring(), 'catcsc'), 'cat');
});

test('the way back can be the way to the other side', () => {
  // Only the C touches both the A and this T: C, A, back over C, T.
  const board = ring({ s: 't', t: 'x' });
  assert.equal(slide(board, 'cacs'), 'cat');
  assert.ok(board.game.submit([...'cas'].map((name) => board.id[name])).ok);
});

test('but a letter taken back stays off when the rest can still make a word', () => {
  // C, A, R, back to A, T is a change of mind: CAT, although CART is a word too.
  const board = ring({ a: 'a', t: 'r', c: 'c' });
  const { game, id } = board;
  const drag = new Drag(game);
  const t = game.tileAt(2, 4); // touches the A
  t.ch = 't';
  for (const tile of [id.c, id.a, id.t, id.a, t.id]) drag.touch(tile);
  assert.equal(game.parts(drag.path).join(''), 'cat');
});

test('a letter carried off after it was taken back is forgotten', () => {
  // C, A, back to C. Then a bee takes the A, and the finger goes on to the T.
  const { game, id } = ring();
  const drag = new Drag(game);
  for (const name of 'cac') drag.touch(id[name]);
  game.take(game.find(id.a), 'helper');
  assert.equal(drag.touch(id.t), 'pick');
  assert.equal(game.parts(drag.path).join(''), 'ct');
});

test('letters that lead nowhere are still picked, so a wrong word can be seen', () => {
  assert.equal(slide(ring(), 'nor'), 'no');
  assert.equal(slide(ring(), 'onat'), 'onat');
  assert.equal(slide(ring(), 'onos'), 'os');
});
