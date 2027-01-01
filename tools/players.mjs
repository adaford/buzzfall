// Simulated people. They find words the way people do: mostly short ones, at a
// human speed, and only sometimes the one that the level or a challenge wants.
// When they take long, they use the word that the bees point out.

import { readFileSync } from 'node:fs';
import { Game, LONG } from '../js/engine.js';
import { doesFor, isAbout } from '../js/challenges.js';
import { Lexicon } from '../js/lexicon.js';

export const lexicon = new Lexicon(readFileSync(new URL('../data/words.txt', import.meta.url), 'utf8'));

/**
 * think  seconds to find and drag a word when there are plenty
 * spells how often they go for words of 3, 4, 5, 6 and 7 or more letters
 * spots  the chance to see one particular word of 3 to 8 letters in a turn
 * keen   how often they prefer a word with a power in it
 * chase  how often they look for the challenge
 * aim    how much the goal of the level leads them
 */
export const PEOPLE = {
  child: { think: 9, spells: [80, 17, 3, 0.4, 0.1], spots: [0.07, 0.035, 0.012, 0.004, 0.0015, 0.0006], keen: 0.15, chase: 0.4, aim: 1 },
  casual: { think: 6.5, spells: [62, 28, 8, 1.8, 0.4], spots: [0.11, 0.065, 0.028, 0.011, 0.005, 0.0022], keen: 0.25, chase: 0.5, aim: 2 },
  average: { think: 4.5, spells: [46, 34, 14, 5, 1], spots: [0.15, 0.1, 0.052, 0.026, 0.013, 0.007], keen: 0.4, chase: 0.6, aim: 3 },
  good: { think: 3.4, spells: [36, 36, 18, 8, 2], spots: [0.21, 0.15, 0.085, 0.048, 0.027, 0.016], keen: 0.5, chase: 0.7, aim: 4 },
  expert: { think: 2.5, spells: [28, 35, 22, 11, 4], spots: [0.3, 0.22, 0.14, 0.09, 0.055, 0.035], keen: 0.6, chase: 0.75, aim: 5 },
};

/** Perks that slow people down in ways a computer would not notice. */
const SLOWER = {
  upside: 1.3, tumbled: 1.2, backwards: 1.75, mystery: 1.1, fickle: 1.12, shuffle: 1.12, carousel: 1.12,
  different: 1.08, noends: 1.05, must: 1.15, norepeat: 1.1, moon: 1.03, windy: 1.03, dry: 1.1,
  tricky: 1.08, vowels: 1.06, goo: 1.05,
};

/**
 * Seconds from when the bees point a word out until it is made. They show it with
 * one quick ripple. A short word is easy to catch, but where every word is long
 * most people have to see a few ripples first. Without this, everybody kept up on
 * level 12 at a pace that the owner found far too hard.
 */
const followTip = (rules, think) => 1 + think * (rules.min >= LONG ? 1.15 : 0.15);

const total = (list) => list.reduce((a, b) => a + b, 0);

