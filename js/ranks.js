// Titles for the stars collected on the map.

const RANKS = [
  [0, 'Newbee'],
  [10, 'Worker Bee'],
  [25, 'Busy Bee'],
  [50, 'Bumblebee'],
  [80, 'Honeybee'],
  [120, 'Bee-ginner No More'],
  [170, 'Spelling Bee'],
  [230, 'Royal Guard'],
  [300, 'Queen Bee'],
  [370, 'Hive Hero'],
  [450, 'The Bee’s Knees'],
];

/** The title for this many stars, and what comes next: { name, next, left }. */
export function rankFor(stars) {
  const i = RANKS.findLastIndex(([from]) => stars >= from);
  const next = RANKS[i + 1];
  return { name: RANKS[i][1], next: next?.[1] ?? '', left: next ? next[0] - stars : 0 };
}
