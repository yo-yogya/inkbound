# Inkbound

A browser typing duel on a dying typewriter where **your keyboard is your health bar**.

Built with plain JavaScript (ES modules), HTML5 Canvas, procedural Web Audio, and Vite. No backend and no runtime libraries.

## How to Play

1. Press `Enter` or click the canvas to move from the title screen to each encounter intro and into battle.
2. Type valid English words (`a-z`, at least 3 letters, checked against the bundled ENABLE1 word list) and press `Enter` to submit. Uppercase input is lowercased, non-letter keys are ignored, and `Backspace` edits.
3. Each fight starts with a `1.5 s` pause (typing works, `Enter` does nothing). Once an attack line begins typing, submit at least one valid word before it finishes to block the attack and deal damage. Unblocked attacks deal **15 damage**. Blocked lines finish typing (allowing additional words) before the next `1.5 s` pause.
4. Each word can only be used once per fight. Rejected words deal no penalty, do not reset the combo chain, and leave your input editable.

### Combos & Repairs

- Starting a word with the previous word's **last letter** extends your combo chain.
- Damage multiplier scales from `1.00x` up to `3.00x` (`+0.25x` per chain step), dealing `round(word length * multiplier)` damage.
- Playing any non-chaining valid word resets the chain to `1`. The chain and used-word set reset at the start of each fight.
- If the required starting letter is broken, any starting letter continues the chain.
- Every **5th** chain step repairs the key with the highest wear ratio (including broken keys; ties broken by most uses, then alphabetically) back to full durability, applied after that word's wear and uses.

### Key Wear & Tear

- Every letter in an accepted word (repeats included) adds `1` wear to its key. Key wear persists across the whole run.
- Vowels (`a e i o u`) have **18** durability; consonants have **12**.
- At **70%** wear a key is marked cracked as a warning. At **100%** it breaks, jams on press, and cannot be typed.
- At most **5** keys can break total (and at most **1** vowel); additional hits stop at `durability - 1`.

### Adaptive Enemies

You start each fight with **100 HP**. Defeating all three monsters wins the run:

| Monster | HP | Base Speed |
| --- | ---: | ---: |
| Slime | 60 | 120 ms/char |
| Ghost | 90 | 105 ms/char |
| Skeleton | 130 | 90 ms/char |

Before Ghost and Skeleton, the game adapts using your cumulative key usage and typing speed:

- **Armour:** Your most-used unbroken letter with at least 1 use (ties broken alphabetically). Words containing it deal half damage (rounded up, after the combo multiplier).
- **Speed:** Enemy typing speed scales with your average time between keypresses against a `300 ms` baseline, clamped to `0.8x`–`1.2x` base speed (ignoring gaps over `2000 ms`, `1.0x` with no samples).
- **Targets:** Unblocked attacks add `2` wear to each of your 2 slowest unbroken keys with recorded timing (ties broken by most uses, then alphabetically; respects the broken-key caps).

## Running Locally

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Other scripts:

- `npm test` — run the Vitest suite
- `npm run test:watch` — run Vitest in watch mode
- `npm run build` — build production bundle into `dist/` (`base: './'`)
- `npm run preview` — preview the production build locally

## Project Structure

```text
index.html         Game canvas entry point
vite.config.js     Vite config (relative base './' for static/itch.io hosting)
public/
  words.txt        ENABLE1 word list
  sprites/         CC0 enemy sprites and license notice
src/
  config.js        Tunable game constants
  main.js          Browser entrypoint
  core/            Pure game logic (words, keys, fight state, input, run flow)
  adapt/           Adaptive enemy trait calculation
  ui/              Canvas rendering, sprites, keyboard wiring, Web Audio, loop
tests/             Vitest unit and integration tests
```

## Credits

- **Word list:** Public-domain ENABLE1 dictionary (`public/words.txt`).
- **Enemy sprites:** [Kenney 1-Bit Pack (1.1)](https://www.kenney.nl/assets/1-bit-pack) — CC0 1.0 Universal (`public/sprites/LICENSE.txt`).
