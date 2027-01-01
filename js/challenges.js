// Challenges: small extra goals. Doing one blows up most of the hive.
//
// A level has two, known before it starts, and each gives a star. They are
// written beside its goal: "ends n 3" is "End 3 words with N". The endless game
// has no stars. It brings one challenge at a time, against the clock, and picks
// it to suit the letters on the board.
//
// A challenge is plain JSON, as it is saved with the game: { kind, need, have }
// and whatever its kind needs.

import { TOPICS, fitsTopic } from './topics.js';

const VOWELS = /[aeiou]/g;
export const POWER_NAMES = { honey: 'Honey letter', bomb: 'Bomb letter', bolt: 'Lightning letter', queen: 'Queen' };
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

const upper = (letters) => letters.toUpperCase();
const an = (letter) => `${/[aefhilmnorsx]/.test(letter) ? 'an' : 'a'} ${upper(letter)}`;
/** "a word" or "3 words". */
const some = (need, what = 'word') => (need > 1 ? `${need} ${what}s` : `a ${what}`);
const times = (need) => (need > 1 ? ` ×${need}` : '');

/**
 * text    what the player reads: short, as it stays in sight on a phone
 * met     how much a word does for it. Mostly that is true or false. `play` is
 *         what Game.preview returns
 * about   what `met` looks at: the letters of the word, its length, or all that
 *         its blasts take along
 * fields  what a level writes after the name of the kind, before the amount
 * make    what to ask for in the endless game, or null when it makes no sense
 *         now. Kinds without this are for levels only
 * weight  how often it comes up there
 */
