// Everything that can make a level different. Each level on the map has a mix of
// these, and all of them are small changes to the ordinary rules below, so any
// mix works together.

/** The ordinary rules. A perk is a list of changes to these. */
export const RULES = {
  // Which letters come.
  vowels: 0.41, // the share of vowels to aim for
  more: {}, // letter -> how many times as often it comes
  only: '', // when set, no other letters come
  missing: '', // letters that never come
  duos: 0, // chance of a tile with two letters, like TH
  ings: 0, // chance of an ING tile
  jokers: 0, // chance of a tile that can be any letter
  twins: false, // every letter comes twice

  // Which words count.
  min: 3,
  odd: null, // true: only odd lengths, false: only even ones
  must: '', // a letter every word needs
  noEnd: '', // a letter no word may end in
  newLength: false, // no word as long as the one before
  allDifferent: false, // no letter twice in a word
  inLine: false, // each letter must touch the one before, not just any
  backwards: false,

  // How the bees work.
  speed: 1,
  speedUp: 0, // how much faster every minute: 0.5 is half as fast again
  rhythm: 'steady', // or rows, waves, turns
  place: 'low', // the lowest columns, or anywhere, left, right

  // The hive.
  rows: 8,
  closed: 0, // columns closed on each side
  startRows: 3,
  grace: 10, // seconds to make a word once it is full
  gravity: 34,

  // Tiles with a mind of their own: the chance that a letter comes as one.
  ice: 0,
  rocks: 0,
  goo: 0,
  ticking: 0,
  fickle: 0,
  mystery: 0,

  // Powers.
  sooner: 0, // letters less for each power
  powers: true,
  bombReach: 1,
  start: [], // power letters the first bees bring

  // What happens every so many seconds.
  every: {},

  // What words set off.
  freeze: 0, // seconds without bees after a word of 5 letters or more
  vowelBlast: false,
  doubleBlast: false,
  streak: false,
  strict: 0, // letters that a wrong word brings

  secondChance: false,
  sunset: false, // there is a time limit
  hintAfter: 14, // seconds without a word before the bees point one out
  look: '', // how letters are drawn: tumbled or upside down
};

/**
 * kind    good helps, bad hurts, odd is just strange
 * text    one short line for the level card, {L} being the perk's own letter
 * groups  a level never has two perks from one group
 * letters what {L} can be
 * rules   the changes, or a function of {L} that returns them
 */
