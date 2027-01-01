// Which letter comes next. Weights follow everyday English, then lean towards
// whatever the board needs: enough vowels, no pile-up of one letter, and
// letters that go well with the neighbours they are about to land beside.

export const VALUES = {
  a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 3, i: 1, j: 8, k: 4, l: 1, m: 3,
  n: 1, o: 1, p: 3, qu: 8, r: 1, s: 1, t: 1, u: 2, v: 5, w: 4, x: 8, y: 3, z: 8,
};

/** A tile that can be any letter. */
export const JOKER = '*';

/** Pairs that make a two-letter tile useful, the best ones more often. */
export const DUOS = ('th th er er er in in st st re re ed ed es an on en ar or al ea ea ou ch ch sh sh ' +
  'ee oo ai le le ly tr br cr gr pl cl ck nd nt ng at it ow ay').split(' ');

/** What a tile's letters are worth. A joker counts as one. */
export const worth = (ch) => VALUES[ch] ?? [...ch].reduce((sum, letter) => sum + (VALUES[letter] ?? 1), 0);

/** Is this something a tile can say? */
export const isLetters = (ch) => ch in VALUES || ch === JOKER || ch === 'ing' || DUOS.includes(ch);

const WEIGHTS = {
  a: 8.6, e: 11.4, i: 7.4, o: 7.0, u: 3.4,
  r: 6.6, s: 6.8, t: 6.6, n: 6.0, l: 5.2, d: 4.0, c: 3.4, m: 2.8, p: 3.1,
  g: 2.6, h: 2.8, b: 2.2, y: 2.1, f: 1.6, w: 1.5, k: 1.7, v: 1.1,
  x: 0.35, j: 0.3, z: 0.35, qu: 0.4,
};

export const LETTERS = Object.keys(WEIGHTS);
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const RARE = new Set(['x', 'j', 'z', 'qu']);

const VOWEL_TARGET = 0.41;

// Pairs that turn up often inside short everyday words.
const PAIRS = (
  'th he in er an re on at en nd ti es or te ed is it al ar st to nt ng se ha ' +
  'as ou io le ve co me de hi ri ro ic ne ea ra ce li ch ll be ma si om ur ' +
  'ca el ta la ns di fo ho pe ec pr no ct us ac ot il tr ly nc et ut ss so ' +
  'rs un lo wa ge ie wh ee wi em ad ol rt po we na ul ni ts mo ow pa im mi ' +
  'ai sh ir su id os iv ia am fi ci vi pl ig tu ev ld ry mp fe bl ab gh ty ' +
  'op wo sa ay ex ke fr oo av ag if ap gr od bo sp rd do uc bu ei ov by rm ' +
  'ep tt oc fa ef cu rn sc gi da yo cr cl du ga qu ue ff ba ey ls va um pp ' +
  'ua up lu go ht ru ug ds lt pi rc rr eg au ck ew mu br bi pt ak pu ui rg ' +
  'ib tl ny ki rk ys ob mm fu ph og ms ye ud mb ip ub oi rl gu dr hr cc tw ' +
  'ft wn nu af hu nn eo vo rv nf xp gn sm fl iz ok nl my gl aw ju oa eq sy ' +
  'sl ps jo lf nv je nk kn gs dy hy ze ks xt bs ik dd pt sk ek zo za zi ja'
).split(' ');
/** letter -> those that often follow it */
const FRIENDS = {};
for (const [first, second] of PAIRS) FRIENDS[first] = (FRIENDS[first] ?? '') + second;

/** How well letter `a` sits next to letter `b`, 0 to 2. */
export function affinity(a, b) {
  if (!a || !b) return 0;
  return Number(Boolean(FRIENDS[a.at(-1)]?.includes(b[0]))) + Number(Boolean(FRIENDS[b.at(-1)]?.includes(a[0])));
}

/**
 * @param {() => number} random returns 0 to 1
 * @param {string[]} board letters already on the board or on their way
 * @param {(string|null)[]} neighbours letters it will land beside
 * @param {object} [wishes] see RULES in perks.js
 * @param {number} [wishes.vowels] the share of vowels to aim for
 * @param {Object<string, number>} [wishes.more] letter -> times as often
 * @param {string} [wishes.only] the only letters allowed
 * @param {string} [wishes.missing] letters that must not come
 * @param {number} [wishes.help] how strongly to favour friendly neighbours, 0 to 1
 */
export function pickLetter(random, board, neighbours, { vowels: target = VOWEL_TARGET, more = {}, only = '', missing = '', help = 0.6 } = {}) {
  const counts = new Map();
  let vowels = 0;
  let rare = 0;
  let all = 0;
  for (const tile of board) {
    for (const ch of tile === 'qu' ? [tile] : tile) {
      if (ch === JOKER) continue;
      counts.set(ch, (counts.get(ch) || 0) + 1);
      all++;
      if (VOWELS.has(ch)) vowels++;
      if (RARE.has(ch)) rare++;
    }
  }
  const share = all ? vowels / all : target;
  // Lean harder as the board drifts further from the mix to aim for.
  const lean = Math.min(3, Math.max(0.33, Math.exp((target - share) * 7)));
  const usual = (target / (1 - target)) / (VOWEL_TARGET / (1 - VOWEL_TARGET));

  let total = 0;
  const weights = LETTERS.map((ch) => {
    if ((only && !only.includes(ch)) || missing.includes(ch)) return 0;
    const times = more[ch] ?? 1;
    let w = WEIGHTS[ch] * times;
    if (VOWELS.has(ch)) w *= lean * usual;
    if (RARE.has(ch) && times === 1 && rare >= 1) w *= rare >= 2 ? 0 : 0.25;
    w /= 1 + 0.45 * Math.max(0, (counts.get(ch) || 0) - (WEIGHTS[ch] * times) / 4);
    let friendly = 0;
    for (const n of neighbours) friendly += affinity(ch, n);
    w *= 1 + help * friendly;
    total += w;
    return w;
  });

  let roll = random() * total;
  for (let i = 0; i < LETTERS.length; i++) {
    roll -= weights[i];
    if (weights[i] && roll <= 0) return LETTERS[i];
  }
  return missing.includes('e') ? 'a' : 'e';
}
