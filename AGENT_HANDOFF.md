# Inkbound — Agent Handoff Document

> **Last updated:** 2026-12-28  
> **Repo root:** `C:\second\CFH\HUMANE COPY`  
> **Base commit:** `main` (`d712223`) — current branch: `task/14-enemy-sprites`  
> **Git remote:** `origin` → `https://github.com/yo-yogya/inkbound.git` (only `main` exists remotely)

---

## 1. Project Overview

**Inkbound** is a browser typing duel on a dying typewriter where **your keyboard is your health bar**.

- **Stack:** Plain JavaScript (ES modules), HTML5 `<canvas>` (`800×600`), Vite (`^8.4.6`, `base: './'` for itch.io HTML5 zip packaging), Vitest (`^5.1.2`).
- **Constraints:** Zero runtime libraries, zero backend, zero LLMs.
- **Source of Truth:** [SPEC.md](./SPEC.md) defines all rules and starting numbers. Every tunable number lives in [src/config.js](./src/config.js). History is logged in [DEVLOG.md](./DEVLOG.md).

---

## 2. Roles, Ownership & Workflow Rules

The Lead agent plans, assigns, and merges. Feature and test code belong strictly to their designated roles:

| Role | Owned Paths | Rules |
|---|---|---|
| **Lead** | Project setup, `index.html`, `src/main.js`, `src/config.js`, `public/`, `DEVLOG.md`, git merges | Plan, assign, verify, log, and merge. Never write feature code outside setup/config. |
| **Gameplay** | `src/core/` | Pure ES modules only. **Zero DOM** (`document`, `window`, `canvas`) and **zero real timers** (`setTimeout`, `setInterval`, `Date.now`, `performance.now`, `requestAnimationFrame`). |
| **Adaptation** | `src/adapt/` | Pure ES modules only. **Zero DOM** and **zero real timers**. |
| **UI / Art** | `src/ui/` | Canvas rendering, DOM event listeners, game loop, and procedural Web Audio. |
| **QA** | `tests/` | Write and run Vitest tests against `SPEC.md`. Report bugs to Lead without fixing `src/`. |

### Mandatory Workflow Rules
1. Read `SPEC.md` completely before coding. If anything is unclear or contradictory, ask the user—do not guess.
2. Work on **one task at a time**, on its own branch created from `main`.
3. Before coding, show the user a **short plan listing the files you will change** and wait for approval.
4. Do not add features, libraries, or rules outside `SPEC.md`.
5. Keep all tunable numbers in `src/config.js` (update `SPEC.md` first if numbers change).
6. Use short placeholders for monster flavour text, attack lines (`30–50` chars), and tutorial text (the user will write final copy).
7. After each task:
   - Run the tests (`npm test`) and the game (`npm run dev` / `npm run build`).
   - Add an entry to `DEVLOG.md` (what changed, which files, what is still open).
   - Explain the change in plain language and tell the user how to check it themselves.
   - **Stop and wait for user approval** before merging to `main` or starting the next task.

---

## 3. Progress & Completed Milestones

Both **Phase 1** (minimal playable vertical slice) and **Phase 2** (full `SPEC.md` feature set) are complete and merged into `main`:

