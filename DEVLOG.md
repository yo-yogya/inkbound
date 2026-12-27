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

## Phase 1, Task 3 — Fight State, Damage & Countdown (`task/3-fight-state`)

### What changed
- Implemented pure, DOM-free, timer-free fight state management in `src/core/fight.js` (Gameplay role):
  - `pickAttackLength(randomFn)` selects an integer length in `[30, 50]` using an injectable random function.
  - `createFightState()` initializes Monster 1 (`Blot`, HP `60`, `charMs: 120`), player HP `100`, empty `used` Set, and the initial `1500 ms` fight-start pause.
  - `advanceFight(state, dtMs, randomFn)` steps pause and plain countdown (`length * charMs`) timers from passed-in `dtMs`, applies `15` unblocked damage on completion (`phase: 'lost'` immediately at `0` HP), and transitions completed attacks back into the `1500 ms` pause.
  - `submitWord(state, word, wordSet)` ignores `Enter` during the `1500 ms` pause, validates via `validateWord`, records rejection reasons without penalty, adds accepted words to `state.used`, deals `word.length` damage, sets `attack.blocked = true` while letting the line finish, and immediately sets `phase: 'won'` when Monster 1 reaches `0` HP.
- Added 16 unit tests in `tests/fight.test.js` (QA role) covering initial state, injectable RNG countdowns, pause `Enter` rejection, blocking while the line keeps running, rejected word handling, loss at `0` player HP, immediate win at `0` monster HP, and the no-DOM / no-real-timer constraint.
- Verified `npm test` (41 passed), `npm run build`, and `npm run dev` (HTTP 200).

### Files changed
- `DEVLOG.md`
- `src/core/fight.js`
- `tests/fight.test.js`

### What is still open
- Phase 1 Tasks 4–5: keyboard input handling (`src/core/` or input controller + tests) and minimal canvas screen (`src/ui/`).
- Post-Phase 1 features: letter-by-letter attack display, combo chain/repair, key wear & tear, monster adaptation (`src/adapt/`), art, and sound.
- Minor UI flow details (`menu`/`intro`/`won`/`lost` screen transitions) to clarify before full UI work.

## Phase 1, Task 4 — Keyboard Input (`task/4-keyboard-input`)

### What changed
- Implemented pure, DOM-free keyboard input handling in `src/core/input.js` (Gameplay role):
  - `handleKeyInput(state, keyOrEvent, wordSet)` accepts `a-z` / `A-Z` (lowercased) and `Backspace` during active attacks and the `1500 ms` pause, clearing `state.rejection` on edit.
  - Ignores non-`a-z` keys, modifier shortcuts (`Ctrl`, `Meta`, `Alt`), and inputs outside `'fight'`.
  - Routes `Enter` to `submitWord(state, state.input, wordSet)`: does nothing during the `1500 ms` pause, clears `state.input` on accepted words, and keeps `state.input` editable with `state.rejection` set on rejected words.
- Implemented DOM `'keydown'` listener wiring in `src/ui/keyboard.js` (UI/Art role; removed `src/ui/.gitkeep`):
  - `attachKeyboard(target, getState, getWordSet, onChange)` calls `preventDefault()` on unmodified fight input keys (`a-z`/`A-Z`, `Backspace`, `Enter`), delegates to `handleKeyInput`, triggers `onChange` when handled, and returns a `detach()` cleanup function.
- Added 39 unit tests in `tests/keyboard.test.js` (QA role) covering typing/lowercasing, ignored keys/modifiers, `Backspace`, `Enter` accept/reject/pause cases, end-of-fight ignoring, `attachKeyboard` event/cleanup behavior, and the no-DOM constraint on `src/core/input.js`.
- Verified `npm test` (80 passed), `npm run build`, and `npm run dev` (HTTP 200).

### Files changed
- `DEVLOG.md`
- `src/core/input.js`
- `src/ui/keyboard.js` (removed `src/ui/.gitkeep`)
- `tests/keyboard.test.js`

