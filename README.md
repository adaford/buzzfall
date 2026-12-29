# Buzzfall

A word game for your phone. Bees drop letters into the hive. Drag across
touching letters to spell words before it fills up.

**[Play Buzzfall](https://adaford.github.io/buzzfall/)**

![Buzzfall](icons/share.jpg)

On an iPhone, open the link in Safari, tap Share, then **Add to Home Screen**.
It then plays full screen and works offline. Scores there are kept apart from
the ones in Safari.

## How it plays

Drag through touching letters and let go. Words need three letters or more, and
each letter must touch one you already have, not always the last. Drag back a
letter to undo it. A wrong word costs nothing.

Longer words leave their last letter behind with a power, and at each new level
a bee brings one as a gift. Use that letter in a word to set it off.

| Word length | Power | What it does |
| --- | --- | --- |
| 4 letters | Honey | Doubles the word's points (two honeys ×4, three ×6) |
| 5 letters | Bomb | Pops the letters around it |
| 6 letters | Lightning | Clears three lines through it |
| 7 or more | Queen | Stands for any letter, and clears the hive |

A power caught in a blast goes off too.

Letters fall into the lowest columns, and the bees speed up each level.
When the hive is full you have up to ten seconds to make a word, or the game is
over. Time you use there comes back slowly.

## The words

Only common dictionary words count, so there are no Scrabble oddities like "aa"
or "qat". The list is [data/words.txt](data/words.txt), one word per line in
alphabetical order. Edit it to add or remove a word. A `*` marks a word that
counts but is never given as a hint.

## Working on it

There is no build step and nothing to install. Pushing to `main` publishes it.

```
python -m http.server     # then open http://localhost:8000
node --test               # rules, word list and file checks (Node 22 or later)
```

| File | What it holds |
| --- | --- |
| `js/engine.js` | The rules, scoring and speed (`TUNING` sets the difficulty) |
| `js/letters.js` | Letter values, and which letter comes next |
| `js/drag.js` | Turning a finger's path into a word |
| `js/lexicon.js` | Looking words up and finding them on the board |
| `js/render.js`, `js/sprites.js` | Drawing |
| `js/audio.js` | Sounds, all made in code |
| `js/main.js` | Screens, touch and the frame loop |
| `js/store.js` | What the phone remembers: settings, best score and the game in progress |
| `sw.js` | The offline copy, which updates itself |

## Credits

Words come from the [English Speller Database](https://wordlist.aspell.net) by
Kevin Atkinson and 12dicts by Alan Beale ([notice](data/LICENSE.txt)). The
lettering is [Fredoka](https://github.com/hafontia/Fredoka-One), under the
[SIL Open Font License](fonts/OFL.txt).