export const PERKS = {
  // ------------------------------------------------------------------ good
  slow: { name: 'Sleepy Bees', kind: 'good', text: 'Letters fall slower.', groups: ['speed'], rules: { speed: 0.72 } },
  duos: { name: 'Two for One', kind: 'good', text: 'Some tiles hold two letters, like TH.', groups: ['chunks'], rules: { duos: 0.17 } },
  ings: { name: 'The ING Thing', kind: 'good', text: 'Some tiles spell ING.', groups: ['chunks'], rules: { ings: 0.09 } },
  jokers: { name: 'Wild Cards', kind: 'good', text: 'Some tiles can be any letter.', groups: ['jokers'], rules: { jokers: 0.07 } },
  friendly: { name: 'Easy Alphabet', kind: 'good', text: 'Only the friendliest letters fall.', groups: ['mix'], rules: { only: 'aeiorstnldcmp' } },
  plural: { name: 'S Party', kind: 'good', text: 'S’s for everyone!', groups: ['mix'], rules: { more: { s: 4.5 } } },
  surge: { name: 'Power Surge', kind: 'good', text: 'Powers need one letter less.', groups: ['powers'], rules: { sooner: 1 } },
  bigbombs: { name: 'Big Bombs', kind: 'good', text: 'Bombs blast twice as far. Have one!', groups: ['powers', 'start'], rules: { bombReach: 2, start: ['bomb'] } },
  delivery: { name: 'Special Delivery', kind: 'good', text: 'A power letter comes every 20 seconds.', groups: ['delivery'], rules: { every: { delivery: 20 } } },
  queen: { name: 'Royal Visit', kind: 'good', text: 'You start with a Queen.', groups: ['start'], rules: { start: ['queen'] } },
  storm: { name: 'Thunderstorm', kind: 'good', text: 'Lightning strikes every 20 seconds.', groups: ['weather'], rules: { every: { storm: 20 } } },
  tidy: { name: 'Tidy Bee', kind: 'good', text: 'A helper keeps carrying letters off.', groups: ['taking'], rules: { every: { tidy: 5 } } },
  leak: { name: 'Leaky Hive', kind: 'good', text: 'Letters drip out of the bottom.', groups: ['taking', 'floor'], rules: { every: { leak: 5 } } },
  freeze: { name: 'Brain Freeze', kind: 'good', text: '5+ letter words freeze the bees.', groups: ['freeze'], rules: { freeze: 7 } },
  vowelblast: { name: 'Vowel Power', kind: 'good', text: 'Words that start with a vowel explode.', groups: ['blast'], rules: { vowelBlast: true } },
  doubleblast: { name: 'Double Trouble', kind: 'good', text: 'Words with a double letter explode.', groups: ['blast', 'repeats'], rules: { doubleBlast: true } },
  streak: { name: 'Hot Streak', kind: 'good', text: '3 quick words in a row call lightning.', groups: ['blast'], rules: { streak: true } },
  patient: { name: 'Deep Breath', kind: 'good', text: '20 seconds to save a full hive.', groups: ['grace'], rules: { grace: 20 } },
  second: { name: 'Second Chance', kind: 'good', text: 'The first time the hive fills, it bursts.', groups: ['grace'], rules: { secondChance: true } },
  hints: { name: 'Little Helpers', kind: 'good', text: 'The bees keep pointing out words.', groups: ['hints'], rules: { hintAfter: 3.5 } },

  // ------------------------------------------------------------------- bad
  fast: { name: 'Speedy Bees', kind: 'bad', text: 'Letters fall faster.', groups: ['speed'], rules: { speed: 1.35 } },
  snowball: { name: 'Snowball', kind: 'bad', text: 'The bees get faster and faster.', groups: ['speed'], rules: { speed: 0.85, speedUp: 0.45 } },
  short: { name: 'Short Fuse', kind: 'bad', text: 'Only 5 seconds to save a full hive.', groups: ['grace'], rules: { grace: 5 } },
  vowels: { name: 'Vowel Storm', kind: 'bad', text: 'Far too many vowels.', groups: ['mix'], rules: { vowels: 0.63 } },
  dry: { name: 'Vowel Drought', kind: 'bad', text: 'Hardly any vowels.', groups: ['mix'], rules: { vowels: 0.24 } },
  tricky: { name: 'Tricky Letters', kind: 'bad', text: 'Lots of J, K, V, W, X and Z.', groups: ['mix'], rules: { more: { j: 6, k: 3, v: 4, w: 3, x: 6, z: 6 } } },
  missing: { name: 'No {L}', kind: 'bad', text: 'The letter {L} never comes.', groups: ['mix'], letters: 'easrt', rules: (letter) => ({ missing: letter }) },
  four: { name: 'Fours and Up', kind: 'bad', text: 'Words need 4 letters or more.', groups: ['length'], rules: { min: 4 } },
  five: { name: 'High Five', kind: 'bad', text: 'Words need 5 letters or more.', groups: ['length'], rules: { min: 5 } },
  single: { name: 'Single File', kind: 'bad', text: 'Each letter must touch the one before.', groups: ['path'], rules: { inLine: true } },
  noends: { name: 'No S Endings', kind: 'bad', text: 'Words can’t end in S.', groups: ['ends'], rules: { noEnd: 's' } },
  nopower: { name: 'Power Cut', kind: 'bad', text: 'Long words leave no power letters.', groups: ['powers'], rules: { powers: false } },
  low: { name: 'Low Ceiling', kind: 'bad', text: 'The hive is two rows shorter.', groups: ['size'], rules: { rows: 6 } },
  narrow: { name: 'Narrow Hive', kind: 'bad', text: 'The outer columns are closed.', groups: ['size', 'rows'], rules: { closed: 1 } },
  crowded: { name: 'Full House', kind: 'bad', text: 'The hive starts almost full.', groups: ['size', 'crowd'], rules: { startRows: 6 } },
  rocks: { name: 'Rockfall', kind: 'bad', text: 'Stones fall too. A word beside one breaks it.', groups: ['tiles'], rules: { rocks: 0.11 } },
  ice: { name: 'Cold Snap', kind: 'bad', text: 'Frozen letters thaw when you spell beside them.', groups: ['tiles'], rules: { ice: 0.2 } },
  goo: { name: 'Sticky Goo', kind: 'bad', text: 'Goo spreads until you spell beside it.', groups: ['tiles'], rules: { goo: 0.03, every: { goo: 7 } } },
  ticking: { name: 'Ticking Letters', kind: 'bad', text: 'Use them in time or they turn to stone.', groups: ['tiles'], rules: { ticking: 0.13 } },
  rising: { name: 'Growing Hive', kind: 'bad', text: 'Letters push up from below too.', groups: ['floor', 'moves'], rules: { every: { rise: 24 } } },
  strict: { name: 'Strict Bees', kind: 'bad', text: 'A wrong word brings 2 more letters.', groups: ['strict'], rules: { strict: 2 } },
  sunset: { name: 'Race the Sun', kind: 'bad', text: 'Finish before the sun goes down.', groups: ['time', 'look'], rules: { sunset: true } },

  // ------------------------------------------------------------------- odd
  turns: { name: 'Your Move', kind: 'odd', text: 'Letters only fall after you make a word.', groups: ['speed', 'rhythm', 'time', 'freeze', 'floor'], rules: { rhythm: 'turns' } },
  waves: { name: 'Rush Hour', kind: 'odd', text: 'All quiet, then a swarm. Again and again.', groups: ['rhythm'], rules: { rhythm: 'waves', every: { wave: 20 } } },
  rows: { name: 'Row by Row', kind: 'odd', text: 'Letters fall a whole row at a time.', groups: ['rhythm', 'place', 'rows'], rules: { rhythm: 'rows' } },
  windy: { name: 'Windy', kind: 'odd', text: 'The wind piles letters up on one side.', groups: ['place', 'weather'], letters: 'lr', rules: (side) => ({ place: side === 'l' ? 'left' : 'right' }) },
  messy: { name: 'Butterfingers', kind: 'odd', text: 'The bees drop letters just anywhere.', groups: ['place'], rules: { place: 'anywhere' } },
  twins: { name: 'Twins', kind: 'odd', text: 'Every letter comes twice.', groups: ['twins'], rules: { twins: true } },
  flood: { name: '{L} Flood', kind: 'odd', text: '{L}’s everywhere!', groups: ['mix'], letters: 'tnrlodi', rules: (letter) => ({ more: { [letter]: 6 } }) },
  must: { name: '{L} or Nothing', kind: 'odd', text: 'Every word needs {an L}.', groups: ['mix', 'must'], letters: 'eaisrt', rules: (letter) => ({ must: letter, more: { [letter]: 2.4 } }) },
  odd: { name: 'Odd Ones', kind: 'odd', text: 'Only words with 3, 5, 7 or 9 letters.', groups: ['length'], rules: { odd: true } },
  even: { name: 'Even Stevens', kind: 'odd', text: 'Only words with 4, 6, 8 or 10 letters.', groups: ['length'], rules: { odd: false, min: 4 } },
  norepeat: { name: 'Mix It Up', kind: 'odd', text: 'Never the same length twice in a row.', groups: ['length'], rules: { newLength: true } },
  different: { name: 'All Different', kind: 'odd', text: 'No letter twice in a word.', groups: ['repeats'], rules: { allDifferent: true } },
  fickle: { name: 'Fickle Letters', kind: 'odd', text: 'Some letters keep changing.', groups: ['fickle'], rules: { fickle: 0.16 } },
  mystery: { name: 'Mystery Letters', kind: 'odd', text: 'Touch a ? tile to see its letter.', groups: ['look'], rules: { mystery: 0.24 } },
  shuffle: { name: 'Shake-Up', kind: 'odd', text: 'The hive gets shuffled every 20 seconds.', groups: ['moves'], rules: { every: { shuffle: 20 } } },
  carousel: { name: 'Merry-Go-Round', kind: 'odd', text: 'The columns keep moving over.', groups: ['moves', 'size'], rules: { every: { carousel: 11 } } },
  tumbled: { name: 'Tumbled', kind: 'odd', text: 'Letters land on their sides.', groups: ['look'], rules: { look: 'tumbled' } },
  upside: { name: 'Upside Down', kind: 'odd', text: 'The letters are the wrong way up.', groups: ['look'], rules: { look: 'upside' } },
  moon: { name: 'Moon Gravity', kind: 'odd', text: 'Letters float down slowly.', groups: ['gravity'], rules: { gravity: 2.2 } },
  flicker: { name: 'Lights Out', kind: 'odd', text: 'The lights go out now and then.', groups: ['look'], rules: { every: { dark: 13 } } },
  backwards: { name: 'Backwards', kind: 'odd', text: 'Spell every word backwards.', groups: ['length', 'look', 'ends'], rules: { backwards: true } },
  thief: { name: 'Vowel Thief', kind: 'odd', text: 'A wasp keeps stealing your vowels.', groups: ['taking'], rules: { every: { thief: 9 } } },
};

