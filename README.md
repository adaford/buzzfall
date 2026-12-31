# Buzzfall

A word game for your phone. Bees drop letters into the hive. Drag across
touching letters to spell words before it fills up. There is a map of 150
levels, each with its own goal and its own odd rules.

**[Play Buzzfall](https://adaford.github.io/buzzfall/)**

![Buzzfall](icons/share.jpg)

On an iPhone, open the link in Safari, tap Share, then **Add to Home Screen**.
It then plays full screen and works offline. Progress there is kept apart from
Safari's.

## How it plays

Drag through touching letters and let go. Words need three letters or more, and
each letter must touch one you already have, not always the last. Drag back a
letter to undo it. A wrong word costs nothing. When the hive is full you have a
few seconds to make a word, or it is over.

**Levels.** Reach the goal on the card to win: make so many words, score points,
collect the letters of a word, clear the honey, bring down the baby bees. Every
level mixes up to four of 64 **perks**. Green ones help (bombs, lightning, wild
cards), red ones hurt (hardly any vowels, five letters or more, sticky goo) and
purple ones are just strange (upside down, backwards, lights out).

**Challenges.** Now and then a purple challenge shows at the top, such as "End a
word with N" or "Spell an animal". Do it in time and most of the hive blows up.
Finishing a level earns a star, and so does each challenge, up to three.

**Endless.** No goal and no perks. The bees speed up until you lose.

**Powers.** Longer words leave their last letter behind with a power. Use that
letter in a word to set it off. A power caught in a blast goes off too.

| Word length | Power | What it does |
| --- | --- | --- |
| 4 letters | Honey | Doubles the word's points (two honeys ×4, three ×6) |
| 5 letters | Bomb | Pops the letters around it |
| 6 letters | Lightning | Clears three lines through it |
| 7 or more | Queen | Stands for any letter, and clears the hive |

## The words

Only common dictionary words count, so there are no Scrabble oddities like "aa"
or "qat". The list is [data/words.txt](data/words.txt), one word per line in
alphabetical order. Edit it to add or remove a word. A `*` marks a word that
counts but is never given as a hint.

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
| `js/hud.js`, `js/cards.js`, `js/pictures.js` | The row at the top, and the cards |
| `js/audio.js` | Sounds, all made in code |
| `js/main.js` | Screens, touch and the frame loop |
| `js/store.js`, `js/ranks.js` | What the phone remembers, and the titles for stars |
| `tools/` | Makes and tests the levels with simulated players |
| `sw.js` | The offline copy, which updates itself |

### Changing the levels

A level is a line such as `words 12 | ice slow | 1.80`: the goal, the perks and
the seconds between bees. Edit a line by hand, or let the tool make them all
again after a change to the rules:

```
node tools/levels.mjs           # make all 150 (takes some minutes)
node tools/levels.mjs check     # have simulated players try each one
```

## Credits

Words come from the [English Speller Database](https://wordlist.aspell.net) by
Kevin Atkinson and 12dicts by Alan Beale ([notice](data/LICENSE.txt)). The
lettering is [Fredoka](https://github.com/hafontia/Fredoka-One), under the
[SIL Open Font License](fonts/OFL.txt).
