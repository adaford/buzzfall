# Buzzfall

A phone word game: plain JavaScript modules, no build step, no dependencies.
GitHub Pages serves the root of `main` at https://adaford.github.io/buzzfall/,
so a push to `main` is a release.

## The owner's rules

- Common dictionary words only. Never swap in a Scrabble list: words such as
  "aa" that only work in Scrabble must not count.
- iPhone first. Check changes at phone size, with touch.
- Letters fall, you drag and let go to spell, and a full hive ends the game.
  Longer words earn powers.
- Keep help text to a sentence or two.

## Checking a change

- `node --test` covers the rules, the word list and the list of files in `sw.js`.
- `python -m http.server`, then add `?debug` to the address for `window.buzzfall`
  (the live game, `begin(state)` to set up a board).
- Safari is the target. Nothing may rely on hover, a keyboard or emoji on the
  canvas (Safari misplaces them).

## Good to know

- `game.s` is the whole game as plain JSON and is saved as it is. Give a new
  field a value for older saves in `Game.restore`, as `gifts` has. Raise `v`
  only when old games cannot be carried over: that throws them away.
- The engine never touches the page, and the renderer never changes the game.
- New files that the game loads must be added to `FILES` in `sw.js`.
- The offline copy updates in the background, so an installed game can show the
  old version the first time it is opened after a push.
- `TUNING` in `js/engine.js` sets the difficulty. Speed is tuned for games of
  about 5 to 10 minutes.
