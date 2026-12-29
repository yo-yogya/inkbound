import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { adaptMonster } from '../src/adapt/adapt.js';
import { parseWordList } from '../src/core/words.js';
import { advanceFight, submitWord } from '../src/core/fight.js';
import { handleKeyInput } from '../src/core/input.js';
import {
  TUTORIAL_TEXT,
  MONSTER_FLAVOUR,
  ATTACK_LINES,
  pickAttackLine,
} from '../src/core/placeholders.js';
import { createRunState, advancePhase, getIntroData } from '../src/core/run.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const PLACEHOLDERS_SOURCE_PATH = resolve(ROOT_DIR, 'src/core/placeholders.js');
const RUN_SOURCE_PATH = resolve(ROOT_DIR, 'src/core/run.js');

const enableWordSet = parseWordList(readFileSync(WORDS_FILE_PATH, 'utf8'));

function typeAndSubmitWord(state, word, wordSet, startMs, getGapMs) {
  let nowMs = startMs;
  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i];
    nowMs += getGapMs(ch, i);
    const keyResult = handleKeyInput(state, ch, wordSet, nowMs);
    expect(keyResult).toEqual({
      handled: true,
      action: 'letter',
      result: null,
    });
  }

  const enterResult = handleKeyInput(state, 'Enter', wordSet, nowMs);
  expect(enterResult.handled).toBe(true);
  expect(enterResult.action).toBe('enter');
  expect(enterResult.result?.accepted).toBe(true);

  return {
    nowMs,
    submitResult: enterResult.result,
  };
}

function expectResetKeys(keys) {
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(97 + i));
  expect(Object.keys(keys)).toEqual(letters);
  for (const letter of letters) {
    const expectedDurability = CONFIG.wear.vowels.includes(letter)
      ? CONFIG.wear.vowelDurability
      : CONFIG.wear.consonantDurability;
    expect(keys[letter]).toEqual({
      letter,
      wear: 0,
      durability: expectedDurability,
      uses: 0,
      totalMs: 0,
      samples: 0,
    });
  }
}

