// What a level asks for before it is won. A level says "words 12" or
// "spell honey"; this says what counts towards that.
//
// While a level is played its goal is game.s.goal: { type, have, need, ... }.
// The functions that start with "on" are told what happened and move `have`
// along. `helps` says how much a word would do, for the hints: `play` is what
// Game.preview returns.

export const GOALS = {
  words: {
    text: ({ need }) => `Make ${need} words`,
    onWord(goal) { goal.have++; },
  },

  long: {
    text: ({ need, size }) => `Make ${need} words with ${size}+ letters`,
    onWord(goal, play) { if (play.length >= goal.size) goal.have++; },
    helps: (goal, play) => Number(play.length >= goal.size),
  },

  score: {
    text: ({ need }) => `Score ${need.toLocaleString('en-US')} points`,
    onScore(goal, score) { goal.have = score; },
    helps: (_, play) => play.points * play.times,
  },

  /** Every letter used in a word fills its place in this one. */
  spell: {
    text: ({ word }) => `Collect the letters of ${word.toUpperCase()}`,
    start(goal) {
      goal.need = goal.word.length;
      goal.got = Array(goal.need).fill(false);
    },
    onWord(goal, play) {
      play.letters.forEach((letters, i) => {
        for (const letter of letters) {
          const place = [...goal.word].findIndex((ch, k) => ch === letter && !goal.got[k]);
          if (place === -1) continue;
          goal.got[place] = true;
          goal.have++;
          play.filled.push({ place, spot: play.spots[i] });
        }
      });
    },
    wants: (goal) => [...goal.word].filter((_, k) => !goal.got[k]),
    helps: (goal, play) => new Set(GOALS.spell.wants(goal).filter((letter) => play.text.includes(letter))).size,
  },

  powers: {
    text: ({ need }) => `Make ${need} power letters`,
    onWord(goal, play) { if (play.power) goal.have++; },
    helps: (_, play) => Number(Boolean(play.power)),
  },

  /** Some cells are full of honey. Clearing the letter on top clears it. */
  wax: {
    text: () => 'Clear the letters on honey',
    start(goal) { goal.need = goal.cells.length; },
    onClear(goal, cells) {
      const cleared = new Set(cells.map(({ col, row }) => `${col}${row}`));
      goal.cells = goal.cells.filter((cell) => !cleared.has(cell));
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
    text: ({ need }) => `Hold out for ${need} seconds`,
    onTime(goal, dt) { goal.have = Math.min(goal.need, goal.have + dt); },
  },
};

export const goalText = (goal) => GOALS[goal.type].text(goal);
