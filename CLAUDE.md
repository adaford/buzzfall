# Buzzfall

A phone word game: plain JavaScript modules, no build step, no dependencies.
GitHub Pages serves the root of `main` at https://adaford.github.io/buzzfall/,
so a push to `main` is a release.

## The owner's rules

- Common dictionary words only. Never swap in a Scrabble list: words such as
  "aa" that only work in Scrabble must not count. Swear words do count: the owner asked
  for them. They have a `*` in the list, so that no hint ever shows one. Slurs stay out.
- iPhone first. Check changes at phone size, with touch.
- Letters fall, you drag and let go to spell, and a full hive ends the game.
- The next letter must touch the current one. Touching another letter of the word is
  not enough.
- Letters rush in when fewer than about 21 are left, and only up to that many. The
  owner has tried 24 (a bit too many) and 12 (far too few), so move this in small steps.
- Where only words of five letters or more count, letters come clearly slower than on
  the levels around. The owner found one every 0.6 seconds far too hard on level 12.
- A longer word goes, all of it, and a letter near it becomes the special one. No
  letter of the word may stay behind.
- Only words of five letters or more make a special letter, on every level. Nothing
  doubles the score: the owner disliked the "×2" letter that four letters once made.
- A map of levels like Candy Crush. Each level has a goal and a random mixture of
  perks, good and bad. Doing a challenge blows up most of the hive.
- A level has three stars: one for the goal and one for each of its two
  challenges. All three are fixed and shown before it starts. Nothing new comes up
  during a level.
- They stay easy to read all the time, also while a word is being spelled.
- A level takes 2 to 5 minutes, more for the harder ones, and must not be easy.
- It must be plain how to earn each star: before, during and after a level.
- Play on the main menu shows the map at the player's level, and opens nothing.
- Games are never saved. Whoever leaves a level, or Endless, starts afresh the next
  time. Only the stars, the best score and the settings stay.
- Lively menus: things should bounce, pop and shine.
- Keep help text to a sentence or two.

## Checking a change

- `node --test` covers the rules, every perk and level, the word list and the list
  of files in `sw.js`.
- `python -m http.server`, then add `?debug` to the address for `window.buzzfall`:
  `game` is the live one, `openLevel(n)` shows a level, and
  `begin(null, parseLevel('words 9, ends n 2, length 6 | ice slow | 1.8', 20))`
  starts any mixture.
- Safari is the target. Nothing may rely on hover, a keyboard or emoji on the
  canvas (Safari misplaces them).

## Good to know

- There are two kinds of game with one engine: Endless, and levels of the map.
  `game.rules` is what the perks of the level make of the rules in `js/perks.js`.
- `game.s` is the whole game as plain JSON. To set up a board for a check, change a
  copy of it and give that to `buzzfall.begin(state)`.
- `buzzfall.map` in the phone's storage holds the stars. Never lose those: only
  the player's own "Reset progress" on the main menu empties it.
- The engine never touches the page, and the renderer never changes the game. The
  engine tells the page what happened through `game.events`, which `REACT` in
  `js/main.js` turns into pictures and sound.
- A new perk needs an entry in `js/perks.js`, an icon in `js/icons.js` and, if it
  acts by itself, one in `js/happenings.js`.
- A letter at the floor touches only two or three others, so few words go through
  it. Never let a level hang on one of those. That is why a baby bee wriggles past
  the last letter under it.
- After a change to the rules, run `node tools/levels.mjs check`. Simulated people
  play every level, and it says which ones are off. `node tools/levels.mjs write 21 22`
  makes those again: how much is asked, how fast the bees are, and the challenges. At
  its top stands how long a level should take, how many should win it, and how many
  should manage each challenge.
- New files that the game loads must be added to `FILES` in `sw.js`.
- The offline copy updates in the background, so an installed game can show the
  old version the first time it is opened after a push.
- `TUNING` in `js/engine.js` sets the difficulty. Endless is tuned for games of
  about 5 to 10 minutes.
