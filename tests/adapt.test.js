import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { parseWordList } from '../src/core/words.js';
import { createKeys, isBroken, countBroken } from '../src/core/keys.js';
import { createFightState, advanceFight, submitWord } from '../src/core/fight.js';
import {
  pickArmourLetter,
  computePlayerAverageMs,
  computeAdaptedCharMs,
  pickTargetLetters,
  adaptMonster,
} from '../src/adapt/adapt.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const ADAPT_SOURCE_PATH = resolve(ROOT_DIR, 'src/adapt/adapt.js');

const enableWordSet = parseWordList(readFileSync(WORDS_FILE_PATH, 'utf8'));

function createActiveFightState({ monsterIndex = 1, keys = createKeys() } = {}) {
  const state = createFightState();
  state.keys = keys;
  state.monster = adaptMonster(CONFIG.monsters[monsterIndex], monsterIndex, keys);
  advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
  return state;
}

describe('Phase 2 Task 2: adaptive monster learning and fight integration', () => {
  describe('pickArmourLetter()', () => {
    it('returns null when no unbroken key has uses > 0', () => {
      const keys = createKeys();
      expect(pickArmourLetter(keys)).toBeNull();
      expect(pickArmourLetter({})).toBeNull();
      expect(pickArmourLetter(null)).toBeNull();

      keys.e.uses = 15;
      keys.e.wear = keys.e.durability;
      keys.t.uses = 8;
      keys.t.wear = keys.t.durability;
      expect(pickArmourLetter(keys)).toBeNull();
    });

    it('picks the most used unbroken letter, including cracked keys below durability', () => {
      const keys = createKeys();
      keys.t.uses = 7;
      keys.t.wear = 11; // cracked (11/12) but unbroken
      keys.a.uses = 4;
      keys.e.uses = 6;

      expect(pickArmourLetter(keys)).toBe('t');
    });

    it('skips broken keys even when they have higher uses than unbroken keys', () => {
      const keys = createKeys();
      keys.e.uses = 25;
      keys.e.wear = keys.e.durability; // broken (18/18)
      keys.s.uses = 14;
      keys.s.wear = keys.s.durability + 1; // broken
      keys.r.uses = 6;
      keys.r.wear = 5;

      expect(pickArmourLetter(keys)).toBe('r');
    });

    it('breaks equal uses ties alphabetically regardless of property order', () => {
      const keys = createKeys();
      keys.z.uses = 5;
      keys.m.uses = 5;
      keys.b.uses = 5;
      keys.a.uses = 5;
      keys.a.wear = keys.a.durability; // broken, must be ignored

      expect(pickArmourLetter(keys)).toBe('b');

      const reordered = {
        z: { letter: 'z', wear: 0, durability: 12, uses: 3 },
        c: { letter: 'c', wear: 0, durability: 12, uses: 3 },
        k: { letter: 'k', wear: 0, durability: 12, uses: 3 },
      };
      expect(pickArmourLetter(reordered)).toBe('c');
    });
  });

  describe('computePlayerAverageMs() and computeAdaptedCharMs()', () => {
    it('returns null and defaults to 1.0 * baseCharMs when total samples is 0', () => {
      const keys = createKeys();
      keys.a.totalMs = 500; // ignored while samples === 0

      expect(computePlayerAverageMs(keys)).toBeNull();
      expect(computePlayerAverageMs(null)).toBeNull();
      expect(computeAdaptedCharMs(CONFIG.monsters[1].charMs, keys)).toBe(105);
      expect(computeAdaptedCharMs(CONFIG.monsters[2].charMs, keys)).toBe(90);
    });

    it('uses global mean sum(totalMs) / sum(samples) rather than unweighted per-letter mean', () => {
      const keys = createKeys();
      // Per-letter averages: a = 200ms (10 samples), z = 500ms (2 samples)
      // Unweighted mean would be 350ms; global mean is 3000 / 12 = 250ms.
      keys.a.samples = 10;
      keys.a.totalMs = 2000;
      keys.z.samples = 2;
      keys.z.totalMs = 1000;
      keys.q.samples = 0;
      keys.q.totalMs = 9999; // ignored when samples === 0

      expect(computePlayerAverageMs(keys)).toBe(250);
      // 250 / 300 = 5/6 -> 120 * 5/6 = 100 (unweighted 350 would produce 140)
      expect(computeAdaptedCharMs(120, keys)).toBe(100);
    });

    it('clamps speed factor to [0.8, 1.2] and scales intermediate averages', () => {
      const makeTimedKeys = (totalMs, samples = 10) => {
        const keys = createKeys();
        keys.e.totalMs = totalMs;
        keys.e.samples = samples;
        return keys;
      };

      // < 240ms -> clamped to 0.8x
      expect(computeAdaptedCharMs(105, makeTimedKeys(1500, 10))).toBe(84);
      expect(computeAdaptedCharMs(90, makeTimedKeys(1500, 10))).toBe(72);
      // Boundary 240ms -> 0.8x
      expect(computeAdaptedCharMs(105, makeTimedKeys(2400, 10))).toBe(84);

      // Intermediate scaling below baseline (270ms -> 0.9x)
      expect(computeAdaptedCharMs(105, makeTimedKeys(2700, 10))).toBeCloseTo(94.5, 10);
      expect(computeAdaptedCharMs(90, makeTimedKeys(2700, 10))).toBeCloseTo(81, 10);

      // Baseline 300ms -> 1.0x
      expect(computeAdaptedCharMs(105, makeTimedKeys(3000, 10))).toBe(105);
      expect(computeAdaptedCharMs(90, makeTimedKeys(3000, 10))).toBe(90);

      // Intermediate scaling above baseline (330ms -> 1.1x)
      expect(computeAdaptedCharMs(105, makeTimedKeys(3300, 10))).toBeCloseTo(115.5, 10);
      expect(computeAdaptedCharMs(90, makeTimedKeys(3300, 10))).toBeCloseTo(99, 10);

      // Boundary 360ms -> 1.2x
      expect(computeAdaptedCharMs(105, makeTimedKeys(3600, 10))).toBe(126);
      // > 360ms -> clamped to 1.2x
      expect(computeAdaptedCharMs(105, makeTimedKeys(5400, 10))).toBe(126);
      expect(computeAdaptedCharMs(90, makeTimedKeys(5400, 10))).toBe(108);
    });
  });

  describe('pickTargetLetters()', () => {
    it('selects up to 2 slowest unbroken letters with samples > 0 by average ms', () => {
      const keys = createKeys();
      // High totalMs, many samples -> fast average (100ms)
      keys.e.totalMs = 2000;
      keys.e.samples = 20;
      // Slower averages
      keys.q.totalMs = 800;
      keys.q.samples = 2; // 400ms (slowest)
      keys.z.totalMs = 1050;
      keys.z.samples = 3; // 350ms (2nd slowest)
      keys.m.totalMs = 900;
      keys.m.samples = 3; // 300ms (3rd slowest)

      expect(pickTargetLetters(keys)).toEqual(['q', 'z']);
    });

    it('skips broken keys and keys with samples === 0', () => {
      const keys = createKeys();
      keys.x.totalMs = 5000;
      keys.x.samples = 5; // 1000ms, broken
      keys.x.wear = keys.x.durability;

      keys.v.totalMs = 4000;
      keys.v.samples = 0; // ignored despite totalMs/uses
      keys.v.uses = 10;

      keys.j.totalMs = 700;
      keys.j.samples = 2; // 350ms
      keys.k.totalMs = 500;
      keys.k.samples = 2; // 250ms

      expect(pickTargetLetters(keys)).toEqual(['j', 'k']);
    });

    it('breaks equal average-speed ties by highest uses then alphabetical', () => {
      const keys = createKeys();
      // All have 300ms average across differing sample counts
      keys.z.totalMs = 600;
      keys.z.samples = 2;
      keys.z.uses = 4;

      keys.m.totalMs = 900;
      keys.m.samples = 3;
      keys.m.uses = 4;

      keys.b.totalMs = 300;
      keys.b.samples = 1;
      keys.b.uses = 9;

      keys.a.totalMs = 1200;
      keys.a.samples = 4;
      keys.a.uses = 2;

      expect(pickTargetLetters(keys)).toEqual(['b', 'm']);
      expect(pickTargetLetters(keys, 3)).toEqual(['b', 'm', 'z']);
    });

    it('handles fewer than 2 eligible keys and zero/invalid counts', () => {
      const keys = createKeys();
      expect(pickTargetLetters(keys)).toEqual([]);

      keys.k.totalMs = 450;
      keys.k.samples = 1;
      keys.q.totalMs = 900;
      keys.q.samples = 1;
      keys.q.wear = keys.q.durability; // broken

      expect(pickTargetLetters(keys)).toEqual(['k']);
      expect(pickTargetLetters(keys, 0)).toEqual([]);
      expect(pickTargetLetters(null)).toEqual([]);
    });
  });

  describe('adaptMonster()', () => {
    it('leaves Monster 1 (index 0, Slime) unadapted even when player stats exist', () => {
      const keys = createKeys();
      keys.e.uses = 10;
      keys.e.totalMs = 1000;
      keys.e.samples = 10;
      keys.q.uses = 2;
      keys.q.totalMs = 1500;
      keys.q.samples = 3;

      const monster = adaptMonster(CONFIG.monsters[0], 0, keys);
      expect(monster).toEqual({
        name: 'Slime',
        hp: 60,
        maxHp: 60,
        charMs: 120,
        armour: null,
        targets: [],
      });
    });

    it('adapts Monster 2 (Ghost) and Monster 3 (Skeleton) with charMs, armour, and targets', () => {
      const keys = createKeys();
      // Global mean = (2400 + 1000 + 560) / 12 = 3960 / 12 = 330ms -> factor 1.1
      keys.e.uses = 12;
      keys.e.totalMs = 2400; // 240ms
      keys.e.samples = 10;
      keys.q.uses = 3;
      keys.q.totalMs = 1000; // 1000ms (slowest)
      keys.q.samples = 1;
      keys.z.uses = 1;
      keys.z.totalMs = 560; // 560ms (2nd slowest)
      keys.z.samples = 1;

      const ghost = adaptMonster(CONFIG.monsters[1], 1, keys);
      expect(ghost.name).toBe('Ghost');
      expect(ghost.hp).toBe(90);
      expect(ghost.maxHp).toBe(90);
      expect(ghost.charMs).toBeCloseTo(105 * 1.1, 10);
      expect(ghost.armour).toBe('e');
      expect(ghost.targets).toEqual(['q', 'z']);

      const skeleton = adaptMonster(CONFIG.monsters[2], 2, keys);
      expect(skeleton.name).toBe('Skeleton');
      expect(skeleton.hp).toBe(130);
      expect(skeleton.maxHp).toBe(130);
      expect(skeleton.charMs).toBeCloseTo(90 * 1.1, 10);
      expect(skeleton.armour).toBe('e');
      expect(skeleton.targets).toEqual(['q', 'z']);
    });

    it('falls back cleanly on Monsters 2 and 3 when keys have no samples or uses', () => {
      const keys = createKeys();
      expect(adaptMonster(CONFIG.monsters[1], 1, keys)).toEqual({
        name: 'Ghost',
        hp: 90,
        maxHp: 90,
        charMs: 105,
        armour: null,
        targets: [],
      });
      expect(adaptMonster(CONFIG.monsters[2], 2, keys)).toEqual({
        name: 'Skeleton',
        hp: 130,
        maxHp: 130,
        charMs: 90,
        armour: null,
        targets: [],
      });
    });
  });

  describe('fight integration: armour damage reduction and target wear', () => {
    it('halves damage rounded up AFTER combo multiplier only when word contains monster.armour', () => {
      const keys = createKeys();
      keys.t.uses = 10;
      const state = createActiveFightState({ monsterIndex: 1, keys });
      expect(state.monster.armour).toBe('t');
      expect(state.monster.hp).toBe(90);

      // Chain 1: 'care' (4 letters, no 't') -> round(4 * 1.0) = 4 (full damage)
      expect(submitWord(state, 'care', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 4,
      });
      expect(state.chain).toBe(1);
      expect(state.monster.hp).toBe(86);

      // Chain 2: 'eat' (3 letters, contains 't') -> round(3 * 1.25) = 4 -> ceil(4 / 2) = 2
      expect(submitWord(state, 'eat', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 2,
      });
      expect(state.chain).toBe(2);
      expect(state.monster.hp).toBe(84);

      // Chain 3: 'top' (3 letters, contains 't') -> round(3 * 1.5) = 5 -> ceil(5 / 2) = 3
      expect(submitWord(state, 'top', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 3,
      });
      expect(state.chain).toBe(3);
      expect(state.monster.hp).toBe(81);

      // Chain 4: 'pen' (3 letters, no 't') -> round(3 * 1.75) = 5 (full damage)
      expect(submitWord(state, 'pen', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 5,
      });
      expect(state.chain).toBe(4);
      expect(state.monster.hp).toBe(76);

      // Reset chain: 'tot' (3 letters, repeated 't') -> round(3 * 1.0) = 3 -> ceil(3 / 2) = 2 (halved once)
      expect(submitWord(state, 'tot', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 2,
      });
      expect(state.chain).toBe(1);
      expect(state.monster.hp).toBe(74);
    });

    it('adds 2 wear to each target on unblocked attacks and 0 wear on blocked attacks', () => {
      const keys = createKeys();
      keys.q.totalMs = 900;
      keys.q.samples = 2; // 450ms
      keys.z.totalMs = 800;
      keys.z.samples = 2; // 400ms

      const state = createActiveFightState({ monsterIndex: 1, keys });
      expect(state.monster.targets).toEqual(['q', 'z']);
      const attackDuration = state.attack.totalMs;

      // Unblocked attack finishes -> -15 HP and +2 wear to 'q' and 'z'
      advanceFight(state, attackDuration, () => 0);
      expect(state.hp).toBe(85);
      expect(state.keys.q.wear).toBe(2);
      expect(state.keys.z.wear).toBe(2);

      // Advance past inter-attack pause, block next attack with a word containing neither 'q' nor 'z'
      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
      const nextDuration = state.attack.totalMs;
      expect(submitWord(state, 'cat', enableWordSet).accepted).toBe(true);
      expect(state.attack.blocked).toBe(true);

      advanceFight(state, nextDuration, () => 0);
      expect(state.hp).toBe(85);
      expect(state.keys.q.wear).toBe(2);
      expect(state.keys.z.wear).toBe(2);

      // Second unblocked attack -> -15 HP and +2 more wear to 'q' and 'z'
      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
      advanceFight(state, state.attack.totalMs, () => 0);
      expect(state.hp).toBe(70);
      expect(state.keys.q.wear).toBe(4);
      expect(state.keys.z.wear).toBe(4);
    });

    it('respects max 1 broken vowel and max 5 broken keys when applying target wear', () => {
      // Case 1: 1 vowel already broken ('a'), targets ['e', 'k'] near durability
      const vowelLimitKeys = createKeys();
      vowelLimitKeys.a.wear = vowelLimitKeys.a.durability; // 1 broken vowel
      vowelLimitKeys.e.wear = 16; // durability 18
      vowelLimitKeys.k.wear = 10; // durability 12

      const vowelState = createActiveFightState({ monsterIndex: 1, keys: vowelLimitKeys });
      vowelState.monster.targets = ['e', 'k'];

      advanceFight(vowelState, vowelState.attack.totalMs, () => 0);
      expect(vowelState.keys.e.wear).toBe(17); // capped at durability - 1
      expect(isBroken(vowelState.keys.e)).toBe(false);
      expect(vowelState.keys.k.wear).toBe(12); // consonant allowed to break
      expect(isBroken(vowelState.keys.k)).toBe(true);
      expect(countBroken(vowelState.keys)).toEqual({ total: 2, vowels: 1 });

      // Case 2: 5 consonants already broken, targets ['e', 'k'] near durability
      const totalLimitKeys = createKeys();
      for (const ch of ['b', 'c', 'd', 'f', 'g']) {
        totalLimitKeys[ch].wear = totalLimitKeys[ch].durability;
      }
      totalLimitKeys.e.wear = 16; // durability 18
      totalLimitKeys.k.wear = 10; // durability 12

      const totalState = createActiveFightState({ monsterIndex: 2, keys: totalLimitKeys });
      totalState.monster.targets = ['e', 'k'];

      advanceFight(totalState, totalState.attack.totalMs, () => 0);
      expect(totalState.keys.e.wear).toBe(17); // capped at durability - 1
      expect(totalState.keys.k.wear).toBe(11); // capped at durability - 1
      expect(isBroken(totalState.keys.e)).toBe(false);
      expect(isBroken(totalState.keys.k)).toBe(false);
      expect(countBroken(totalState.keys)).toEqual({ total: 5, vowels: 0 });

      // Case 3: 0 broken vowels initially, two vowel targets ['e', 'i'] both at 16 -> first breaks, second stops at 17
      const twoVowelKeys = createKeys();
      twoVowelKeys.e.wear = 16;
      twoVowelKeys.i.wear = 16;

      const twoVowelState = createActiveFightState({ monsterIndex: 1, keys: twoVowelKeys });
      twoVowelState.monster.targets = ['e', 'i'];

      advanceFight(twoVowelState, twoVowelState.attack.totalMs, () => 0);
      expect(twoVowelState.keys.e.wear).toBe(18);
      expect(isBroken(twoVowelState.keys.e)).toBe(true);
      expect(twoVowelState.keys.i.wear).toBe(17);
      expect(isBroken(twoVowelState.keys.i)).toBe(false);
      expect(countBroken(twoVowelState.keys)).toEqual({ total: 1, vowels: 1 });
    });
  });

  describe('pure adapt module constraint (no DOM or real timer calls)', () => {
    it('contains no DOM references or real timer/clock calls in src/adapt/adapt.js', () => {
      expect(typeof document).toBe('undefined');
      expect(typeof window).toBe('undefined');

      const source = readFileSync(ADAPT_SOURCE_PATH, 'utf8');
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

      for (const pattern of forbiddenPatterns) {
        expect(source).not.toMatch(pattern);
      }
    });
  });
});