/** Chance, but the same again with the same seed. */
function randomFrom(seed) {
  let state = (seed * 7919 + 13) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** The chance to see at least one of these words when looking for just them. */
export const chanceToSee = (words, person) => 1 - words.reduce((miss, word) => (
  miss * (1 - Math.min(0.9, PEOPLE[person].spots[Math.min(word.length, 8) - 3] * (word.length > 4 ? 1.5 : 1)))
), 1);

/**
 * One game. Returns how it went. `at(game, result)` is called after every word,
 * and `sees(words)` with all that there is to find when they look for the next.
 * With `chase` at 0 they never look for a challenge.
 */
export function play(stage, person, seed, { most = 600, at, sees, chase = PEOPLE[person].chase } = {}) {
  const { think, spells, spots, keen, aim } = PEOPLE[person];
  const random = randomFrom(seed);
  const pick = (list, weigh) => {
    const weights = list.map(weigh);
    let roll = random() * total(weights);
    return list[Math.max(0, weights.findIndex((weight) => (roll -= weight) < 0))];
  };

  const game = Game.create(lexicon, { seed: seed * 31 + 5, stage });
  const { s, rules } = game;
  const slower = (stage?.perks ?? []).reduce((times, perk) => times * (SLOWER[perk.split(':')[0]] ?? 1), 1);
  const allowed = [3, 4, 5, 6, 7].map((n) => n >= rules.min && (rules.odd === null || (n % 2 === 1) === rules.odd));
  const share = total(spells.filter((_, i) => allowed[i])) / total(spells);
  const narrow = share ? (1 / share) ** 0.6 : 6; // it takes longer when the easy words do not count

  const spot = ({ word }) => spots[Math.min(word.length, 8) - 3];
  let places = new Map(); // where each letter is now
  /** How much a word does for the goal. */
  const useful = ({ path, word }) => {
    const { goal } = s;
    const mine = path.map((id) => places.get(id));
    let use = 1;
    if (rules.rocks || rules.ice || rules.goo) {
      if (mine.some(({ col, row }) => game.near(col, row).some(({ tile }) => tile.what || tile.ice))) use += 0.6 * aim;
    }
    if (goal?.type === 'wax') use += aim * mine.filter(({ col, row }) => goal.cells.includes(`${col}${row}`)).length;
    if (goal?.type === 'babies') {
      const baby = [...places.values()].find(({ tile }) => tile.what === 'baby');
      if (baby) use += 2.5 * aim * mine.filter(({ col, row }) => col === baby.col && row < baby.row).length;
    }
    if (goal?.type === 'spell') {
      const { wanted } = game;
      use += aim * [...new Set(word)].filter((ch) => wanted.includes(ch)).length;
    }
    if (goal?.type === 'long' && word.length >= goal.size) use += aim * 1.5;
    if (goal?.type === 'powers' && word.length >= LONG) use += aim;
    return use;
  };

  /** The words that do something for a challenge. */
  const fitFor = (ask, words) => {
    const about = isAbout(ask);
    if (about === 'letters' || about === 'length') return words.filter(({ word }) => doesFor(ask, { text: word }, game));
    return words.filter(({ path }) => path.some((id) => places.get(id).tile.power || places.get(id).tile.gold) || ask.kind === 'points')
      .filter(({ path }) => doesFor(ask, game.preview(path), game));
  };

  /** Words of this many letters are what the level wants. */
  const isAimedAt = (n) => (s.goal?.type === 'long' && n >= s.goal.size) || (s.goal?.type === 'powers' && n >= LONG);

  const seen = { fulls: 0, shuffles: 0 };
  let late = 0; // seconds spent on uncovering letters since the last word
  let next = 2.2 + think * 0.6;
  let since = 0; // when the last word was made
  while (!s.over && s.time < most) {
    game.update(1 / 12);
    for (const { type, why } of game.events) {
      if (type === 'full') seen.fulls++;
      if (type === 'moves' && why === 'stuck') seen.shuffles++;
    }
    game.events.length = 0;
    const wait = s.full ? Math.min(5, rules.hintAfter) : rules.hintAfter;
    const isShown = s.time - since > wait + followTip(rules, think); // and seen, and dragged
    if ((s.time < next && !isShown) || s.over) continue;
    if (s.dark) { next = s.time + s.dark + 0.3; continue; }
    const byHint = s.time < next; // they have looked for so long that the bees point one out
    if (rules.mystery) {
      for (const { tile } of game.tiles()) if (tile.hidden && random() < 0.5) { game.reveal(tile.id); late += 0.35; }
    }
    places = new Map(game.tiles().map((place) => [place.tile.id, place]));
    const ready = new Set([...places.values()].filter(({ tile, row }) => game.isSettled(tile, row) && !tile.hidden).map(({ tile }) => tile.id));
    const words = game.words({ max: 9, limit: 3000 }).filter(({ path }) => path.every((id) => ready.has(id)));
    if (!words.length) { next = s.time + 1; continue; }
    sees?.(words);

    let choice = null;
    let extra = 0;
    if (byHint) {
      const path = game.hint(random);
      if (!path) { since = s.time; continue; }
      choice = { path };
    }
    const open = s.asks.filter(({ done, kind }) => !done && !['quick', 'score'].includes(kind));
    if (!choice && open.length && random() < chase) {
      const fit = fitFor(open[Math.floor(random() * open.length)], words);
      if (fit.length && random() < chanceToSee(fit.map(({ word }) => word), person)) choice = pick(fit, spot);
      else extra = 0.4;
    }
    if (!choice) {
      let pool = words;
      const charged = words.filter(({ path }) => path.some((id) => places.get(id).tile.power));
      if (charged.length && random() < keen * (game.count > game.cells * 0.68 ? 1.5 : 1)) pool = charged;
      const sizes = [3, 4, 5, 6, 7].map((n, i) => ({ list: pool.filter(({ word }) => Math.min(word.length, 7) === n), n, i })).filter(({ list }) => list.length);
      const { list } = pick(sizes, ({ n, i }) => spells[i] * (isAimedAt(n) ? 1 + aim * 0.5 : 1));
      choice = pick(list, useful);
    }
    if (rules.strict && random() < 0.22) { // everybody has a wrong idea now and then
      const wrong = choice.path.slice(0, 3).reverse();
      if (!game.preview(wrong).ok) {
        game.submit(wrong);
        next = s.time + think * 0.5;
        continue;
      }
    }
    const result = game.submit(choice.path);
    since = s.time;
    at?.(game, result);
    const scarce = Math.min(2.5, Math.max(1, Math.sqrt(45 / words.length)));
    const luck = 0.45 + 1.1 * random() ** 1.2 + (random() < 0.08 ? 1.3 : 0);
    const pressed = game.count > game.cells * 0.75 ? 0.85 : 1;
    next = s.time + late + Math.max(1.1, think * (scarce * narrow * slower * luck * pressed + extra)) + (result.boom ? 1.2 : 0);
    late = 0;
  }
  return { ...seen, person, won: s.won, time: s.time, words: s.words, stars: game.stars, asks: s.asks, score: s.score };
}

/**
 * A game of somebody who never looks for a word. Nobody touches it at all or, with
 * `hints`, they only trace what the bees point out. Returns whether it was won all
 * the same.
 */
export function winsItself(stage, seed, { most = 600, hints = false } = {}) {
  const game = Game.create(lexicon, { seed: seed * 31 + 5, stage });
  const { s, rules } = game;
  const random = randomFrom(seed);
  let since = 0; // when the last word was made
  while (!s.over && s.time < most) {
    game.update(1 / 12);
    game.events.length = 0;
    const wait = (s.full ? Math.min(5, rules.hintAfter) : rules.hintAfter) + (rules.min >= LONG ? 6 : 2.5); // to see it, and to drag
    if (!hints || s.over || s.dark || s.time - since < wait) continue;
    const path = game.hint(random);
    if (!path) continue;
    game.submit(path);
    since = s.time;
  }
  return s.won;
}

export function median(values, share = 0.5) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
}
