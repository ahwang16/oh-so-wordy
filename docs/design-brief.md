# Oh So Wordy — Game & Design Brief

## Concept

Oh So Wordy is a simple, cute word unscrambling game centered on discovery and completion.

The player is given the letters of a long word (7+ letters) and must discover every valid word that can be formed from those letters. The inventory of possible words is predetermined and visible as placeholders, so the player always knows how many words remain.

The satisfaction should come from gradually filling out the inventory rather than competing for points or racing against a clock.

## Visual direction

- Simple, no-frills, but still fun and cute.
- Clean and organized rather than heavily decorated.
- Multiple color themes inspired by ice cream flavors.
- Personality should come from color, typography, geometry, and satisfying microinteractions rather than illustrations or mascots.
- Contrast between a lightweight, flat word inventory and chunky, tactile letter controls.

### Color themes

We have been using a strawberry-and-vanilla palette for design exploration:

- Background: `#FFF8EB`
- Primary text: `#68444B`
- Secondary text: `#946B71`
- Letter tile surface: `#F0B7C4`
- Letter tile depth: `#C98A9A`
- Accent: `#CB8C9A`
- Undiscovered placeholders: `#D8C4B8`
- Input area background: `#F6EDDF`

These are provisional colors. Eventually, there should be multiple ice cream-inspired themes, such as mint chocolate chip, pistachio, blueberry, chocolate, and cookies and cream.

The ice cream concept should primarily inform the palettes, not become an overt visual theme.

## Page layout

The main interface consists of three areas:

1. **Header:** Game wordmark and overall completion progress.
2. **Word inventory:** Parallel columns of discovered and undiscovered words, grouped by word length.
3. **Bottom input area:** A text input and action buttons above a straight letter rack, so a thumb on the letters never covers the word.

The input area should remain accessible at the bottom while the inventory can accommodate longer lists of words.

## Word inventory

- Group words by length in parallel columns.
- Each column has a heading indicating the word length (e.g., "3 letters", "4 letters").
- Show individual completion counts for each length category.
- Discovered words appear as plain text, not individual letter tiles.
- Undiscovered words appear as a horizontal sequence of small dots or miniature shapes, one per letter.
- The shape of each placeholder should match the geometry of the larger interactive letter keys. For example, square keys should correspond to miniature square dots.
- Keep placeholders visually lightweight and understated.
- Avoid unnecessary cards, heavy borders, or large gaps between words.
- The inventory should be compact enough to accommodate many possible words.
- Words should have stable positions in the inventory so that discovering a word visibly fills an existing gap.

## Input area

The input area is positioned at the bottom of the interface.

The arrangement is:

```
  [      Word input      ] [ Shuffle ] [ ↑ ]

  [ P ] [ L ] [ A ] [ N ] [ E ] [ T ] [ S ]
```

- Letters are arranged in a single straight horizontal rack.
- The row above the letters contains, in this exact order:
  1. Text input box
  2. Shuffle button with a shuffle icon
  3. Submit button with an upward arrow icon
- The submit icon should point up, not right.
- The input and buttons should collectively align with the width of the letter rack.
- The player should be able to form words by selecting letter keys or typing.

## Letter key design

The preferred base shape is square, although corner radius and styling are still being explored.

There is a preference for raised, three-dimensional keys that feel tactile and satisfying to press.

Potential treatments include:

- Classic raised squares with a darker bottom edge.
- Soft, puffy squares with more rounded corners.
- Retro keyboard keys with an inset face and defined rim.
- Chunky blocks with crisp corners and pronounced depth.
- Subtly beveled keys.

Avoid overly realistic textures or elaborate skeuomorphism. The depth should be simple and stylized.

The letter keys should be the most visually substantial elements of the interface, in contrast to the delicate word inventory.

## Progress and feedback

Potential features and microinteractions:

- Overall progress displayed as "X of Y words found."
- A simple progress bar.
- Per-column completion counts.
- Letter keys physically depress when selected.
- Shuffle animation that rearranges the letter rack.
- A subtle reveal animation when a word is discovered.
- Miniature placeholders could briefly flip into letters before settling into plain text.
- Subtle visual acknowledgment when a word length category is completed.
- A satisfying final animation when every word is discovered.

Animations should be quick, understated, and not interrupt gameplay.

## Design principles

- Completion over competition.
- Discovery over chance.
- Cute through form and color, not decoration.
- Dense inventory, spacious controls.
- Consistent geometry across interface elements.
- Minimal visual clutter.
- Unhurried, intellectually engaging gameplay.

## Decisions

- Minimum accepted word length: 3 letters.
- Language: standard American English.
- Dictionary: SCOWL 2020.12.07, as the only dictionary (no bonus words). Lists are in `data/scowl/`; combine `english-words.*` and `american-words.*` up to size 50.
- Dictionary size cutoff: 50.

## Still to explore

- Wordmark typography and capitalization.
- Interface typography.
- Exact letter key geometry, corner radius, and depth.
- Exact placeholder size and treatment.
- Additional ice cream palettes.
- Responsive inventory layout for smaller screens and large word sets.
- Target number of words per puzzle (30 to 70 suggested, not decided; PLANETS has 142 at size 50).
- Puzzle selection, hints, and other gameplay details.

The visual direction is established, but these remaining details are not finalized. Keep the design flexible enough to experiment with them.
