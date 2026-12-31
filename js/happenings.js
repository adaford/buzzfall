// Things that happen by themselves every so often on levels with the perk for
// it. The number of seconds between them is in perks.js, under `every`.
//
// Each gets the game and the letters under the player's finger, and returns
// false when now is not a good moment, to be asked again shortly.

import { ROWS } from './hex.js';

const VOWELS = 'aeiou';

/** Letters that have landed and are not being used just now. */
const free = (game, path) => game.tiles()
  .filter(({ tile, row }) => !tile.what && game.isSettled(tile, row) && !path.includes(tile.id));

export const HAPPENINGS = {
  storm(game, path) {
    if (path.length) return false;
    const spot = game.oneOf(free(game, path));
    if (!spot) return false;
    game.blast('storm', { spots: [spot], powers: [{ power: 'bolt', col: spot.col, row: spot.row }] });
    return true;
  },

  /** A helper takes the least useful letter off the top. */
  tidy(game, path) {
    const tops = free(game, path).filter(({ tile, col, row }) => !tile.power && row === game.s.columns[col].length - 1);
    if (game.count < 14 || !tops.length) return false;
    const spot = tops.sort((a, b) => game.usefulness(a.tile) - game.usefulness(b.tile))[0];
    game.take(spot, 'helper');
    return true;
  },

  leak(game, path) {
    const held = path.map((id) => game.find(id)?.col);
    const bottoms = free(game, path).filter(({ tile, row, col }) => row === 0 && !tile.power && !held.includes(col));
    if (game.count < 14 || !bottoms.length) return false;
    const tallest = Math.max(...bottoms.map(({ col }) => game.s.columns[col].length));
    game.take(game.oneOf(bottoms.filter(({ col }) => game.s.columns[col].length >= tallest - 1)), 'drip');
    return true;
  },

  thief(game, path) {
    const held = path.map((id) => game.find(id)?.col);
    const vowels = free(game, path).filter(({ tile, col }) => VOWELS.includes(tile.ch) && !tile.power && !held.includes(col));
    if (vowels.length < 4) return false;
    game.take(game.oneOf(vowels), 'wasp');
    return true;
  },

  delivery(game) {
    game.gift(game.oneOf(['bomb', 'bomb', 'bolt', 'bolt', 'queen']));
    return true;
  },

  /** Letters for a whole swarm at once. */
  wave(game) {
    game.s.owed += Math.max(4, Math.round(game.rules.every.wave / game.steady * 0.6));
    return true;
  },

  shuffle(game, path) {
    if (path.length) return false;
    game.shuffle('perk');
    return true;
  },

  /** Every column moves over by one and the last comes round to the front. */
  carousel(game, path) {
    if (path.length) return false;
    const { columns } = game.s;
    const moves = game.tiles().map(({ tile, col }) => ({ id: tile.id, col, y: tile.y }));
    columns.unshift(columns.pop());
    game.emit({ type: 'moves', why: 'carousel', moves });
    return true;
  },

  /** New letters push the hive up from below. */
  rise(game, path) {
    if (path.length) return false;
    const room = game.open.filter((col) => game.s.columns[col].length < game.rules.rows);
    if (!room.length || game.s.full) return false;
    for (const col of room) game.pushUp(col);
    game.emit({ type: 'rise' });
    return true;
  },

  dark(game) {
    game.s.dark = 3.6;
    game.emit({ type: 'dark' });
    return true;
  },

  goo(game, path) {
    const all = game.tiles();
    const goos = all.filter(({ tile }) => tile.what === 'goo');
    if (goos.length > (game.cells / ROWS) * 2.5) return true; // enough is enough
    const chances = goos.flatMap(({ col, row }) => game.near(col, row).filter(({ tile, row: r }) => !tile.what
      && !tile.power && game.isSettled(tile, r) && !path.includes(tile.id)).map((spot) => ({ spot, from: { col, row } })));
    if (!chances.length) return true;
    const { spot, from } = game.oneOf(chances);
    game.become(spot.tile, 'goo');
    game.emit({ type: 'spread', id: spot.tile.id, col: spot.col, row: spot.row, from });
    return true;
  },
};