### What is still open
- Phase 1 Task 5: minimal canvas screen (`src/ui/` + wiring in `src/main.js`) displaying both HP values, input, and countdown so Monster 1 can be beaten or can win.
- Post-Phase 1 features: letter-by-letter attack display, combo chain/repair, key wear & tear, monster adaptation (`src/adapt/`), art, and sound.
- Minor UI flow details (`menu`/`intro`/`won`/`lost` screen transitions) to clarify before full UI work.

## Phase 1, Task 5 — Minimal Canvas Screen & Playable Loop (`task/5-minimal-canvas`)

### What changed
- Updated `index.html` with an `800×500` centered `<canvas id="game">` and `<link rel="icon" href="data:,">` (eliminating the `/favicon.ico` 404 console error).
- Implemented minimal Phase 1 canvas rendering in `src/ui/canvas.js` (UI/Art role):
  - `renderStatus(ctx, message, width, height, isError)` for word-list loading and error feedback.
  - `renderFight(ctx, state, width, height)` showing Monster name & HP (`Blot`, `HP / maxHp`), Player HP (`HP / 100`), pause countdown (`Pause: ...s`), active attack countdown (`Attack: ...s / ...s` + `INCOMING ATTACK` / `BLOCKED`), live `Input: ..._`, `Rejected: ...` reason, and `YOU WIN` / `YOU LOST`.
- Implemented the browser game loop in `src/ui/app.js` (UI/Art role):
  - `startGame(canvas, options)` loads `./words.txt`, creates fight state, attaches keyboard input, runs a `requestAnimationFrame` loop calling `advanceFight` and `renderFight`, and cleans up listeners/RAF on win/loss or `stop()`.
- Wired `src/main.js` to start the game on `<canvas id="game">`.
- Added 16 unit/integration tests in `tests/canvas.test.js` (QA role) covering `renderStatus`, `renderFight`, `startGame` load errors, `stop()` abort/cleanup, and full Monster 1 win and loss paths.
- Playtested the live game at `http://localhost:5173/` in Chrome via Chrome DevTools:
  - Verified 12/12 HTTP 200 requests (including `/words.txt`) and 0 console errors/warnings.
  - Verified pause countdown, active attack countdown, `Rejected: short` & `Rejected: repeated` with editable input, `Backspace` editing, `BLOCKED` status, beating Monster 1 (`YOU WIN`), and losing at `0` HP (`YOU LOST`).

### Files changed
- `DEVLOG.md`
- `index.html`
- `src/main.js`
- `src/ui/canvas.js`
- `src/ui/app.js`
- `tests/canvas.test.js`

### What is still open
- Phase 1 is functionally complete pending merge of `task/5-minimal-canvas` into `main`.
- Post-Phase 1 features: letter-by-letter attack line display, combo chain/multiplier/repair, key wear & tear (cracked/broken limits + jam sound), monster adaptation (`src/adapt/`), multi-monster progression (`Blot` -> `Smudge` -> `The Redactor`), menus/intro/restart flow, art, and sound.
- Minor UX note from Chrome playtest: if `YOU LOST` occurs while `state.input` / `state.rejection` are non-empty, they stay visible on the defeat screen (unchanged for Phase 1; can be cleared/hidden in Phase 2 screen polish if desired).

## Phase 2, Task 1 — Key Wear & Tear + Combo System (`task/6-combo-and-wear`)

### What changed
- Updated `SPEC.md` with confirmed Phase 2 details (broken-key total cap, repair timing after 5th-word wear/uses, adaptation tie-breakers/math/timing reset, and `intro`/`won`/`lost` screen flow).
- Implemented pure, DOM-free key state, durability, wear limits, timing, usage tracking, and repair in `src/core/keys.js` (Gameplay role):
  - `createKeys()`: initializes all 26 `a–z` keys (`18` durability for vowels `a e i o u`, `12` for consonants; `wear`, `uses`, `totalMs`, `samples` at `0`).
  - `isCracked(key)` (`>= 70%`) and `isBroken(key)` (`>= 100%`).
  - `addWear(keys, letters, amount)`: applies wear left-to-right (repeats included), skipping broken keys and capping keys at `durability - 1` when `maxBrokenKeys` (`5`) or `maxBrokenVowels` (`1`) is reached.
  - `recordAcceptedWordUses(keys, word)` and `recordKeyTiming(keys, state, letter, nowMs)` (working `a–z` keys only, ignoring gaps `> 2000 ms`).
  - `repairMostWornKey(keys)`: sets `wear = 0` on the key with highest `wear / durability` ratio (including broken keys; ties: most `uses`, then alphabetical).
