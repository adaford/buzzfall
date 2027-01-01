// Turns a finger moving over the hive into a word. Each letter must touch the
// one before it.

import { touching } from './hex.js';

export class Drag {
  /** @param {import('./engine.js').Game} game */
  constructor(game) {
    this.game = game;
    this.path = []; // tile ids, in the order they spell
    this.missed = false; // a letter was left out, as it does not touch the last one
  }

  /**
   * The finger has reached a tile.
   * @param {boolean} [isFirm] it is right on the tile, not just brushing past
   * @returns {'pick' | 'unpick' | 'far' | null} what that did, if anything. A
   *   letter that does not touch the last one is too far, and stays out
   */
  touch(id, isFirm = true) {
    const { game, path } = this;
    if (!game.canPick(id)) return null;
    game.reveal(id);
    const at = path.indexOf(id);
    if (at === -1) {
      if (path.length && !touching(game.find(path.at(-1)), game.find(id))) {
        if (!isFirm) return null;
        this.missed = true;
        return 'far';
      }
      path.push(id);
      return 'pick';
    }
    // Going back to a letter takes off the ones after it. When that is more than
    // one, the finger has to mean it.
    const after = path.length - 1 - at;
    if (!after || (after > 1 && !isFirm)) return null;
    path.length = at + 1;
    return 'unpick';
  }
}
