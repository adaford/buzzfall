// What a level asks for before it is won. A level says "words 30" or
// "spell honey clover"; this says what counts towards that.
//
// While a level is played its goal is game.s.goal: { type, have, need, ... }.
// The functions that start with "on" are told what happened and move `have`
// along. `helps` says how much a word would do, for the hints: `play` is what
// Game.preview returns. A text can be asked for `short`, for a big line.

/** "one, two and three" */
const list = (words) => words.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** How deep the honey is, from a list of its cells with one entry for each layer. */
const layersOf = (cells) => Math.round(cells.length / new Set(cells).size);

/** 150 seconds as 2:30. A second that has begun counts whole. */
export const clock = (seconds) => `${Math.floor(Math.ceil(seconds) / 60)}:${String(Math.ceil(seconds) % 60).padStart(2, '0')}`;

export const GOALS = {
  words: {
    text: ({ need }) => `Make ${need} words`,
    onWord(goal) { goal.have++; },
  },

  long: {
    text: ({ need, size }) => `Spell ${need} words of ${size}+ letters`,
    onWord(goal, play) { if (play.length >= goal.size) goal.have++; },
    helps: (goal, play) => Number(play.length >= goal.size),
  },

  score: {
    text: ({ need }) => `Score ${need.toLocaleString('en-US')} points`,
    onScore(goal, score) { goal.have = score; },
    helps: (_, play) => play.points * play.times,
  },

  /** Every letter used in a word fills its place in this one. When it is full comes the next. */
  spell: {
    text: ({ words }, short) => `Collect the letters of ${words.length > (short ? 1 : 3) ? `${words.length} words` : list(words).toUpperCase().replace(' AND ', ' and ')}`,
    start(goal) {
      goal.need = goal.words.join('').length;
      goal.at = 0; // which word
      goal.got = Array(goal.words[0].length).fill(false); // which of its letters
    },
    onWord(goal, play) {
      const { at, words, got } = goal;
      play.letters.forEach((letters, i) => {
        for (const letter of letters) {
          const place = [...words[at]].findIndex((ch, k) => ch === letter && !got[k]);
          if (place === -1) continue;
          got[place] = true;
          goal.have++;
          play.filled.push({ place, spot: play.spots[i] });
        }
      });
      if (got.includes(false) || at === words.length - 1) return;
      goal.at++;
      goal.got = Array(words[goal.at].length).fill(false);
    },
    wants: ({ at, words, got }) => [...words[at]].filter((_, k) => !got[k]),
    helps: (goal, play) => new Set(GOALS.spell.wants(goal).filter((letter) => play.text.includes(letter))).size,
  },

  powers: {
    text: ({ need }) => `Make ${need} power letters`,
    onWord(goal, play) { if (play.power) goal.have++; },
    helps: (_, play) => Number(Boolean(play.power)),
  },

  /**
   * Some cells are full of honey. Clearing the letter on top takes off a layer:
   * a cell with two of them is in the list twice.
   */
  wax: {
    text: ({ cells, layers = layersOf(cells) }) => (layers > 1 ? `Clear ${layers} layers of honey` : 'Clear the letters on honey'),
    start(goal) {
      goal.need = goal.cells.length;
      goal.layers = layersOf(goal.cells); // as there are fewer and fewer
    },
    onClear(goal, cells) {
      for (const { col, row } of cells) {
        const i = goal.cells.indexOf(`${col}${row}`);
        if (i !== -1) goal.cells.splice(i, 1);
      }
      goal.have = goal.need - goal.cells.length;
    },
    /** All that is left lies above the letters, so more have to come first. */
    isOutOfReach: ({ cells }, height) => !cells.some((cell) => height(Number(cell[0])) > Number(cell[1])),
    helps: ({ cells }, { spots }) => spots.filter(({ col, row }) => cells.includes(`${col}${row}`)).length,
  },

  /** Baby bees sit among the letters and leave through the floor. */
  babies: {
    text: ({ need }) => `Bring down ${need} baby bee${need === 1 ? '' : 's'}`,
    start(goal) { goal.sent = 0; },
    onHome(goal) { goal.have++; },
    helps(_, { spots }, game) {
      const baby = game.tiles().find(({ tile }) => tile.what === 'baby');
      return spots.filter(({ col, row }) => col === baby?.col && row < baby.row).length;
    },
  },

  hold: {
    text: ({ need }) => `Hold out for ${clock(need)}`,
    onTime(goal, dt) { goal.have = Math.min(goal.need, goal.have + dt); },
  },
};

export const goalText = (goal, short = false) => GOALS[goal.type].text(goal, short);

/** The goal of a level with only this share of it left to do. */
export function smaller(goal, share) {
  const part = (n, step = 1) => Math.max(1, Math.round((n * share) / step)) * step;
  if (goal.words) return { ...goal, words: goal.words.slice(0, part(goal.words.length)) };
  if (goal.cells) return { ...goal, cells: goal.cells.slice(0, part(goal.cells.length)) };
  return { ...goal, need: part(goal.need, { score: 250, hold: 5 }[goal.type]) };
}