- Integrated combo chains (`getComboMultiplier`, broken-letter waiver incrementing `chain`, `round(length × multiplier)` damage), accepted-word `uses`/`wear`, and 5th-step repairs (`5, 10, 15, ...`) into `src/core/fight.js` (Gameplay role).
- Updated `src/core/input.js` (Gameplay role) to jam broken `a–z` keys (`action: 'jammed'`, no input/timing change) and pass `nowMs` timing for working keys.
- Updated `src/ui/keyboard.js` and `src/ui/app.js` (UI/Art role) to pass `nowFn` timestamps through `attachKeyboard`.
- Updated `tests/fight.test.js` (`state.keys` 26-key check) and added 21 tests in `tests/comboWear.test.js` (QA role) covering durability, cracked/broken limits, jamming, timing/usage stats, combo multipliers, waivers, and 5th-step repairs.
- Verified `npm test` (117 passed across 6 files), `npm run build`, and live Chrome playtest confirming chained damage (`57 -> 53 -> 48 -> 43 -> 35 -> 26 -> 16 -> 5 -> 0 YOU WIN`) surviving rejected `blorp` with 0 app console errors.

### Files changed
- `SPEC.md`
- `DEVLOG.md`
- `src/core/keys.js`
- `src/core/fight.js`
- `src/core/input.js`
- `src/ui/keyboard.js`
- `src/ui/app.js`
- `tests/fight.test.js`
- `tests/comboWear.test.js`

### What is still open
- Phase 2 Task 2: Monster adaptation (`src/adapt/adapt.js` — Armour, Speed, Target wear on unblocked attacks for Monsters 2 & 3).
- Phase 2 Task 3: Multi-monster progression (`Blot` -> `Smudge` -> `The Redactor`), letter-by-letter attack lines (`attack.text` / `attack.shown`), and phase transitions (`menu`, `intro`, `fight`, `won`, `lost`).
- Phase 2 Task 4: Full UI/Art & procedural Web Audio (keyboard wear display, combo/adaptation/attack-line rendering, menus/intro/end screens, jam/typewriter sounds).

## Phase 2, Task 2 — Monster Adaptation (`task/7-monster-adaptation`)

### What changed
- Implemented pure, DOM-free monster adaptation logic in `src/adapt/adapt.js` (Adaptation role; removed `src/adapt/.gitkeep`):
  - `pickArmourLetter(keys)`: picks the most-used unbroken letter (`uses > 0`, alphabetical tie-break), or `null`.
  - `computePlayerAverageMs(keys)` and `computeAdaptedCharMs(baseCharMs, keys)`: computes `base × clamp(globalAvgMs / 300, 0.8, 1.2)`, defaulting to `1.0 × base` when `samples === 0`.
  - `pickTargetLetters(keys, count)`: selects up to 2 slowest unbroken letters with `samples > 0` (ties: most `uses`, then alphabetical).
  - `adaptMonster(monsterConfig, monsterIndex, keys)`: leaves Monster 1 (`index 0`) unadapted and adapts Monsters 2 & 3.
- Integrated Armour and Target mechanics into `src/core/fight.js` (Gameplay role):
  - `submitWord`: halves damage rounded up (`Math.ceil(damage / 2)`) *after* combo multiplier when `word` contains `state.monster.armour`.
  - `advanceFight`: adds `2` wear to each letter in `state.monster.targets` via `addWear` whenever an attack finishes unblocked (respecting the max broken key/vowel caps).
- Added 18 unit & integration tests in `tests/adapt.test.js` (QA role) covering Armour selection & post-combo halving, Speed global mean & clamping, Target selection & unblocked `+2` wear with limits, `adaptMonster`, and the no-DOM constraint.
- Verified `npm test` (135 passed across 7 files), `npm run build`, and `npm run dev` (HTTP 200).