1. **Task 1 — Project Setup (`cfab6fb`)**: Initialized Vite (`base: './'`), Vitest, `index.html`, `src/config.js`, folder layout, and `tests/smoke.test.js`.
2. **Task 2 — Word List & Validation (`ef20de0`, test CRLF fix `61d95cb`)**: Downloaded public-domain ENABLE1 (`172,823` lines / `172,727` words of 3+ letters) into `public/words.txt` from `https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt`; implemented `parseWordList`, `loadWordList`, `validateWord` in `src/core/words.js`.
3. **Task 3 — Fight State & Countdown (`bc6d9c0`)**: Implemented pure time-injected `advanceFight`, `submitWord`, `createFightState`, and injectable-RNG `pickAttackLength` in `src/core/fight.js`.
4. **Task 4 — Keyboard Input (`8a5ba0e`)**: Implemented pure `handleKeyInput` (`src/core/input.js`) and DOM `keydown` listener `attachKeyboard` (`src/ui/keyboard.js`).
5. **Task 5 — Minimal Canvas Screen (`c046c63`)**: Implemented Phase 1 `renderFight`/`renderStatus` (`src/ui/canvas.js`) and `startGame` RAF loop (`src/ui/app.js`); verified Monster 1 win/loss in Chrome.
6. **Task 6 — Key Wear & Tear + Combo (`8c49a52`)**: Implemented 26-key state, durability (`18` vowels / `12` consonants), cracked (`>= 70%`) / broken (`100%`, max `5` total / `1` vowel) limits, jamming, timing/use tracking (`src/core/keys.js`), combo multiplier/waiver/5th-step repairs (`src/core/fight.js`), and `nowFn` timestamp wiring; verified live in Chrome.
7. **Task 7 — Monster Adaptation (`9fa1be8`)**: Implemented `src/adapt/adapt.js` (`Armour`, `Speed`, `Target` for Monsters 2 & 3) and wired Armour damage halving + unblocked Target wear into `src/core/fight.js`.
8. **Task 8 — Multi-Monster Run & Attack Lines (`30c021f`)**: Added placeholder copy (`src/core/placeholders.js`), letter-by-letter `attack.text` / `attack.shown` progression (`src/core/fight.js`), and 3-monster phase state machine `menu -> intro -> fight -> won / lost` (`src/core/run.js`).
9. **Task 9 — Full UI/Art, Typewriter Keyboard & Sound (`f22424d`)**: Added procedural Web Audio (`src/ui/sound.js`), full 5-phase canvas screens + 3-row QWERTY wear monitor (`src/ui/canvas.js`), click/Enter phase navigation & diffed audio cues (`src/ui/app.js`, `src/core/input.js`, `src/ui/keyboard.js`), and completed full 3-monster Chrome E2E playtest.
10. **Task 10 — Release Prep & itch.io Packaging (`d6adb3f`)**: Added `*.zip` to `.gitignore`, synced `DEVLOG.md` & `AGENT_HANDOFF.md`, verified `npm test` + `npm run build` + `vite preview` HTTP 200, and packaged `dist/` into `inkbound-html5.zip` (`468,373` bytes).
11. **Task 11 — Expand & Polish Placeholders (`51cc6fd`)**: Polished `TUTORIAL_TEXT` (`69–72` chars) & `MONSTER_FLAVOUR` (`65–68` chars) and expanded `ATTACK_LINES` to 8 unique lines per monster (`24` total, `37–43` chars each) in `src/core/placeholders.js`, rebuilt `dist/`, and refreshed `inkbound-html5.zip` (`468,652` bytes).
12. **Task 12 — Canvas Accessibility Polish & Release Zip (`a8ea36a`)**: Added `tabindex="0"`, `role="application"`, `aria-label="Inkbound typing duel game"`, and `:focus-visible` style to `<canvas id="game">` in `index.html`, verified via `tests/smoke.test.js`, rebuilt `dist/`, and pushed `main` to `https://github.com/yo-yogya/inkbound.git` (with `main` as sole branch).
13. **Task 13 — Rename Enemies (`Slime`, `Ghost`, `Skeleton`) (`d712223`)**: Renamed monsters in `SPEC.md` and `src/config.js` to `Slime` (60/120), `Ghost` (90/105), and `Skeleton` (130/90) for free-asset replacement; updated `TUTORIAL_TEXT`, `MONSTER_FLAVOUR`, and `24` unique `ATTACK_LINES` (`40–45` chars) in `src/core/placeholders.js` and updated 5 test suites (`smoke`, `fight`, `adapt`, `run`, `canvas`).
14. **Task 14 — Free CC0 Character Sprites (`task/14-enemy-sprites`, pending merge)**: Added Kenney 1-Bit Pack CC0 `16×16` transparent PNGs (`public/sprites/{slime,ghost,skeleton}.png` + `LICENSE.txt`), created `src/ui/sprites.js` (`createSpriteBank`, `drawMonsterSprite` with nearest-neighbor scaling & fallback silhouettes), wired sprites across `menu`/`intro`/`fight`/`won`/`lost` in `src/ui/canvas.js` & `src/ui/app.js`, and added `tests/sprites.test.js` + `tests/canvas.test.js` coverage (`182` tests passing).