describe('Phase 2 Task 3: placeholders, letter-by-letter typing, and multi-monster run', () => {
  describe('placeholders.js', () => {
    it('exports non-empty TUTORIAL_TEXT and 3 MONSTER_FLAVOUR entries matching CONFIG.monsters (Slime, Ghost, Skeleton)', () => {
      expect(CONFIG.monsters.map((monster) => monster.name)).toEqual([
        'Slime',
        'Ghost',
        'Skeleton',
      ]);

      expect(Array.isArray(TUTORIAL_TEXT)).toBe(true);
      expect(TUTORIAL_TEXT.length).toBeGreaterThan(0);
      for (const line of TUTORIAL_TEXT) {
        expect(typeof line).toBe('string');
        expect(line.trim().length).toBeGreaterThan(0);
      }
      expect(TUTORIAL_TEXT.join('\n')).toContain(CONFIG.monsters[0].name);

      expect(Array.isArray(MONSTER_FLAVOUR)).toBe(true);
      expect(MONSTER_FLAVOUR).toHaveLength(CONFIG.monsters.length);
      expect(MONSTER_FLAVOUR).toHaveLength(3);
      for (let i = 0; i < MONSTER_FLAVOUR.length; i += 1) {
        const flavour = MONSTER_FLAVOUR[i];
        expect(typeof flavour).toBe('string');
        expect(flavour.trim().length).toBeGreaterThan(0);
        expect(flavour.toLowerCase()).toContain(CONFIG.monsters[i].name.toLowerCase());
      }
    });

    it('keeps every attack line across all 3 monsters within [30, 50] characters', () => {
      expect(Array.isArray(ATTACK_LINES)).toBe(true);
      expect(ATTACK_LINES).toHaveLength(CONFIG.monsters.length);
      expect(ATTACK_LINES).toHaveLength(3);

      for (const pool of ATTACK_LINES) {
        expect(Array.isArray(pool)).toBe(true);
        expect(pool.length).toBeGreaterThan(0);
        for (const line of pool) {
          expect(typeof line).toBe('string');
          expect(line.trim()).toBe(line);
          expect(line.length).toBeGreaterThanOrEqual(CONFIG.fight.attackLineMinLength);
          expect(line.length).toBeLessThanOrEqual(CONFIG.fight.attackLineMaxLength);
        }
      }
    });

    it('pickAttackLine is deterministic, clamps out-of-range random values, and falls back on invalid indices', () => {
      for (let monsterIndex = 0; monsterIndex < CONFIG.monsters.length; monsterIndex += 1) {
        const pool = ATTACK_LINES[monsterIndex];
        expect(pickAttackLine(monsterIndex, () => 0)).toBe(pool[0]);
        expect(pickAttackLine(monsterIndex, () => 0.25)).toBe(pool[Math.floor(0.25 * pool.length)]);
        expect(pickAttackLine(monsterIndex, () => 0.5)).toBe(pool[Math.floor(0.5 * pool.length)]);
        expect(pickAttackLine(monsterIndex, () => 0.999999)).toBe(pool[pool.length - 1]);

        expect(pickAttackLine(monsterIndex, () => 0.5)).toBe(
          pickAttackLine(monsterIndex, () => 0.5)
        );

        expect(pickAttackLine(monsterIndex, () => -1)).toBe(pool[0]);
        expect(pickAttackLine(monsterIndex, () => 1)).toBe(pool[pool.length - 1]);
        expect(pickAttackLine(monsterIndex, () => Number.NaN)).toBe(pool[0]);
      }

      const fallbackPool = ATTACK_LINES[0];
      for (const badIndex of [-1, 3, 99, 1.5, Number.NaN, null, '1']) {
        expect(pickAttackLine(badIndex, () => 0)).toBe(fallbackPool[0]);
        expect(pickAttackLine(badIndex, () => 0.999999)).toBe(
          fallbackPool[fallbackPool.length - 1]
        );
      }
    });
  });

  describe('letter-by-letter attack typing (advanceFight in run mode)', () => {
    it('uses every line once per cycle and prevents back-to-back repeats at refill', () => {
      const state = createRunState();
      advancePhase(state);
      advancePhase(state);
      const pool = ATTACK_LINES[0];
      let previous;
      for (const pick of [0, 0.999, 0]) {
        const cycle = new Set();
        for (let i = 0; i < pool.length; i++) {
          advanceFight(state, CONFIG.fight.attackPauseMs, () => pick);
          expect(state.attack.text).not.toBe(previous);
          previous = state.attack.text;
          cycle.add(previous);
          state.attack.blocked = true;
          advanceFight(state, state.attack.totalMs);
        }
        expect(cycle).toEqual(new Set(pool));
      }
    });

    it('populates attack.text with shown === 0 after 1500 ms pause and increments shown per integer 120 ms charMs', () => {
      const state = createRunState();
      advancePhase(state);
      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);

      const rng = () => 0;
      const expectedText = ATTACK_LINES[0][0];
      const charMs = CONFIG.monsters[0].charMs;
      expect(charMs).toBe(120);

      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      expect(state.pauseMs).toBe(0);
      expect(state.attack.text).toBe(expectedText);
      expect(state.attack.shown).toBe(0);
      expect(state.attack.totalMs).toBe(expectedText.length * charMs);
      expect(state.attack.remainingMs).toBe(expectedText.length * charMs);

      advanceFight(state, charMs - 1, rng);
      expect(state.attack.shown).toBe(0);
      advanceFight(state, 1, rng);
      expect(state.attack.shown).toBe(1);

      for (let expectedShown = 2; expectedShown < expectedText.length; expectedShown += 1) {
        advanceFight(state, charMs, rng);
        expect(state.attack.shown).toBe(expectedShown);
      }

      state.hp = CONFIG.fight.unblockedDamage;
      advanceFight(state, charMs, rng);
      expect(state.phase).toBe('lost');
      expect(state.hp).toBe(0);
      expect(state.attack.shown).toBe(expectedText.length);
    });

    it('increments attack.shown accurately for fractional adapted charMs (105 * 255 / 300 = 89.25 ms)', () => {
      const state = createRunState();
      state.monsterIndex = 1;
      state.keys.a.totalMs = 510;
      state.keys.a.samples = 2;
      state.monster = adaptMonster(CONFIG.monsters[1], 1, state.keys);
      expect(state.monster.charMs).toBe(89.25);

      advancePhase(state);
      advancePhase(state);
      const rng = () => 0;
      const expectedText = ATTACK_LINES[1][0];

      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      expect(state.attack.text).toBe(expectedText);
      expect(state.attack.shown).toBe(0);
      expect(state.attack.totalMs).toBe(expectedText.length * 89.25);

      advanceFight(state, 89, rng);
      expect(state.attack.shown).toBe(0);
      advanceFight(state, 0.25, rng);
      expect(state.attack.shown).toBe(1);

      for (let expectedShown = 2; expectedShown < expectedText.length; expectedShown += 1) {
        advanceFight(state, 89.25, rng);
        expect(state.attack.shown).toBe(expectedShown);
      }

      state.hp = CONFIG.fight.unblockedDamage;
      advanceFight(state, 89.25, rng);
      expect(state.phase).toBe('lost');
      expect(state.attack.shown).toBe(expectedText.length);
    });

    it('keeps advancing attack.shown letter-by-letter even when attack.blocked === true', () => {
      const state = createRunState();
      advancePhase(state);
      advancePhase(state);

      const rng = () => 0;
      const expectedText = ATTACK_LINES[0][0];
      const charMs = CONFIG.monsters[0].charMs;

      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      advanceFight(state, charMs * 5, rng);
      expect(state.attack.shown).toBe(5);
      expect(state.attack.blocked).toBe(false);

      const submit = submitWord(state, 'quill', enableWordSet);
      expect(submit).toEqual({ accepted: true, reason: null, damage: 5 });
      expect(state.attack.blocked).toBe(true);
      expect(state.attack.shown).toBe(5);

      for (let expectedShown = 6; expectedShown < expectedText.length; expectedShown += 1) {
        advanceFight(state, charMs, rng);
        expect(state.attack.blocked).toBe(true);
        expect(state.attack.shown).toBe(expectedShown);
      }

      advanceFight(state, charMs, rng);
      expect(state.hp).toBe(CONFIG.fight.playerMaxHp);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);
      expect(state.attack).toEqual({
        text: '',
        shown: 0,
        blocked: false,
        length: 0,
        totalMs: 0,
        remainingMs: 0,
      });
    });
  });

  describe('multi-monster progression and phase transitions', () => {
    it('starts in menu for Slime and transitions menu -> intro -> fight via advancePhase', () => {
      const state = createRunState();

      expect(state.phase).toBe('menu');
      expect(state.monsterIndex).toBe(0);
      expect(state.totalMonsters).toBe(3);
      expect(state.hp).toBe(100);
      expect(state.monster).toEqual({
        name: 'Slime',
        hp: 60,
        maxHp: 60,
        charMs: 120,
        armour: null,
        targets: [],
      });
      expect(state.useAttackLines).toBe(true);

      expect(handleKeyInput(state, 'a', enableWordSet, 1000)).toEqual({
        handled: false,
        action: 'ignored',
        result: null,
      });
      expect(submitWord(state, 'quill', enableWordSet)).toEqual({
        accepted: false,
        reason: 'inactive',
        damage: 0,
      });

      advancePhase(state);
      expect(state.phase).toBe('intro');

      const intro1 = getIntroData(state);
      expect(intro1.isAdapted).toBe(false);
      expect(intro1.monsterIndex).toBe(0);
      expect(intro1.totalMonsters).toBe(3);
      expect(intro1.monster).toBe(state.monster);
      expect(intro1.tutorial).toEqual(TUTORIAL_TEXT);
      expect(intro1.tutorial.length).toBeGreaterThan(0);
      expect(intro1.flavour).toBe(MONSTER_FLAVOUR[0]);
      expect(intro1.flavour.length).toBeGreaterThan(0);

      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(1500);

      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(1500);
    });

    it('completes a full 3-monster run (Slime -> Ghost -> Skeleton) with cumulative stats, resets, adaptation, and won restart', () => {
      const state = createRunState();
      const rng = () => 0;

      advancePhase(state);
      advancePhase(state);

      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      expect(state.attack.text).toBe(ATTACK_LINES[0][0]);
      advanceFight(state, state.attack.totalMs, rng);
      expect(state.hp).toBe(85);
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);

      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      expect(state.pauseMs).toBe(0);

      expect(submitWord(state, 'blorp', enableWordSet)).toEqual({
        accepted: false,
        reason: 'unknown',
        damage: 0,
      });
      expect(state.rejection).toBe('unknown');

      let clockMs = 1000;
      let mSlowDone = false;
      let dSlowDone = false;
      const fight1Words = ['tatter', 'reenter', 'retreat', 'thunderstorms', 'statutes'];
      for (const word of fight1Words) {
        const res = typeAndSubmitWord(state, word, enableWordSet, clockMs, (ch) => {
          if (ch === 'm' && !mSlowDone) {
            mSlowDone = true;
            return 600;
          }
          if (ch === 'd' && !dSlowDone) {
            dSlowDone = true;
            return 480;
          }
          return 240;
        });
        clockMs = res.nowMs;
      }

      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(1);
      expect(state.hp).toBe(100);
      expect(state.chain).toBe(0);
      expect(state.lastLetter).toBeNull();
      expect(state.lastKeyTimeMs).toBeNull();
      expect(state.used.size).toBe(0);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();

      expect(state.monster).toEqual({
        name: 'Ghost',
        hp: 90,
        maxHp: 90,
        charMs: 89.25,
        armour: 't',
        targets: ['m', 'd'],
      });

      expect(state.keys.t.uses).toBe(11);
      expect(state.keys.t.wear).toBe(0);
      expect(state.keys.e.uses).toBe(8);
      expect(state.keys.e.wear).toBe(8);
      expect(state.keys.r.uses).toBe(7);
      expect(state.keys.r.wear).toBe(7);
      expect(state.keys.m.totalMs).toBe(600);
      expect(state.keys.m.samples).toBe(1);
      expect(state.keys.d.totalMs).toBe(480);
      expect(state.keys.d.samples).toBe(1);

      const intro2 = getIntroData(state);
      expect(intro2.isAdapted).toBe(true);
      expect(intro2.tutorial).toEqual([]);
      expect(intro2.flavour).toBe(MONSTER_FLAVOUR[1]);
      expect(intro2.monster).toBe(state.monster);

      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(1500);
      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      expect(state.attack.text).toBe(ATTACK_LINES[1][0]);

      clockMs += 50;
      const samplesBeforeFight2 = Object.values(state.keys).reduce(
        (sum, key) => sum + key.samples,
        0
      );
      expect(samplesBeforeFight2).toBe(40);
      expect(handleKeyInput(state, 's', enableWordSet, clockMs)).toEqual({
        handled: true,
        action: 'letter',
        result: null,
      });
      const samplesAfterFirstFight2Key = Object.values(state.keys).reduce(
        (sum, key) => sum + key.samples,
        0
      );
      expect(samplesAfterFirstFight2Key).toBe(40);
      expect(state.lastKeyTimeMs).toBe(clockMs);

      for (const ch of 'tatutes') {
        clockMs += 230;
        expect(handleKeyInput(state, ch, enableWordSet, clockMs).action).toBe('letter');
      }
      const reusedSubmit = handleKeyInput(state, 'Enter', enableWordSet, clockMs);
      expect(reusedSubmit.result).toEqual({
        accepted: true,
        reason: null,
        damage: 4,
      });
      expect(state.monster.hp).toBe(86);

      let kSlowDone = false;
      const fight2RemainingWords = [
        'sense',
        'essence',
        'eleemosynary',
        'yanking',
        'galvanically',
        'yam',
      ];
      for (const word of fight2RemainingWords) {
        const res = typeAndSubmitWord(state, word, enableWordSet, clockMs, (ch) => {
          if (ch === 'k' && !kSlowDone) {
            kSlowDone = true;
            return 1090;
          }
          return 230;
        });
        clockMs = res.nowMs;
      }

      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(2);
      expect(state.hp).toBe(100);
      expect(state.used.size).toBe(0);
      expect(state.chain).toBe(0);
      expect(state.lastLetter).toBeNull();
      expect(state.lastKeyTimeMs).toBeNull();
      expect(state.keys.e.uses).toBe(17);
      expect(state.keys.t.uses).toBe(14);
      expect(state.monster).toEqual({
        name: 'Skeleton',
        hp: 130,
        maxHp: 130,
        charMs: 75,
        armour: 'e',
        targets: ['k', 'd'],
      });

      const intro3 = getIntroData(state);
      expect(intro3.isAdapted).toBe(true);
      expect(intro3.tutorial).toEqual([]);
      expect(intro3.flavour).toBe(MONSTER_FLAVOUR[2]);

      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(1500);
      advanceFight(state, CONFIG.fight.attackPauseMs, rng);
      expect(state.attack.text).toBe(ATTACK_LINES[2][0]);

      const fight3Words = [
        'photocopying',
        'gynaecology',
        'yachting',
        'gallicizing',
        'glaciological',
        'lymphangiography',
        'yardwork',
      ];
      for (const word of fight3Words) {
        const res = typeAndSubmitWord(state, word, enableWordSet, clockMs, () => 200);
        clockMs = res.nowMs;
      }

      expect(state.monster.hp).toBe(0);
      expect(state.phase).toBe('won');
      expect(state.monsterIndex).toBe(2);

      advancePhase(state);
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.totalMonsters).toBe(3);
      expect(state.hp).toBe(100);
      expect(state.chain).toBe(0);
      expect(state.lastLetter).toBeNull();
      expect(state.lastKeyTimeMs).toBeNull();
      expect(state.used.size).toBe(0);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
      expect(state.monster).toEqual({
        name: 'Slime',
        hp: 60,
        maxHp: 60,
        charMs: 120,
        armour: null,
        targets: [],
      });
      expectResetKeys(state.keys);
      expect(getIntroData(state).isAdapted).toBe(false);
    });

    it("handles mid-run loss in Monster 2 ('lost') and restarts cleanly via advancePhase", () => {
      const state = createRunState();
      const rng = () => 0;

      advancePhase(state);
      advancePhase(state);
      advanceFight(state, CONFIG.fight.attackPauseMs, rng);

      let clockMs = 5000;
      for (const word of ['tatter', 'reenter', 'retreat', 'thunderstorms', 'statutes']) {
        const res = typeAndSubmitWord(state, word, enableWordSet, clockMs, () => 250);
        clockMs = res.nowMs;
      }

      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(1);

      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.monster.targets).toEqual(['t', 'e']);
      for (let attack = 0; attack < 7; attack += 1) {
        advanceFight(state, CONFIG.fight.attackPauseMs, rng);
        if (attack === 6) {
          handleKeyInput(state, 'a', enableWordSet, clockMs + 200);
          handleKeyInput(state, 'b', enableWordSet, clockMs + 400);
          handleKeyInput(state, 'Enter', enableWordSet, clockMs + 400);
          expect(state.input).toBe('ab');
          expect(state.rejection).toBe('short');
        }
        advanceFight(state, state.attack.totalMs, rng);
      }

      expect(state.hp).toBe(0);
      expect(state.phase).toBe('lost');
      expect(state.monsterIndex).toBe(1);
      expect(state.keys.t.wear).toBe(state.keys.t.durability);
      expect(state.keys.e.wear).toBe(state.keys.e.durability);

      advancePhase(state);
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.totalMonsters).toBe(3);
      expect(state.hp).toBe(100);
      expect(state.chain).toBe(0);
      expect(state.lastLetter).toBeNull();
      expect(state.lastKeyTimeMs).toBeNull();
      expect(state.used.size).toBe(0);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
      expect(state.monster).toEqual({
        name: 'Slime',
        hp: 60,
        maxHp: 60,
        charMs: 120,
        armour: null,
        targets: [],
      });
      expectResetKeys(state.keys);

      const restartedIntro = getIntroData(state);
      expect(restartedIntro.isAdapted).toBe(false);
      expect(restartedIntro.tutorial).toEqual(TUTORIAL_TEXT);
      expect(restartedIntro.flavour).toBe(MONSTER_FLAVOUR[0]);

      advancePhase(state);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(1500);
    });
  });

  describe('pure core module constraint (no DOM or real timer calls)', () => {
    it('contains no DOM references or real timer/clock calls in src/core/placeholders.js and src/core/run.js', () => {
      expect(typeof document).toBe('undefined');
      expect(typeof window).toBe('undefined');

      const forbiddenPatterns = [
        /\bdocument\b/,
        /\bwindow\b/,
        /\bHTMLElement\b/,
        /\bHTMLCanvasElement\b/,
        /\bCanvasRenderingContext2D\b/,
        /\bElement\b/,
        /\bquerySelector\b/,
        /\bgetElementById\b/,
        /\bcreateElement\b/,
        /\baddEventListener\b/,
        /\blocalStorage\b/,
        /\bsessionStorage\b/,
        /\bsetTimeout\b/,
        /\bclearTimeout\b/,
        /\bsetInterval\b/,
        /\bclearInterval\b/,
        /\brequestAnimationFrame\b/,
        /\bcancelAnimationFrame\b/,
        /\bDate\.now\b/,
        /\bperformance\.now\b/,
      ];

      for (const sourcePath of [PLACEHOLDERS_SOURCE_PATH, RUN_SOURCE_PATH]) {
        const source = readFileSync(sourcePath, 'utf8');
        for (const pattern of forbiddenPatterns) {
          expect(source).not.toMatch(pattern);
        }
      }
    });
  });
});