### Files changed
- `DEVLOG.md`
- `src/adapt/adapt.js` (removed `src/adapt/.gitkeep`)
- `src/core/fight.js`
- `tests/adapt.test.js`

### What is still open
- Phase 2 Task 3: Multi-monster progression (`Blot` -> `Smudge` -> `The Redactor`), letter-by-letter attack lines (`attack.text` / `attack.shown`), and phase transitions (`menu`, `intro`, `fight`, `won`, `lost`).
- Phase 2 Task 4: Full UI/Art & procedural Web Audio (keyboard wear display, combo/adaptation/attack-line rendering, menus/intro/end screens, jam/typewriter sounds).

## Phase 2, Task 3 — Multi-Monster Run, Attack Lines & Phases (`task/8-run-and-attack-lines`)

### What changed
- Created pure, DOM-free placeholder content in `src/core/placeholders.js` (Gameplay role): `TUTORIAL_TEXT`, `MONSTER_FLAVOUR` (3 entries), `ATTACK_LINES` (4 lines per monster, all `37–42` chars within `[30, 50]`), and `pickAttackLine(monsterIndex, randomFn)`.
- Updated `src/core/fight.js` (Gameplay role):
  - Added `createAttackState`, `resetFightRound`, and optional run parameters (`monsterIndex`, `totalMonsters`, `useAttackLines`, `keys`, `monster`) on `createFightState` (preserving Phase 1 single-monster defaults).
  - Updated `startNextAttack` and `advanceFight` to populate `attack.text` and reveal `attack.shown` one character per `charMs` (including fractional adapted `charMs` via `+ 1e-9` float guard).
  - Updated `submitWord` so defeating Monster 1 or 2 adapts the next monster via `adaptMonster`, restores `hp` to `100`, resets round-scoped fields (`chain`, `lastLetter`, `lastKeyTimeMs`, `used`, `input`, `rejection`), keeps cumulative `keys`, and sets `phase = 'intro'`; defeating Monster 3 sets `phase = 'won'`.
- Created pure run-lifecycle orchestration in `src/core/run.js` (Gameplay role): `createRunState()` (starting on `'menu'`), `advancePhase(state)` (`'menu' -> 'intro' -> 'fight'`, and `'won'/'lost' -> 'intro'` full reset), and `getIntroData(state)`.
- Added 10 unit & full-run integration tests in `tests/run.test.js` (QA role) covering placeholder line bounds, letter-by-letter `attack.shown` stepping, full 3-monster adaptive runs (`Blot -> Smudge -> The Redactor -> won`), mid-run loss, restarts, and no-DOM constraints.
- Verified `npm test` (145 passed across 8 files), `npm run build`, and `npm run dev` (HTTP 200).

### Files changed
- `DEVLOG.md`
- `src/core/placeholders.js`
- `src/core/fight.js`
- `src/core/run.js`
- `tests/run.test.js`

### What is still open
- Phase 2 Task 4: Full UI/Art & procedural Web Audio (`src/ui/` + `src/core/input.js` phase action / click support — wiring `createRunState()`, typewriter keyboard wear visual, letter-by-letter attack line rendering, combo & adaptation intro displays, `menu`/`intro`/`won`/`lost` screens, and Web Audio sound effects) + full Chrome E2E verification.

## Phase 2, Task 4 — Full UI/Art, Typewriter Keyboard, Screens & Sound (`task/9-full-ui-and-audio`)