---

## 4. Codebase & Module Map

### Root & Config
- `package.json`: `"type": "module"`, scripts `dev`, `build`, `preview`, `test`, `test:watch`.
- `vite.config.js`: `{ base: './' }`.
- `index.html`: `<canvas id="game" width="800" height="600" tabindex="0" role="application" aria-label="Inkbound typing duel game"></canvas>`, blank data favicon, loads `/src/main.js`.
- `src/config.js`: exports `CONFIG` with all numeric tuning constants (`words`, `fight`, `monsters`, `combo`, `wear`, `adapt`).
- `src/main.js`: calls `startGame(document.getElementById('game'))` with `.ready.catch(() => {})`.
- `public/words.txt`: bundled ENABLE1 dictionary.
- `public/sprites/`: CC0 `16×16` transparent PNG sprites (`slime.png`, `ghost.png`, `skeleton.png`) and `LICENSE.txt`.

### `src/core/` (Pure Gameplay Logic — No DOM, No Real Timers)
- `src/core/words.js` — `parseWordList`, `loadWordList`, `validateWord` (check order: `invalid` -> `short` -> `unknown` -> `repeated` -> `valid`, does not mutate `used`).
- `src/core/keys.js` — `isVowel`, `createKeys`, `isBroken`, `isCracked`, `countBroken`, `addWear`, `recordAcceptedWordUses`, `recordKeyTiming`, `repairMostWornKey`.
- `src/core/placeholders.js` — `TUTORIAL_TEXT`, `MONSTER_FLAVOUR`, `ATTACK_LINES` (`40–45` chars each, 8 lines per monster: `Slime`, `Ghost`, `Skeleton`), `pickAttackLine`.
- `src/core/fight.js` — `createAttackState`, `resetFightRound`, `startNextAttack`, `pickAttackLength`, `createFightState`, `getComboMultiplier`, `advanceFight`, `submitWord`.
- `src/core/run.js` — `createRunState`, `advancePhase`, `getIntroData`.
- `src/core/input.js` — `handleKeyInput`.

### `src/adapt/` (Pure Adaptation Logic — No DOM, No Real Timers)
- `src/adapt/adapt.js` — `pickArmourLetter`, `computePlayerAverageMs`, `computeAdaptedCharMs`, `pickTargetLetters`, `adaptMonster`.

### `src/ui/` (Canvas, Input Wiring, Loop & Sound)
- `src/ui/keyboard.js` — `attachKeyboard` (handles `keydown`, `preventDefault` for fight keys and non-fight `Enter`, passes `nowFn()`).
- `src/ui/sound.js` — `createSoundController` (procedural Web Audio API synthesis with safe no-op fallback).
- `src/ui/sprites.js` — `MONSTER_SPRITE_PATHS`, `createSpriteBank`, `drawMonsterSprite` (nearest-neighbor pixel scaling + fallback silhouettes).
- `src/ui/canvas.js` — `renderStatus`, `renderFight` (aliased as `renderGame`) rendering `menu`, `intro`, `fight` (letter-by-letter line, combo, QWERTY wear/cracked/broken keycaps, monster portrait), `won`, and `lost`.
- `src/ui/app.js` — `startGame` driving `createRunState()`, sprite preloading, canvas `click` phase transitions, transition-diffed audio triggers, and fight-only `requestAnimationFrame` scheduling.

### `tests/` (Vitest Suite)
- `tests/smoke.test.js` (12 tests)
- `tests/words.test.js` (14 tests)
- `tests/fight.test.js` (16 tests)
- `tests/keyboard.test.js` (41 tests)
- `tests/comboWear.test.js` (21 tests)
- `tests/adapt.test.js` (18 tests)
- `tests/run.test.js` (10 tests)
- `tests/sound.test.js` (8 tests)
- `tests/sprites.test.js` (21 tests)
- `tests/canvas.test.js` (21 tests)

