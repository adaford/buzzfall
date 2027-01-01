import test from 'node:test';
import assert from 'node:assert/strict';
import { Lexicon } from '../js/lexicon.js';
import { Game } from '../js/engine.js';
import { COLS } from '../js/hex.js';
import { Drag } from '../js/drag.js';

const WORDS = new Lexicon(['cart', 'cat', 'cats', 'rat', 'star', 'start'].join('\n'));

// Around the C, clockwise from the top: A, T, R, S, O, N. Each touches the C
// and its two neighbours, and nothing else in the ring.
const RING = { c: [3, 3], a: [3, 4], t: [4, 3], r: [4, 2], s: [3, 2], o: [2, 2], n: [2, 3] };

function ring() {
  const game = Game.create(WORDS, { seed: 1 });
  game.s.columns = Array.from({ length: COLS }, () => []);
  const id = {};
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < 5; row++) {
      const name = Object.keys(RING).find((key) => RING[key][0] === col && RING[key][1] === row);
      const tile = { id: game.s.nextId++, ch: name ?? 'x', power: null, y: row, vy: 0, hold: 0 };
      if (name) id[name] = tile.id;
      game.s.columns[col].push(tile);
    }
  }
  return { game, id };
}

/** Slide over these tiles and report the letters picked at the end. In capitals the finger only brushes past. */
function slide({ game, id }, names) {
  const drag = new Drag(game);
  for (const name of names) drag.touch(id[name.toLowerCase()], name === name.toLowerCase());
  return game.parts(drag.path).join('');
}

test('sliding over touching letters picks them in order', () => {
  const board = ring();
  assert.equal(slide(board, 'cat'), 'cat');
  assert.equal(slide(board, 'CAT'), 'cat', 'in passing too');
  assert.ok(board.game.preview([board.id.c, board.id.a, board.id.t]).ok);
});

test('a letter must touch the last one, not just any of the word', () => {
  assert.equal(slide(ring(), 'ar'), 'a');
  assert.equal(slide(ring(), 'aso'), 'a');
  const board = ring();
  assert.equal(slide(board, 'cats'), 'cat', 'the S touches the C, but not the T');
  assert.equal(board.game.submit([...'cats'].map((name) => board.id[name])).ok, false);
  assert.equal(slide(board, 'star'), 'sr', 'only the R touches the S');
  assert.equal(slide(board, 'catr'), 'catr', 'the R touches the T');
});

test('a letter out of reach says so, unless the finger only brushes past', () => {
  const { game, id } = ring();
  const drag = new Drag(game);
  for (const name of 'cat') assert.equal(drag.touch(id[name]), 'pick');
  assert.deepEqual([drag.touch(id.s, false), drag.missed], [null, false]);
  assert.deepEqual([drag.touch(id.s), drag.missed], ['far', true]);
  assert.equal(drag.touch(id.r), 'pick', 'the word goes on from the T');
});

test('sliding back takes letters off one at a time', () => {
  assert.equal(slide(ring(), 'cata'), 'ca');
  assert.equal(slide(ring(), 'catA'), 'ca', 'in passing too');
  assert.equal(slide(ring(), 'catac'), 'c');
  assert.equal(slide(ring(), 'catacc'), 'c');
  assert.equal(slide(ring(), 'catat'), 'cat');
});

test('going straight back to an earlier letter takes off all after it', () => {
  assert.equal(slide(ring(), 'catc'), 'c');
  assert.equal(slide(ring(), 'catcs'), 'cs', 'and the word goes on from there');
  assert.equal(slide(ring(), 'onatr'), 'onatr');
  assert.equal(slide(ring(), 'onatrcn'), 'on');
  assert.equal(slide(ring(), 'catC'), 'cat', 'but not when the finger only brushes past it');
  assert.equal(slide(ring(), 'catCr'), 'catr');
});

test('letters that lead nowhere are still picked, so a wrong word can be seen', () => {
  assert.equal(slide(ring(), 'nor'), 'no');
  assert.equal(slide(ring(), 'onat'), 'onat');
  assert.equal(slide(ring(), 'onos'), 'os');
});