### What changed
- Updated `index.html` to size `<canvas id="game">` to `800×600` (`cursor: pointer`).
- Updated `src/core/input.js` (Gameplay role) and `src/ui/keyboard.js` (UI/Art role) so unmodified `Enter` advances non-fight phases (`menu -> intro -> fight`, `won`/`lost -> intro`) via `advancePhase(state)`.
- Implemented zero-dependency procedural Web Audio synthesis in `src/ui/sound.js` (UI/Art role): `createSoundController` with `unlock`, `playType`, `playJam`, `playCracked`, `playAccept`, `playReject`, `playRepair`, `playHit`, `playVictory`, and `playDefeat` (graceful no-op fallback when `AudioContext` is absent).
- Upgraded `src/ui/canvas.js` (UI/Art role) across all 5 phases (`menu`, `intro` tutorial and learned `Armour`/`Speed`/`Targets`, `fight` with letter-by-letter attack line, combo/next-letter/repair indicators, active adaptation badges, and 3-row QWERTY wear/cracked/broken keyboard monitor, plus `won`/`lost` summary screens with `Input:`/`Rejected:` hidden).
- Updated `src/ui/app.js` (UI/Art role) to drive `createRunState()`, handle canvas `click` phase navigation, emit transition-diffed audio cues, and manage RAF lifecycle across fights and restarts cleanly.
- Updated `tests/keyboard.test.js` & `tests/canvas.test.js` and added `tests/sound.test.js` (QA role) — 157 tests passing across 9 test files.
- Completed full E2E Chrome DevTools playtest (`menu -> Blot intro/fight -> Smudge intro/fight with learned traits -> The Redactor intro/fight -> YOU WIN -> Play Again restart`) with 17/17 HTTP 200 requests, 0 console errors/warnings, and verified cracked/broken QWERTY visuals.

### Files changed
- `DEVLOG.md`
- `index.html`
- `src/core/input.js`
- `src/ui/keyboard.js`
- `src/ui/sound.js`
- `src/ui/canvas.js`
- `src/ui/app.js`
- `tests/keyboard.test.js`
- `tests/canvas.test.js`
- `tests/sound.test.js`

### What is still open
- Phase 2 and all `SPEC.md` core/adapt/UI/sound features are merged into `main` (`f22424d`).
- User replacement of final monster flavour text, attack lines, and tutorial copy in `src/core/placeholders.js` (currently short placeholders per instructions).
- Optional future polish: adding ARIA/button semantics for `<canvas id="game">` if screen-reader focus is desired, and running `npm run build` / zipping `dist/` for itch.io upload.

## Phase 2, Task 5 — Release Prep & itch.io Packaging (`task/10-package-itch`)

### What changed
- Updated `.gitignore` to ignore `*.zip` build artifacts so generated release archives stay out of Git history.
- Updated `DEVLOG.md` (fixing the stale Task 4 pending-merge note since `task/9-full-ui-and-audio` was merged into `main` at `f22424d`) and synced `AGENT_HANDOFF.md` for repository handoff.
- Re-ran `npm test` (157 passed across 9 files), built `dist/` via `npm run build`, verified `vite preview` serves `/`, `/assets/index-B70JQ9pR.js`, and `/words.txt` with HTTP 200, and packaged `dist/` into `inkbound-html5.zip` (`468,373` bytes) with POSIX forward-slash root entries (`index.html`, `words.txt`, `assets/index-B70JQ9pR.js`).
- Preserved placeholder copy in `src/core/placeholders.js` untouched per rule ("I will write the final versions").

### Files changed
- `.gitignore`
- `AGENT_HANDOFF.md`
- `DEVLOG.md`
- `inkbound-html5.zip` (gitignored release artifact in repo root)

### What is still open
- **Git remote push:** Blocked because no Git remote is configured (`git remote -v` is empty); waiting for remote URL.
- **Final copy swap:** Waiting for user-written tutorial text, monster flavour lines, and `30–50` character attack lines for `src/core/placeholders.js` (rebuild and re-zip `inkbound-html5.zip` once swapped).
- **Optional `<canvas>` accessibility:** Confirm whether to add `role`/`aria-label` on `<canvas id="game">` in `index.html`.
- **Browser preview re-check:** Live Chrome verification on `vite preview` could not run here because Chrome remote debugging (`DevToolsActivePort`) was unavailable (no `src/` files changed since the Chrome E2E pass on `f22424d`).

## Phase 2, Task 6 — Expand & Polish Placeholders (`task/11-polish-placeholders`)

