# Inkbound: SPEC

A browser typing duel on a dying typewriter. **Your keyboard is your health bar.**

All numbers are starting values. Change them here first, then in `src/config.js`.

## Stack
Plain JavaScript (ES modules), HTML canvas, Vite, Vitest. No backend, no LLMs, no other runtime libraries. Ships as an HTML5 zip for itch.io, so set `base: './'` in the Vite config.

## Rules

### Words
- Lowercase a-z only, 3 letters or more, checked against the ENABLE word list.
- Enter submits, Backspace edits. A word can be used once per fight.
- A rejected word costs nothing and does not reset the combo.

### Fight
- Player HP: 100, restored before each fight. Key wear carries over for the whole run.
- The monster's attack line types itself out one letter at a time.
- Submitting at least one valid word before the line finishes blocks the attack. Every valid word deals damage.
- An unblocked attack deals 15 damage.
- 1.5 s pause between attacks. Attack lines are 30-50 characters.
- HP 0 ends the run. Beating all 3 monsters wins it.

| Monster | HP | Base ms per character |
|---|---|---|
| 1. Blot | 60 | 120 |
| 2. Smudge | 90 | 105 |
| 3. The Redactor | 130 | 90 |

### Combo
- The chain grows when a word starts with the previous word's last letter.
- multiplier = min(3, 1 + 0.25 × (chain − 1))
- damage = round(word length × multiplier)
- Any other valid word restarts the chain at 1.
- If the required letter's key is broken, the next word may start with any letter and keeps the chain.
- Every 5th chain step fully repairs the most worn key.

### Wear and Tear
- Each letter in an accepted word adds 1 wear to its key, repeats included.
- Durability: 18 for a e i o u, 12 for all others.
- Cracked at 70% wear or more. Broken at 100%: the key does nothing and plays a jam sound.
- At most 5 broken keys, at most 1 of them a vowel. A key over either limit stops at durability − 1.

### It learns
Track for each letter: times used, and average ms since the previous keypress (ignore gaps over 2000 ms).

Before monsters 2 and 3:
- **Armour:** the most used unbroken letter. Words containing it deal half damage, rounded up.
- **Speed:** ms per character = base × clamp(player's average keypress ms / 300, 0.8, 1.2).
- **Target:** unblocked attacks add 2 wear to each of the 2 slowest unbroken letters (same limits as above).

Show the player what the monster learned before the fight starts.

## Data shapes
```js
key     = { letter: 'e', wear: 0, durability: 18, uses: 0, totalMs: 0, samples: 0 }
monster = { name: 'Blot', hp: 60, charMs: 120, armour: null, targets: [] }
attack  = { text: '', shown: 0, blocked: false }
state   = { phase: 'fight', hp: 100, keys: {}, monster, attack,
            chain: 0, lastLetter: null, used: new Set(), input: '' }
```
`phase` is one of `menu`, `intro`, `fight`, `won`, `lost`.

## Folders
```
src/config.js      every number in this file
src/core/          pure game logic, no DOM (Gameplay)
src/adapt/         statistics and monster changes (Adaptation)
src/ui/            canvas, sound, menus (UI/Art)
public/words.txt   ENABLE list
tests/             Vitest (QA)
```

## Phase 1 tasks
1. Set up Vite, Vitest and the folders. Done when `npm run dev` and `npm test` run.
2. Load the word list and validate words. Done when tests cover valid, short, unknown and repeated words.
3. Fight state: damage (length only), monster HP, win and loss. Each attack is a plain countdown of line length × charMs. Done when tests cover a win and a loss.
4. Keyboard input. Done when typing, Backspace and Enter work.
5. Minimal canvas screen: both HP values, input and countdown. Done when monster 1 can be beaten or can win.

Not in Phase 1: letter-by-letter display, combo, wear, adaptation, art and sound.
