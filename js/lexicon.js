// The dictionary: one sorted, newline-separated string plus an index of where
// each word starts. Lookups narrow a range of words one letter at a time, so
// there is no big Set or trie to build and the game starts fast on a phone.

const NEWLINE = 10;
const STAR = 42; // after a word that counts but should not be suggested
const A = 97;

// Wild tiles try common letters first, so they resolve to familiar words.
const WILD_ORDER = [...'esaritonldcumphgbyfwkvxzjq'].map((c) => c.charCodeAt(0));

export class Lexicon {
  /** @param {string} text sorted lowercase a-z words, one per line, some with a * */
  constructor(text) {
    if (text.includes('\r')) text = text.replace(/\r/g, '');
    if (!text.endsWith('\n')) text += '\n';
    this.text = text;
    let count = 0;
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) count++;
    this.size = count;
    this.start = new Uint32Array(count + 1);
    let word = 1;
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) this.start[word++] = i + 1;
  }

  word(i) {
    const end = this.start[i + 1] - 1;
    return this.text.slice(this.start[i], this.text.charCodeAt(end - 1) === STAR ? end - 1 : end);
  }

  /** First index in [lo, hi) whose letter at `depth` is >= code. */
  #bound(lo, hi, depth, code) {
    const { text, start } = this;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (text.charCodeAt(start[mid] + depth) < code) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * Narrow the range [lo, hi), whose words all share their first `depth`
   * letters, to those whose next letter is `code`. Returns null when empty.
   */
  narrow(lo, hi, depth, code) {
    const from = this.#bound(lo, hi, depth, code);
    if (from === hi || this.text.charCodeAt(this.start[from] + depth) !== code) return null;
    return [from, this.#bound(from, hi, depth, code + 1)];
  }

  /** True when the first word of a range is exactly `depth` letters long. */
  endsAt(lo, depth) {
    return this.text.charCodeAt(this.start[lo] + depth) < A;
  }

  /** True when that word is also one to suggest. */
  #isEveryday(lo, depth) {
    return this.text.charCodeAt(this.start[lo] + depth) === NEWLINE;
  }

  has(word) {
    return this.match([word]) !== null;
  }

  /** False for words that count but are odd or rude. */
  suggests(word) {
    return Boolean(this.#walk([word], (lo, depth) => this.#isEveryday(lo, depth)));
  }

  /**
   * Resolve a list of tiles' letters to a word. Each entry is a string of one
   * or more letters, or null for a wild tile, which prefers everyday words.
   * Returns the word or null.
   * @param {(word: string) => boolean} [accept] turns down words that do not count
   */
  match(parts, accept = () => true) {
    const found = (isGood) => (lo, depth) => {
      const word = isGood(lo, depth) ? this.word(lo) : null;
      return word && accept(word) ? word : null;
    };
    return this.#walk(parts, found((lo, depth) => this.#isEveryday(lo, depth)))
      ?? this.#walk(parts, found((lo, depth) => this.endsAt(lo, depth)));
  }

  /** True when some word starts with these letters. */
  starts(parts) {
    return Boolean(this.#walk(parts, () => true));
  }

  /** Follow the letters through the list and return what `finish` makes of it. */
  #walk(parts, finish) {
    const walk = (i, lo, hi, depth) => {
      if (i === parts.length) return finish(lo, depth);
      const part = parts[i];
      if (part === null) {
        for (const code of WILD_ORDER) {
          const next = this.narrow(lo, hi, depth, code);
          const found = next && walk(i + 1, next[0], next[1], depth + 1);
          if (found) return found;
        }
        return null;
      }
      for (let k = 0; k < part.length; k++) {
        const next = this.narrow(lo, hi, depth, part.charCodeAt(k));
        if (!next) return null;
        [lo, hi] = next;
        depth++;
      }
      return walk(i + 1, lo, hi, depth);
    };
    return parts.length ? walk(0, 0, this.size, 0) : null;
  }
}

/**
 * Every word that can be traced on a board. Used by tests, the simulated
 * players and the "stuck?" hint, never to judge what the player spelled.
 *
 * @param {Lexicon} lexicon
 * @param {{letters: string|null, links: number[]}[]} cells the board as a graph
 * @param {{min?: number, max?: number, limit?: number, accept?: (word: string) => boolean}} [options]
 * @returns {{word: string, path: number[]}[]} one path per distinct word
 */
export function findWords(lexicon, cells, { min = 3, max = 10, limit = Infinity, accept = () => true } = {}) {
  const found = new Map();
  const used = new Uint8Array(cells.length);
  const path = [];

  const visit = (index, lo, hi, depth) => {
    if (found.size >= limit) return;
    const { letters, links } = cells[index];
    if (letters === null) {
      used[index] = 1;
      path.push(index);
      for (let code = A; code < A + 26; code++) {
        const next = lexicon.narrow(lo, hi, depth, code);
        if (next) extend(links, next[0], next[1], depth + 1);
      }
      path.pop();
      used[index] = 0;
      return;
    }
    for (let k = 0; k < letters.length; k++) {
      const next = lexicon.narrow(lo, hi, depth, letters.charCodeAt(k));
      if (!next) return;
      [lo, hi] = next;
      depth++;
    }
    used[index] = 1;
    path.push(index);
    extend(links, lo, hi, depth);
    path.pop();
    used[index] = 0;
  };

  const extend = (links, lo, hi, depth) => {
    if (depth >= min && lexicon.endsAt(lo, depth)) {
      const word = lexicon.word(lo);
      if (!found.has(word) && accept(word)) found.set(word, path.slice());
    }
    if (depth >= max) return;
    for (const link of links) if (!used[link]) visit(link, lo, hi, depth);
  };

  for (let i = 0; i < cells.length; i++) visit(i, 0, lexicon.size, 0);
  return [...found].map(([word, tiles]) => ({ word, path: tiles }));
}