### What changed
- Updated `src/core/placeholders.js` (Gameplay role):
  - Polished 3 `TUTORIAL_TEXT` lines (`69–72` chars, fitting inside the `704px` intro card at `13px` monospace).
  - Polished 3 `MONSTER_FLAVOUR` lines (`65–68` chars, fitting as single centered `15px` monospace lines).
  - Expanded `ATTACK_LINES` from 4 to 8 distinct typewriter/ink-themed lines per monster (`24` unique lines total, `37–43` chars each, strictly within `[30, 50]`).
- Updated `AGENT_HANDOFF.md` and `DEVLOG.md` (Lead role).
- Re-ran `npm test` (157 passed across 9 files), rebuilt `dist/` (`assets/index-CUpEgkTr.js`), verified `vite preview` HTTP `200` on `/`, `/assets/index-CUpEgkTr.js`, and `/words.txt`, and refreshed `inkbound-html5.zip` (`468,652` bytes).

### Files changed
- `AGENT_HANDOFF.md`
- `DEVLOG.md`
- `src/core/placeholders.js`
- `inkbound-html5.zip` (gitignored release artifact in repo root)

### What is still open
- Pending approval to merge `task/11-polish-placeholders` into `main`.
- **Git remote push:** Waiting for confirmation on target repository (`https://github.com/yo-yogya/FOD-fallacy-of-devs.git` already hosts the separate Fallacy of Devs project on `main`).
- Optional `<canvas>` accessibility attributes (`role`/`aria-label`) if desired.

## Phase 2, Task 7 — Canvas Accessibility Polish & Release Zip (`task/12-canvas-a11y`)

### What changed
- Updated `index.html` (Lead) to add `tabindex="0"`, `role="application"`, `aria-label="Inkbound typing duel game"`, and a `:focus-visible` outline on `<canvas id="game">`.
- Updated `tests/smoke.test.js` (QA role) to verify the `<canvas id="game">` accessibility attributes and inline favicon in `index.html` (12 tests in `tests/smoke.test.js`, 158 tests total).
- Updated `AGENT_HANDOFF.md` and `DEVLOG.md` (Lead).
- Verified `npm test` (158 passed across 9 files), `npm run build` (`dist/index.html` 771 B, `dist/assets/index-CUpEgkTr.js` 28,771 B, `dist/words.txt` 1,916,186 B), `vite preview` HTTP `200` on all 3 assets, and refreshed `inkbound-html5.zip` (`468,735` bytes).

### Files changed
- `AGENT_HANDOFF.md`
- `DEVLOG.md`
- `index.html`
- `tests/smoke.test.js`
- `inkbound-html5.zip` (gitignored release artifact in repo root)

### What is still open
- Pending approval to merge `task/12-canvas-a11y` into `main`.
- **GitHub push:** Waiting for confirmation on whether `"push on main"` means creating a new `yo-yogya/inkbound` repo (public/private) or force-replacing `main` on `https://github.com/yo-yogya/FOD-fallacy-of-devs.git`.
- **Live Chrome preview & itch.io upload:** Blocked locally while Chrome remote debugging (`DevToolsActivePort`) is inactive and `butler` CLI is absent (`inkbound-html5.zip` is ready for browser upload on itch.io).

## Phase 2, Task 8 — Rename Enemies (`Slime`, `Ghost`, `Skeleton`) (`task/13-rename-enemies`)

### What changed
- Updated `SPEC.md` and `src/config.js` (Lead) to rename the 3 enemies to `1. Slime` (`60` HP, `120` ms/char), `2. Ghost` (`90` HP, `105` ms/char), and `3. Skeleton` (`130` HP, `90` ms/char) so they map directly to widely available free character sprite packs.
- Updated `src/core/placeholders.js` (Gameplay role) with matching `TUTORIAL_TEXT` (`Slime`), `MONSTER_FLAVOUR` (`61–65` chars), and `24` unique typewriter-themed `ATTACK_LINES` (`8` per enemy, `40–45` chars each).
- Updated enemy-name assertions across `tests/smoke.test.js`, `tests/fight.test.js`, `tests/adapt.test.js`, `tests/run.test.js`, and `tests/canvas.test.js` (QA role).
- Updated `AGENT_HANDOFF.md` and `DEVLOG.md` (Lead).
- Verified `npm test` (158 passed across 9 files), `npm run build` (`dist/assets/index-DPWUDGSb.js`), `vite preview` HTTP `200` on all 3 assets (with `Slime`/`Ghost`/`Skeleton` present), and refreshed `inkbound-html5.zip` (`468,748` bytes).

