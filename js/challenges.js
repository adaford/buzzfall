// Challenges: small extra goals, one at a time. Doing one blows up most of the
// hive and earns a star.
//
// A challenge is plain JSON, as it is saved with the game: { kind, text, left,
// time } and whatever its kind needs. None is ever offered that the letters on
// the board cannot do, nor one that nearly every word would do.

import { TOPICS, fitsTopic } from './topics.js';

const VOWELS = /[aeiou]/g;
const upper = (letters) => letters.toUpperCase();
const a = (letter) => `${/[aefhilmnorsx]/.test(letter) ? 'an' : 'a'} ${upper(letter)}`;
const POWER_TEXT = { honey: 'Use a Honey letter', bomb: 'Set off a Bomb', bolt: 'Set off Lightning' };

/**
 * weight  how often it comes up
 * make    what to ask for, as an object, or null when it makes no sense now
 * text    what the player reads: short, it has to fit beside the goal
 * met     does this word do it? `play` is what Game.preview returns
 */
const KINDS = {
  length: {
    weight: 6,
    make: (game) => ({ n: game.oneOf([5, 6, 6, 7, 7, 8, 8]) }),
    text: ({ n }) => `Spell ${n}+ letters`,
    met: ({ n }, { text }) => text.length >= n,
  },
  topic: {
    weight: 6,
    make: (game) => ({ topic: game.oneOf(Object.keys(TOPICS)) }),
    text: ({ topic }) => TOPICS[topic].ask,
    met: ({ topic }, { text }) => fitsTopic(topic, text),
  },
  ends: {
    weight: 5,
    make: (game) => ({ letter: game.oneOf([...'nnttdrygelkpmh']) }),
    text: ({ letter }) => `End a word with ${upper(letter)}`,
    met: ({ letter }, { text }) => text.endsWith(letter),
  },
  starts: {
    weight: 4,
    make: (game) => ({ letter: game.oneOf([...'bcdfghlmnoprstwae']) }),
    text: ({ letter }) => `Start a word with ${upper(letter)}`,
    met: ({ letter }, { text }) => text.startsWith(letter),
  },
  has: {
    weight: 3,
    make: (game) => ({ letter: game.oneOf([...'bcdfghkmpuvwxyzj']) }),
    text: ({ letter }) => `Use ${a(letter)} in a word`,
    met: ({ letter }, { text }) => text.includes(letter),
  },
  chunk: {
    weight: 3,
    make: (game) => ({ chunk: game.oneOf(['th', 'ch', 'sh', 'st', 'ea', 'ou', 'ing', 'er', 'ed', 'tr', 'ai', 'ck', 'll']) }),
    text: ({ chunk }) => `Use ${upper(chunk)} in a word`,
    met: ({ chunk }, { text }) => text.includes(chunk),
  },
  twice: {
    weight: 2,
    make: (game) => ({ letter: game.oneOf([...'eeaostlnr']) }),
    text: ({ letter }) => `Use two ${upper(letter)}’s in a word`,
    met: ({ letter }, { text }) => text.split(letter).length > 2,
  },
  double: {
    weight: 2,
    make: () => ({}),
    text: () => 'Double letter, like EE',
    met: (_, { text }) => /(.)\1/.test(text),
  },
  same: {
    weight: 2,
    make: () => ({}),
    text: () => 'Same first and last letter',
    met: (_, { text }) => text[0] === text.at(-1),
  },
  mirror: {
    weight: 1,
    make: () => ({}),
    text: () => 'Same backwards, like MOM',
    met: (_, { text }) => text === [...text].reverse().join(''),
  },
  vowels: {
    weight: 2,
    make: (game) => ({ n: game.oneOf([3, 3, 4]) }),
    text: ({ n }) => `Use ${n} vowels in a word`,
    met: ({ n }, { text }) => (text.match(VOWELS)?.length ?? 0) >= n,
  },
  without: {
    weight: 2,
    make: (game) => ({ no: game.oneOf([...'eeas']), n: game.oneOf([5, 5, 6]) }),
    text: ({ no, n }) => `${n}+ letters with no ${upper(no)}`,
    met: ({ no, n }, { text }) => text.length >= n && !text.includes(no),
  },
  longer: {
    weight: 2,
    make: ({ s: { longest } }) => (longest.length > 3 && longest.length < 8 ? { word: longest } : null),
    text: ({ word }) => `Spell longer than ${upper(word)}`,
    met: ({ word }, { text }) => text.length > word.length,
  },
  points: {
    weight: 2,
    make: (game) => ({ n: game.oneOf([120, 150, 200, 250, 300, 400]) }),
    text: ({ n }) => `Make a ${n}-point word`,
    met: ({ n }, { points, times }) => points * times >= n,
  },
  power: {
    weight: 3,
    make: (game) => {
      const powers = game.tiles().map(({ tile }) => tile.power).filter((power) => power in POWER_TEXT);
      return powers.length ? { power: game.oneOf(powers) } : null;
    },
    text: ({ power }) => POWER_TEXT[power],
    met: ({ power }, { spots }) => spots.some(({ tile }) => tile.power === power),
  },
  /** One letter turns to gold. The engine picks another if a blast takes it. */
  gold: {
    weight: 4,
    make: (game) => {
      const plain = game.tiles().filter(({ tile, row }) => !tile.what && !tile.ice && !tile.power && !tile.hidden && game.isSettled(tile, row));
      return plain.length ? { id: game.oneOf(plain).tile.id } : null;
    },
    begin: ({ id }, game) => { game.find(id).tile.gold = true; },
    text: () => 'Use the golden letter',
    met: ({ id, left }, { spots }) => spots.some(({ tile }) => (left === undefined ? tile.id === id : tile.gold)),
  },
  /** Needs quick fingers rather than the right letters, so any short word has to count. */
  quick: {
    weight: 3,
    make: (game) => {
      const { rules, s } = game;
      if (rules.rhythm === 'turns' || rules.min > 3 || rules.odd !== null || rules.must || rules.backwards) return null;
      return { n: 4, seconds: game.oneOf(s.stage?.n <= 20 ? [14, 16] : [10, 12, 14]), since: s.time };
    },
    text: ({ n, seconds }) => `${n} words in ${seconds} seconds`,
    met: (ask, _, { s }) => quickWords(ask, s).length >= ask.n - 1,
  },
};