const KINDS = {
  length: {
    text: ({ n, need }) => `Spell ${some(need)} of ${n}+ letters`,
    met: ({ n }, { text }) => text.length >= n,
    about: 'length',
    fields: ['n'],
    make: (game) => ({ n: game.oneOf([5, 6, 6, 7, 7, 8, 8]) }),
    weight: 6,
  },
  topic: {
    text: ({ topic, need }) => (need > 1 ? `Spell ${need} ${TOPICS[topic].many}` : TOPICS[topic].ask),
    met: ({ topic }, { text }) => fitsTopic(topic, text),
    about: 'letters',
    fields: ['topic'],
    make: (game) => ({ topic: game.oneOf(Object.keys(TOPICS)) }),
    weight: 6,
  },
  ends: {
    text: ({ letter, need }) => `End ${some(need)} with ${upper(letter)}`,
    met: ({ letter }, { text }) => text.endsWith(letter),
    about: 'letters',
    fields: ['letter'],
    make: (game) => ({ letter: game.oneOf([...'nnttdrygelkpmh']) }),
    weight: 5,
  },
  starts: {
    text: ({ letter, need }) => `Start ${some(need)} with ${upper(letter)}`,
    met: ({ letter }, { text }) => text.startsWith(letter),
    about: 'letters',
    fields: ['letter'],
    make: (game) => ({ letter: game.oneOf([...'bcdfghlmnoprstwae']) }),
    weight: 4,
  },
  has: {
    text: ({ letter, need }) => `Use ${an(letter)} in ${some(need)}`,
    met: ({ letter }, { text }) => text.includes(letter),
    about: 'letters',
    fields: ['letter'],
    make: (game) => ({ letter: game.oneOf([...'bcdfghkmpuvwxyzj']) }),
    weight: 3,
  },
  chunk: {
    text: ({ chunk, need }) => `Use ${upper(chunk)} in ${some(need)}`,
    met: ({ chunk }, { text }) => text.includes(chunk),
    about: 'letters',
    fields: ['chunk'],
    make: (game) => ({ chunk: game.oneOf(['th', 'ch', 'sh', 'st', 'ea', 'ou', 'ing', 'er', 'ed', 'tr', 'ai', 'ck', 'll']) }),
    weight: 3,
  },
  twice: {
    text: ({ letter, need }) => `Spell ${some(need)} with two ${upper(letter)}’s`,
    met: ({ letter }, { text }) => text.split(letter).length > 2,
    about: 'letters',
    fields: ['letter'],
    make: (game) => ({ letter: game.oneOf([...'eeaostlnr']) }),
    weight: 2,
  },
  double: {
    text: ({ need }) => (need > 1 ? `Use a double letter in ${need} words` : 'Use a double letter, like EE'),
    met: (_, { text }) => /(.)\1/.test(text),
    about: 'letters',
    fields: [],
    make: () => ({}),
    weight: 2,
  },
  same: {
    text: ({ need }) => `Same first and last letter${times(need)}`,
    met: (_, { text }) => text[0] === text.at(-1),
    about: 'letters',
    fields: [],
    make: () => ({}),
    weight: 2,
  },
  mirror: {
    text: ({ need }) => `Same backwards, like MOM${times(need)}`,
    met: (_, { text }) => text === [...text].reverse().join(''),
    about: 'letters',
    fields: [],
    make: () => ({}),
    weight: 1,
  },
  vowels: {
    text: ({ n, need }) => (need > 1 ? `${need} words with ${n} vowels each` : `Spell a word with ${n} vowels`),
    met: ({ n }, { text }) => (text.match(VOWELS)?.length ?? 0) >= n,
    about: 'letters',
    fields: ['n'],
    make: (game) => ({ n: game.oneOf([3, 3, 4]) }),
    weight: 2,
  },
  without: {
    text: ({ no, n, need }) => (need > 1 ? `Spell ${need} words of ${n}+ with no ${upper(no)}` : `Spell ${n}+ letters with no ${upper(no)}`),
    met: ({ no, n }, { text }) => text.length >= n && !text.includes(no),
    about: 'letters',
    fields: ['no', 'n'],
    make: (game) => ({ no: game.oneOf([...'eeas']), n: game.oneOf([5, 5, 6]) }),
    weight: 2,
  },
  longer: {
    text: ({ word }) => `Spell longer than ${upper(word)}`,
    met: ({ word }, { text }) => text.length > word.length,
    about: 'length',
    fields: ['word'],
    make: ({ s: { longest } }) => (longest.length > 3 && longest.length < 8 ? { word: longest } : null),
    weight: 2,
  },
  points: {
    text: ({ n, need }) => (need > 1 ? `Make ${NUMBERS[need]} ${n}-point words` : `Make ${/^8/.test(n) ? 'an' : 'a'} ${n}-point word`),
    met: ({ n }, { points, times: by, total = points * by }) => total >= n,
    about: 'blasts',
    fields: ['n'],
    make: (game) => ({ n: game.oneOf([120, 150, 200, 250, 300, 400]) }),
    weight: 2,
  },
  /** Counts the ones that other blasts set off too. */
  power: {
    text: ({ power, need }) => `Use ${some(need, POWER_NAMES[power])}`,
    met: ({ power }, { spots, gone = spots }) => gone.filter(({ tile }) => tile.power === power).length,
    about: 'blasts',
    fields: ['power'],
    make: (game) => {
      const powers = game.tiles().map(({ tile }) => tile.power).filter((power) => power && power !== 'queen');
      return powers.length ? { power: game.oneOf(powers) } : null;
    },
    weight: 3,
  },
  /** One letter at a time is golden. The engine picks another when it has gone. */
  gold: {
    text: ({ need }) => (need > 1 ? `Use ${need} golden letters` : 'Use the golden letter'),
    met: ({ id }, { spots }) => spots.some(({ tile }) => tile.gold || tile.id === id),
    fields: [],
    make: (game) => {
      const plain = game.tiles().filter((spot) => game.isPlain(spot));
      return plain.length ? { id: game.oneOf(plain).tile.id } : null;
    },
    weight: 4,
  },
  /** Needs quick fingers rather than the right letters, so any short word has to count. */
  quick: {
    text: ({ n, seconds }) => `Make ${n} words in ${seconds} seconds`,
    met: (ask, _, { s }) => quickWords(ask, s).length >= ask.n - 1,
    fields: ['n', 'seconds'],
    make: (game) => {
      const { rules, s } = game;
      if (rules.rhythm === 'turns' || rules.min > 3 || rules.odd !== null || rules.must || rules.backwards) return null;
      return { n: 4, seconds: game.oneOf([10, 12, 14]), since: s.time };
    },
    weight: 3,
  },
  clear: {
    text: ({ n }) => `Clear ${n} letters with one word`,
    met: ({ n }, { gone = [] }) => gone.length >= n,
    about: 'blasts',
    fields: ['n'],
  },
  /** The engine keeps `have` level with the score, as words are not all that scores. */
  score: {
    text: ({ need }) => `Score ${need.toLocaleString('en-US')} points`,
    met: ({ need, have }, { total = 0 }, { s }) => (s.score + total >= need ? need - have : 0),
    about: 'blasts',
    fields: [],
  },
};