### Files changed
- `AGENT_HANDOFF.md`
- `DEVLOG.md`
- `SPEC.md`
- `src/config.js`
- `src/core/placeholders.js`
- `tests/smoke.test.js`
- `tests/fight.test.js`
- `tests/adapt.test.js`
- `tests/run.test.js`
- `tests/canvas.test.js`
- `inkbound-html5.zip` (gitignored release artifact in repo root)

### What is still open
- Pending approval to merge `task/13-rename-enemies` into `main` and push `main` to `origin` (`https://github.com/yo-yogya/inkbound.git`).
- Live Chrome preview verification of the renamed roster could not run because Chrome remote debugging (`DevToolsActivePort`) was inactive.
- Manual upload of `inkbound-html5.zip` to itch.io (`800 × 600` HTML5 embed).

## Phase 2, Task 9 — Free CC0 Character Sprites (`task/14-enemy-sprites`)

### What changed
- Extracted 3 `16×16` transparent CC0 1.0 PNG sprites (`slime.png`, `ghost.png`, `skeleton.png`) from Kenney's 1-Bit Pack (`1bitpack_kenney_1.1/Tilesheet/colored_transparent_packed.png`) into `public/sprites/` along with `public/sprites/LICENSE.txt`.
- Implemented sprite asset loading and rendering in `src/ui/sprites.js` (UI/Art role):
  - `MONSTER_SPRITE_PATHS` (`./sprites/{slime,ghost,skeleton}.png` for `base: './'` itch.io zips).
  - `createSpriteBank` with case-insensitive lookup, `onLoad` redraw trigger, safe Node/error fallback, and `dispose()` cleanup.
  - `drawMonsterSprite` drawing framed nearest-neighbor (`imageSmoothingEnabled = false`) sprites with `dimmed` opacity support and `12×12` pixel-grid `fillRect` fallback silhouettes.
- Updated `src/ui/canvas.js` and `src/ui/app.js` (UI/Art role) to preload `createSpriteBank({ onLoad: draw })` and render enemy sprites across `menu` (`36×36` roster icons), `intro` (`68×68` top portrait), `fight` (`56×56` header portrait with status border color), and `won`/`lost` headers (`dimmed` on victory), keeping `Input:`/`Rejected:` hidden on end screens and preserving the QWERTY keyboard spacing.
- Added 21 tests in `tests/sprites.test.js` and updated `tests/canvas.test.js` (21 tests) (QA role) covering PNG header/dimensions, `LICENSE.txt`, `createSpriteBank`, `drawMonsterSprite` fallback/dimming/restore, and `startGame` disposal.
- Verified `npm test` (182 passed across 10 files), `npm run build` (`dist/assets/index-D-29qrc_.js` + `dist/sprites/*`), `vite preview` HTTP `200` on all 6 assets (`/`, JS, `words.txt`, and `sprites/*.png`), and refreshed `inkbound-html5.zip` (`471,365` bytes).

### Files changed
- `AGENT_HANDOFF.md`
- `DEVLOG.md`
- `public/sprites/LICENSE.txt`
- `public/sprites/slime.png`
- `public/sprites/ghost.png`
- `public/sprites/skeleton.png`
- `src/ui/sprites.js`
- `src/ui/canvas.js`
- `src/ui/app.js`
- `tests/sprites.test.js`
- `tests/canvas.test.js`
- `inkbound-html5.zip` (gitignored release artifact in repo root)

### What is still open
- Pending approval to merge `task/14-enemy-sprites` into `main` and push `main` to `origin` (`https://github.com/yo-yogya/inkbound.git`).
- Live Chrome preview verification of the sprites could not run because Chrome remote debugging (`DevToolsActivePort`) was inactive.
- Manual upload of `inkbound-html5.zip` to itch.io (`800 × 600` HTML5 embed).
