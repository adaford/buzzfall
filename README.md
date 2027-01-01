# Buzzfall

A word game for your phone. Bees drop letters into the hive. Drag from
letter to letter to spell words before it fills up. There is a map of 150
levels, each with its own goal and its own odd rules.

**[Play Buzzfall](https://adaford.github.io/buzzfall/)**

![Buzzfall](icons/share.jpg)

On an iPhone, open the link in Safari, tap Share, then **Add to Home Screen**.
It then plays full screen and works offline. Progress there is kept apart from
Safari's.

## How it plays

Drag from letter to letter and let go. Words need three letters or more, and each
letter must touch the one before it. Drag back to undo. A wrong word costs
nothing. When the hive is full you have a few seconds to make a word, or it is
over.

**Levels.** Each has a goal: make so many words, score points, collect the
letters of some words, clear the honey, bring down the baby bees. It also mixes
up to four of 63 **perks**. Green ones help (bombs, lightning, wild cards), red
ones hurt (hardly any vowels, five letters or more, sticky goo) and purple ones
are just strange (upside down, backwards, lights out). A level takes two to five
minutes, and they get harder as you go.

**Stars.** A level has three: one for the goal and one for each of two purple
challenges, such as "End 3 words with N" or "Spell 2 animals". You see all three
before you start, and they stay at the top of the board while you play. Doing a
challenge also blows up most of the hive. Reaching the goal ends the level, and
only then are the stars yours, so do the challenges on the way. A star you missed
can be earned another time. **Reset progress** on the main menu starts it all over.

Games are not saved: leave a level, and it starts afresh the next time.

**Endless.** No goal and no perks. Now and then there is a challenge to do in
time, for a big boom. The bees speed up until you lose.

**Powers.** A word of five letters or more turns a letter near it into a power
letter. Use that one in a word to set it off. A power caught in a blast goes off
too.

| Word length | Power | What it does |
| --- | --- | --- |
| 5 letters | Bomb | Pops the letters around it |
| 6 letters | Lightning | Clears three lines through it |
| 7 or more | Queen | Stands for any letter, and clears the hive |

## The words

Only common dictionary words count, so there are no Scrabble oddities like "aa"
or "qat". The list is [data/words.txt](data/words.txt), one word per line in
alphabetical order. Edit it to add or remove a word. A `*` marks a word that
counts but is never given as a hint, such as a swear word.

## Working on it

There is no build step and nothing to install. Pushing to `main` publishes it.

```
python -m http.server     # then open http://localhost:8000
node --test               # rules, levels, word list and file checks (Node 22 or later)
```

| File | What it holds |
| --- | --- |
| `js/engine.js` | The rules, scoring and speed (`TUNING` sets the difficulty) |
| `js/perks.js`, `js/happenings.js` | The perks, and what some of them do every few seconds |
| `js/goals.js`, `js/challenges.js`, `js/topics.js` | What levels and challenges ask for |
| `js/levels.js` | The 150 levels, one a line |
| `js/letters.js`, `js/lexicon.js`, `js/hex.js`, `js/drag.js` | Letters, words, the honeycomb, and turning a finger's path into a word |
| `js/render.js`, `js/sprites.js`, `js/worlds.js` | Drawing the board and its ten worlds |
| `js/map.js`, `js/fx.js`, `js/icons.js` | The map, the effects over everything, and the small pictures |
| `js/hud.js`, `js/cards.js`, `js/pictures.js` | The list at the top of the board, and the cards |
| `js/audio.js` | Sounds, all made in code |
| `js/main.js` | Screens, touch and the frame loop |
| `js/store.js`, `js/ranks.js` | What the phone remembers, and the titles for stars |
| `tools/` | Makes and tests the levels with simulated players |
| `sw.js` | The offline copy, which updates itself |

### Changing the levels

A level is a line such as `words 30, ends n 3, length 7 | ice slow | 1.80`: the
goal and the two challenges, the perks, and the seconds between bees. Edit a line
by hand, or let the tool make them all again after a change to the rules:

```
node tools/levels.mjs check         # have simulated players try each one, and say what is off
node tools/levels.mjs 21 22         # show what it would make of these
node tools/levels.mjs write 21 22   # make only these again
node tools/levels.mjs               # make all 150 (takes about 30 minutes)
```

## Credits

Words come from the [English Speller Database](https://wordlist.aspell.net) by
Kevin Atkinson and 12dicts by Alan Beale ([notice](data/LICENSE.txt)). The
lettering is [Fredoka](https://github.com/hafontia/Fredoka-One), under the
[SIL Open Font License](fonts/OFL.txt).
