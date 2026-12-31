// Turns a finger moving over the hive into a word. The next letter may touch
// any letter picked so far, not only the last one, unless the level says so.

import { touching } from './hex.js';

export class Drag {
  /** @param {import('./engine.js').Game} game */
  constructor(game) {
    this.game = game;
    this.path = []; // tile ids, in the order they spell
    this.undone = []; // letters taken back since the last pick, in that order too
  }

  /**
   * The finger has reached a tile.
   * @returns {'pick' | 'unpick' | null} what that did, if anything
   */
  touch(id) {
    if (!this.game.canPick(id)) return null;
    this.game.reveal(id);
    // A bee may have carried off one of the letters taken back, and others may
    // have hung on it.
    if (this.undone.some((other) => !this.game.canPick(other))) this.undone = [];
    const { path, undone } = this;
    if (!path.length) {
      path.push(id);
      return 'pick';
    }
    if (path.includes(id)) {
      // Sliding back onto the letter before takes the last one off again.
      if (id !== joins(this.game, path).at(-1)) return null;
      undone.unshift(path.pop());
      return 'unpick';
    }
    // The way back may also have been the way to a letter on the other side: in
    // C-A-T, say, where only C touches the T. So if the letters left lead to no
    // word, but would with the ones taken off, put those back.
    const all = [...path, ...undone];
    const next = this.#reaches(path, id) ? [...path, id] : null;
    const whole = undone.length && !undone.includes(id) && this.#reaches(all, id) ? [...all, id] : null;
    const chosen = whole && this.#leadsOn(whole) && !(next && this.#leadsOn(next)) ? whole : next;
    if (!chosen) return null;
    this.path = chosen;
    this.undone = [];
    return 'pick';
  }

  #reaches(ids, id) {
    const spot = this.game.find(id);
    const from = this.game.rules.inLine ? ids.slice(-1) : ids;
    return from.some((other) => touching(this.game.find(other), spot));
  }

  #leadsOn(ids) {
    // Spelling backwards, the first letters say nothing about where it leads.
    return !this.game.rules.backwards && this.game.lexicon.starts(this.game.parts(ids));
  }
}

/** For each letter after the first, the latest earlier one it touches. */
export function joins(game, path) {
  const spots = path.map((id) => game.find(id));
  return path.slice(1).map((_, i) => {
    let from = i;
    while (from > 0 && !touching(spots[from], spots[i + 1])) from--;
    return path[from];
  });
}
