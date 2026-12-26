# Inkbound DEVLOG

## Phase 1, Task 1 — Project Setup (`task/1-project-setup`)

### What changed
- Initialized the project repository in `C:\second\CFH\HUMANE COPY` with `SPEC.md` as the source of truth and created branch `task/1-project-setup`.
- Configured ES modules, Vite (`base: './'` for itch.io HTML5 zip packaging), and Vitest in `package.json` and `vite.config.js`.
- Added minimal `index.html` (`<canvas id="game">`) and `src/main.js` entry stub so `npm run dev` serves cleanly.
- Created `src/config.js` holding every tunable starting number from `SPEC.md`.
- Created role directories: `src/core/`, `src/adapt/`, `src/ui/`, and `public/`.
- Added `tests/smoke.test.js` (QA) verifying `CONFIG`, `vite.config.js`, and folder structure.
- Verified `npm test` (11 passed), `npm run build`, and `npm run dev` (HTTP 200).

### Files changed
- `SPEC.md`
- `DEVLOG.md`
- `.gitignore`
- `package.json`
- `package-lock.json`
- `vite.config.js`
- `index.html`
- `src/config.js`
- `src/main.js`
- `src/core/.gitkeep`, `src/adapt/.gitkeep`, `src/ui/.gitkeep`, `public/.gitkeep`
- `tests/smoke.test.js`

### What is still open
- Phase 1 Tasks 2–5: loading `public/words.txt` and word validation, fight state & countdown logic, keyboard input, and minimal canvas screen.
- Post-Phase 1 features: letter-by-letter attack display, combo chain/repair, key wear & tear, monster adaptation, art, and sound.
- Spec clarifications needed before implementing Tasks 2–5 and Phase 2:
  1. Uppercase / non-`a-z` key handling and whether rejected words clear `state.input`.
  2. Whether a blocked attack finishes typing its line or ends immediately, and whether typing during the 1.5 s pause is allowed / pre-blocks the next attack; whether fights start immediately or after a 1.5 s pause.
  3. Combo edge cases: whether "keeps the chain" increments `chain` when a required letter is broken, whether `chain`/`lastLetter` reset per fight, and whether the 5th-step repair can fix broken keys (plus tie-breaking and wear-vs-repair ordering).
  4. Whether Cracked (`>=70%`) has any gameplay effect beyond visual/audio feedback, and confirmation of 5 total broken keys max (including max 1 vowel) resolved left-to-right.
  5. Adaptation details: whether `uses`/timing track all valid keystrokes or accepted words only, cumulative vs per-fight stats, armour applied after multiplier (`ceil`), global average keypress ms, and excluding 0-sample letters from slowest targets.
  6. Phase transitions (`intro` before Monster 1 vs only Monsters 2–3, advance controls) and Phase 1 placeholder attack length / Monster 1 win condition.

## Phase 1, Task 2 — Word List & Validation (`task/2-word-validation`)

### What changed
- Updated `SPEC.md` with the approved decisions for input handling, attack/pause flow, Phase 1 attack length and Monster 1 win condition, combo/repair/cracked details, and cumulative run stat tracking.
- Downloaded the public-domain ENABLE1 dictionary (`https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt`, 172,823 lines / 172,727 words of length >= 3) into `public/words.txt`.
- Implemented pure, DOM-free word list parsing, loading, and validation in `src/core/words.js` (Gameplay role): `parseWordList` (strips whitespace and `\r`), `loadWordList`, and `validateWord` (`invalid` -> `short` -> `unknown` -> `repeated` -> `valid`).
- Added 14 unit tests in `tests/words.test.js` (QA role) covering `public/words.txt` parsing, whitespace/`\r` stripping, `loadWordList` success/error handling, `validateWord` cases, and the no-DOM constraint.
- Verified `npm test` (25 passed), `npm run build` (`dist/words.txt` bundled), and `npm run dev` (HTTP 200 serving `/words.txt`).

### Files changed
- `SPEC.md`
- `DEVLOG.md`
- `public/words.txt` (removed `public/.gitkeep`)
- `src/core/words.js` (removed `src/core/.gitkeep`)
- `tests/words.test.js`

### What is still open
- Phase 1 Tasks 3–5: fight state & countdown logic, keyboard input, and minimal canvas screen.
- Post-Phase 1 features: letter-by-letter attack display, combo chain/repair, key wear & tear, monster adaptation, art, and sound.
- Remaining minor UI flow details (e.g., whether `intro` displays before Monster 1 as well as Monsters 2–3, and exact `menu`/`intro`/`won`/`lost` advance keys/buttons) to clarify before UI phase work.