/** When the words were made that count towards a quick challenge just now. */
export const quickWords = ({ seconds, since }, { time, times }) => times.filter((at) => at >= since && at > time - seconds);

export const kinds = Object.keys(KINDS);

/** Would this word do it? */
export const isMet = (ask, play, game) => KINDS[ask.kind].met(ask, play, game);

/** The share of the words on the board that may do a challenge: it gets harder. */
function band(game) {
  const { stage, level } = game.s;
  const far = stage ? stage.n : level * 8;
  if (far <= 10) return [0.04, 0.25];
  if (far <= 40) return [0.02, 0.15];
  if (far <= 90) return [0.01, 0.1];
  return [0.006, 0.07];
}

/** A new challenge for the game as it stands, or null if none fits just now. */
export function pickChallenge(game) {
  const { s } = game;
  // Only words that everyone knows: a challenge must not rest on an odd one.
  const plays = game.words({ max: 9, plain: true })
    .filter(({ word }) => game.lexicon.suggests(word))
    .map(({ path }) => game.preview(path));
  if (plays.length < 4) return null;

  const [low, high] = band(game);
  const choices = kinds.filter((kind) => !s.asked.slice(-3).includes(kind));
  const weight = choices.reduce((sum, kind) => sum + KINDS[kind].weight, 0);
  let nearest = null;
  for (let i = 0; i < 60; i++) {
    let roll = game.random() * weight;
    const kind = choices.find((name) => (roll -= KINDS[name].weight) < 0) ?? choices[0];
    const made = KINDS[kind].make(game);
    if (!made) continue;
    const ask = { kind, ...made };
    if (kind === 'quick') { // the letters cannot tell how hard this one is
      if (i) continue;
      return begin(ask, game);
    }
    const share = plays.filter((play) => isMet(ask, play, game)).length / plays.length;
    if (!share) continue;
    const miss = Math.max(low / share, share / high, 1);
    if (!nearest || miss < nearest.miss) nearest = { ask, miss };
    if (miss === 1) break;
  }
  return nearest && nearest.miss < 3 ? begin(nearest.ask, game) : null;
}

function begin(ask, game) {
  const { begin: start, text } = KINDS[ask.kind];
  start?.(ask, game);
  const { stage } = game.s;
  const time = stage && stage.n <= 10 ? 60 : 45;
  return { ...ask, text: text(ask), time, left: time };
}