/** When the words were made that count towards a quick challenge just now. */
export const quickWords = ({ seconds, since = 0 }, { time, times: made }) => made.filter((at) => at >= since && at > time - seconds);

export const kinds = Object.keys(KINDS);

/** How much this word does for a challenge: 0 when it does nothing. */
export const doesFor = (ask, play, game) => Number(KINDS[ask.kind].met(ask, play, game));

/** What decides it: 'letters', 'length', 'blasts' or, when it is none of these, undefined. */
export const isAbout = ({ kind }) => KINDS[kind].about;

export const challengeText = (ask) => KINDS[ask.kind].text(ask);

/** Read one as a level writes it: "ends n 3". Without an amount it is asked for once. */
export function parseChallenge(text) {
  const [kind, ...values] = text.split(' ');
  const { fields } = KINDS[kind];
  const details = fields.map((field, i) => [field, Number(values[i]) || values[i]]);
  return { kind, ...Object.fromEntries(details), need: Number(values[fields.length] ?? 1) };
}

/** The share of the words on the board that may do a challenge: it gets harder. */
function band({ s: { level } }) {
  if (level < 2) return [0.04, 0.25];
  if (level < 6) return [0.02, 0.15];
  if (level < 12) return [0.01, 0.1];
  return [0.006, 0.07];
}

/** A new challenge for an endless game as it stands, or null if none fits just now. */
export function pickChallenge(game) {
  const { s } = game;
  // Only words that everyone knows: a challenge must not rest on an odd one.
  const plays = game.words({ max: 9, plain: true })
    .filter(({ word }) => game.lexicon.suggests(word))
    .map(({ path }) => game.preview(path));
  if (plays.length < 4) return null;

  const [low, high] = band(game);
  const choices = kinds.filter((kind) => KINDS[kind].make && !s.asked.slice(-3).includes(kind));
  const weight = choices.reduce((sum, kind) => sum + KINDS[kind].weight, 0);
  const begin = (ask) => ({ ...ask, time: 45, left: 45 });
  let nearest = null;
  for (let i = 0; i < 60; i++) {
    let roll = game.random() * weight;
    const kind = choices.find((name) => (roll -= KINDS[name].weight) < 0) ?? choices[0];
    const made = KINDS[kind].make(game);
    if (!made) continue;
    const ask = { kind, ...made, need: 1, have: 0 };
    if (kind === 'quick') { // the letters cannot tell how hard this one is
      if (i) continue;
      return begin(ask);
    }
    const share = plays.filter((play) => doesFor(ask, play, game)).length / plays.length;
    if (!share) continue;
    const miss = Math.max(low / share, share / high, 1);
    if (!nearest || miss < nearest.miss) nearest = { ask, miss };
    if (miss === 1) break;
  }
  return nearest && nearest.miss < 3 ? begin(nearest.ask) : null;
}
