<p align="center">
  <img src="brand/logo.svg" alt="oh so wordy!" width="420">
</p>

A fun and simple unscrambling game. You get seven letters, and your goal is to find every word they can make. There's no score, just a list of blanks to fill in, and an optional timer if you want a challenge.

## How to play

- Make words of three or more letters. Each tile can be used once per word.
- The blanks show how many words are left and how long they are.
- Find every word to finish the puzzle. At least one uses all seven letters.

Drag the tiles to put them in any order. To keep a letter where it is, slide it up into its slot, or press the lock above it. Locked letters stay put when you shuffle or drag other tiles, until you slide them back down, press the lock again, or start a new puzzle.

For a challenge, press the clock to play with a 2-minute timer. It stays on for every new puzzle until you turn it off. When time's up, you can keep playing that puzzle without the timer, or see the words you missed and move on.

Every new puzzle comes in a different ice cream flavor, from mint chip to rainbow sherbert.

Your current puzzle is saved in your browser, so you can close the tab and come back to it.

### Controls

You can click or tap the tiles, or use the keyboard:

| Key | Action |
| --- | --- |
| Letters | Pick tiles |
| Backspace | Remove the last letter |
| Enter | Submit the word |
| Space | Shuffle the unlocked tiles |
| Hold Space | Start a new puzzle |
| Shift + T | Turn the timer on or off (just T between puzzles) |
| Shift + P | Pause or resume the timer |

When time's up, Space keeps playing and Enter shows the words. Press Enter again for the next puzzle.

## Run it locally

Open `index.html` in a browser. The game is plain HTML, CSS, and JavaScript, with nothing to install or build.

## Project structure

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `style.css` | Layout and color schemes |
| `game.js` | Game logic |
| `puzzles.js` | Puzzles and answer words (generated, so don't edit it by hand) |
| `scripts/build_puzzles.py` | Generates `puzzles.js` |
| `data/scowl/` | Source word lists |
| `brand/` | Logos |
| `docs/design-brief.md` | Original design brief |

## Changing the flavors

Each flavor is a block of colors at the top of `style.css`. The game rotates through them in the order of the `SCHEMES` list in `game.js`. To add one, copy a block, give it a new name and colors, and add the name to the list.

## Changing the puzzles

The word list settings are at the top of `scripts/build_puzzles.py`: how common words must be, how many answers a puzzle can have, and which words to avoid. After changing them, rebuild with Python 3 (no packages needed):

```
python3 scripts/build_puzzles.py
```

To keep puzzles fun to finish, the script only keeps sets of letters that make 30 to 50 words. It also skips letters that include an S, since those mostly add plurals.

## Publishing changes

Browsers can hold on to `style.css` and `game.js` for hours. When you change either one, raise both `?v=` numbers in `index.html` so players get the new version right away.

## Credits

- Words come from [SCOWL](http://wordlist.aspell.net/) by Kevin Atkinson. See [its copyright notice](data/scowl/Copyright).
- The typeface is [Nunito](https://fonts.google.com/specimen/Nunito), served by Google Fonts.
- Vibe coded with Claude and ChatGPT.

## License

The code is available under the [MIT License](LICENSE).

The "oh so wordy!" name and logos are not included in that license. This covers the files in `brand/` and the copies of the logos in `index.html`. If you publish your own version, please give it a different name and logo.

The word lists in `data/scowl/`, and the words in `puzzles.js` that come from them, are covered by [SCOWL's own license](data/scowl/Copyright).