const an = (letter) => (/^[aefhilmnorsx]/.test(letter) ? 'an' : 'a');
const fill = (text, letter) => text
  .replace('{an L}', `${an(letter)} ${letter.toUpperCase()}`)
  .replaceAll('{L}', letter.toUpperCase());

/**
 * What to show for a perk of a level: { id, letter, name, kind, text }.
 * A level lists its perks as ids, with the letter after a colon: "missing:e".
 */
export function describe(perk) {
  const [id, letter = ''] = perk.split(':');
  const { name, kind, text } = PERKS[id];
  return { id, letter, kind, name: fill(name, letter), text: fill(text, letter) };
}

/** The rules of a level with these perks. */
export function rulesFor(perks = []) {
  const rules = structuredClone(RULES);
  for (const perk of perks) {
    const [id, letter] = perk.split(':');
    const changes = typeof PERKS[id].rules === 'function' ? PERKS[id].rules(letter) : PERKS[id].rules;
    for (const [key, value] of Object.entries(changes)) {
      if (key === 'speed') rules.speed *= value;
      else if (key === 'start') rules.start = [...rules.start, ...value];
      else if (typeof value === 'object') Object.assign(rules[key], value);
      else rules[key] = value;
    }
  }
  return rules;
}

/** Can these two be in one level? */
export function goTogether(a, b) {
  const [one, two] = [a, b].map((perk) => perk.split(':')[0]);
  return one !== two && !PERKS[one].groups.some((group) => PERKS[two].groups.includes(group));
}