---

## 5. Key Design Invariants (Do Not Break)

- **State & time injection:** `advanceFight(state, dtMs, randomFn)` and `handleKeyInput(state, keyOrEvent, wordSet, nowMs)` receive time and RNG explicitly. Never introduce `Date.now`, `performance.now`, `setTimeout`, or DOM globals inside `src/core/` or `src/adapt/` (enforced by tests).
- **Backward-compatible `createFightState()` vs `createRunState()`:** `createFightState()` defaults to `{ monsterIndex: 0, totalMonsters: 1, useAttackLines: false }` for unit tests; the live game calls `createRunState()` (`phase: 'menu'`, `totalMonsters: 3`, `useAttackLines: true`).
- **`submitWord` return shape:** Always returns `{ accepted, reason, damage }` without extra properties, mutating `state` directly (`state.used`, `state.keys`, `state.chain`, `state.monster`, `state.phase`).
- **Settled spec rules:**
  - Every fight starts with a `1500 ms` pause; typing & Backspace work during pauses, `Enter` does nothing (`reason: 'paused'`).
  - Blocked attacks keep typing out to the end of `attack.text`; more words can be submitted until the line ends.
  - Broken-letter combo waiver increments `chain`. `chain`, `lastLetter`, `lastKeyTimeMs`, `used`, `input`, and `rejection` reset between fights; `keys` (`wear`, `uses`, `totalMs`, `samples`) are cumulative across the run.
  - Repair triggers at chain `5, 10, 15, ...` *after* the 5th word's wear and uses, setting `wear = 0` on highest `wear / durability` (exact cross-multiplication, broken keys included; ties: most `uses`, then alphabetical).
  - Max `5` broken keys total and max `1` broken vowel (`durability - 1` cap resolved left-to-right).
  - Armour (`ceil(comboDamage / 2)`) applies *after* the combo multiplier. Speed uses global `sum(totalMs) / sum(samples)` (`1.0 × base` at 0 samples). Targets select up to 2 slowest unbroken letters with `samples > 0`.
  - Float precision guard `+ 1e-9` in `advanceFight` ensures adapted fractional `charMs` reveals characters accurately at exact multiples.

---

## 6. Verified Baseline (As of `task/14-enemy-sprites`)

- **`npm test`:** **10 test files, 182 tests passed (182/182)**.
- **`npm run build`:** Succeeded (`dist/index.html`, `dist/assets/index-D-29qrc_.js` with `./` relative base, `dist/words.txt`, `dist/sprites/{slime,ghost,skeleton}.png` + `LICENSE.txt`).
- **itch.io HTML5 package:** `inkbound-html5.zip` (`471,365` bytes, gitignored) created from `dist/` with POSIX `/` root entries.
- **`npx vite preview`:** Served `/`, `/assets/index-D-29qrc_.js`, `/words.txt`, and `/sprites/{slime,ghost,skeleton}.png` with HTTP `200`.
- **Live Chrome DevTools E2E (last connected on `a8ea36a`):** Completed full playthrough with HTTP `200` and `0` console errors/warnings. *(Chrome remote debugging was unavailable on Task 14.)*

---

## 7. Open Items & Recommended Next Steps

1. **Merge & Push Task 14:** Merge `task/14-enemy-sprites` into `main` once approved, then push `main` to `origin` (`https://github.com/yo-yogya/inkbound.git`).
2. **Live Chrome visual check (optional):** Start Chrome with remote debugging if you want to visually inspect the new `Slime`, `Ghost`, and `Skeleton` sprites live in-browser.
3. **itch.io upload:** Upload `inkbound-html5.zip` to itch.io manually via web (`800 × 600` HTML5 embed).
4. **Optional polish:** Filter `event.repeat` on `Enter` in non-fight phases and add a project `README.md` if desired.
