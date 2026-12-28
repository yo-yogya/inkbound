import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { parseWordList } from '../src/core/words.js';
import {
  createKeys,
  isCracked,
  isBroken,
  countBroken,
  addWear,
  recordKeyTiming,
  repairMostWornKey,
} from '../src/core/keys.js';
import {
  createFightState,
  advanceFight,
  getComboMultiplier,
  submitWord,
} from '../src/core/fight.js';
import { handleKeyInput } from '../src/core/input.js';
import { attachKeyboard } from '../src/ui/keyboard.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const KEYS_SOURCE_PATH = resolve(ROOT_DIR, 'src/core/keys.js');

const enableWordSet = parseWordList(readFileSync(WORDS_FILE_PATH, 'utf8'));
const VOWELS = new Set(CONFIG.wear.vowels);
const ALPHABET = Array.from({ length: 26 }, (_, i) => String.fromCharCode(97 + i));

function createActiveFightState(monsterHp = CONFIG.monsters[0].hp) {
  const state = createFightState();
  advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
  state.monster.hp = monsterHp;
  state.monster.maxHp = monsterHp;
  return state;
}

function createKeyDownEvent(key, modifiers = {}) {
  const event = new Event('keydown', { cancelable: true });
  Object.defineProperties(event, {
    key: { value: key, enumerable: true },
    ctrlKey: { value: Boolean(modifiers.ctrlKey), enumerable: true },
    metaKey: { value: Boolean(modifiers.metaKey), enumerable: true },
    altKey: { value: Boolean(modifiers.altKey), enumerable: true },
    shiftKey: { value: Boolean(modifiers.shiftKey), enumerable: true },
  });
  vi.spyOn(event, 'preventDefault');
  return event;
}

describe('Phase 2 Task 1: combo chains, key wear, and timing/usage tracking', () => {
  describe('createKeys()', () => {
    it('initializes all 26 a-z keys with vowel durability 18, consonant durability 12, and zero stats', () => {
      const keys = createKeys();

      expect(Object.keys(keys)).toEqual(ALPHABET);

      for (const letter of ALPHABET) {
        const expectedDurability = VOWELS.has(letter) ? 18 : 12;
        expect(keys[letter]).toEqual({
          letter,
          wear: 0,
          durability: expectedDurability,
          uses: 0,
          totalMs: 0,
          samples: 0,
        });
      }
    });

    it('returns independent key maps across calls', () => {
      const first = createKeys();
      const second = createKeys();

      first.a.wear = 5;
      first.b.uses = 3;

      expect(second.a.wear).toBe(0);
      expect(second.b.uses).toBe(0);
    });
  });

  describe('isCracked() and isBroken()', () => {
    it('detects cracked threshold at >= 70% wear', () => {
      expect(isCracked({ wear: 0, durability: 12 })).toBe(false);
      expect(isCracked({ wear: 8, durability: 12 })).toBe(false);
      expect(isCracked({ wear: 9, durability: 12 })).toBe(true);
      expect(isCracked({ wear: 12, durability: 12 })).toBe(true);

      expect(isCracked({ wear: 12, durability: 18 })).toBe(false);
      expect(isCracked({ wear: 13, durability: 18 })).toBe(true);
      expect(isCracked({ wear: 18, durability: 18 })).toBe(true);

      expect(isCracked({ wear: 6, durability: 10 })).toBe(false);
      expect(isCracked({ wear: 7, durability: 10 })).toBe(true);

      expect(isCracked(null)).toBe(false);
      expect(isCracked(undefined)).toBe(false);
    });

    it('detects broken threshold at 100% wear', () => {
      expect(isBroken({ wear: 11, durability: 12 })).toBe(false);
      expect(isBroken({ wear: 12, durability: 12 })).toBe(true);

      expect(isBroken({ wear: 17, durability: 18 })).toBe(false);
      expect(isBroken({ wear: 18, durability: 18 })).toBe(true);

      expect(isBroken(null)).toBe(false);
      expect(isBroken(undefined)).toBe(false);
    });
  });

  describe('addWear()', () => {
    it('applies +1 wear per letter including repeats and reports threshold crossings', () => {
      const keys = createKeys();
      keys.f.wear = 7;

      const outcome = addWear(keys, 'fluffy');

      expect(keys.f.wear).toBe(10);
      expect(keys.l.wear).toBe(1);
      expect(keys.u.wear).toBe(1);
      expect(keys.y.wear).toBe(1);
      expect(outcome).toEqual({
        newlyCracked: ['f'],
        newlyBroken: [],
      });

      const breakOutcome = addWear(keys, 'ff');
      expect(keys.f.wear).toBe(12);
      expect(isBroken(keys.f)).toBe(true);
      expect(breakOutcome).toEqual({
        newlyCracked: [],
        newlyBroken: ['f'],
      });
    });

    it('enforces max 5 broken keys total and max 1 broken vowel', () => {
      const keysA = createKeys();
      keysA.a.wear = 18;
      keysA.b.wear = 12;
      keysA.c.wear = 12;
      keysA.d.wear = 12;
      keysA.f.wear = 12;
      keysA.g.wear = 11;

      const resA = addWear(keysA, 'g');
      expect(keysA.g.wear).toBe(11);
      expect(isBroken(keysA.g)).toBe(false);
      expect(resA.newlyBroken).toEqual([]);
      expect(countBroken(keysA)).toEqual({ total: 5, vowels: 1 });

      const keysB = createKeys();
      keysB.a.wear = 18;
      keysB.e.wear = 17;

      const resB = addWear(keysB, 'e');
      expect(keysB.e.wear).toBe(17);
      expect(isBroken(keysB.e)).toBe(false);
      expect(resB.newlyBroken).toEqual([]);
      expect(countBroken(keysB)).toEqual({ total: 1, vowels: 1 });

      const keysC = createKeys();
      keysC.b.wear = 12;
      keysC.c.wear = 12;
      keysC.d.wear = 12;
      keysC.f.wear = 12;
      keysC.g.wear = 12;
      keysC.a.wear = 17;

      const resC = addWear(keysC, 'a');
      expect(keysC.a.wear).toBe(17);
      expect(isBroken(keysC.a)).toBe(false);
      expect(resC.newlyBroken).toEqual([]);
      expect(countBroken(keysC)).toEqual({ total: 5, vowels: 0 });
    });

    it('resolves limits left-to-right across letters in a word and caps repeated letters', () => {
      const keys1 = createKeys();
      keys1.b.wear = 12;
      keys1.c.wear = 12;
      keys1.d.wear = 12;
      keys1.f.wear = 12;
      keys1.g.wear = 11;
      keys1.h.wear = 11;

      const res1 = addWear(keys1, 'gh');
      expect(keys1.g.wear).toBe(12);
      expect(keys1.h.wear).toBe(11);
      expect(res1.newlyBroken).toEqual(['g']);

      const keys2 = createKeys();
      keys2.b.wear = 12;
      keys2.c.wear = 12;
      keys2.d.wear = 12;
      keys2.f.wear = 12;
      keys2.g.wear = 11;
      keys2.h.wear = 11;

      const res2 = addWear(keys2, 'hg');
      expect(keys2.h.wear).toBe(12);
      expect(keys2.g.wear).toBe(11);
      expect(res2.newlyBroken).toEqual(['h']);

      const keys3 = createKeys();
      keys3.a.wear = 17;
      keys3.e.wear = 17;

      const res3 = addWear(keys3, 'ea');
      expect(keys3.e.wear).toBe(18);
      expect(keys3.a.wear).toBe(17);
      expect(res3.newlyBroken).toEqual(['e']);

      const keys4 = createKeys();
      keys4.a.wear = 18;
      keys4.b.wear = 12;
      keys4.c.wear = 12;
      keys4.d.wear = 12;
      keys4.f.wear = 12;
      keys4.g.wear = 10;

      addWear(keys4, 'ggg');
      expect(keys4.g.wear).toBe(11);
    });

    it('skips already broken keys without exceeding durability', () => {
      const keys = createKeys();
      keys.b.wear = 12;
      keys.a.wear = 18;

      const res = addWear(keys, 'bbbaac');
      expect(keys.b.wear).toBe(12);
      expect(keys.a.wear).toBe(18);
      expect(keys.c.wear).toBe(1);
      expect(res).toEqual({ newlyCracked: [], newlyBroken: [] });
    });
  });

  describe('broken keys in handleKeyInput() and attachKeyboard()', () => {
    it('returns jammed and leaves input, rejection, and timing untouched', () => {
      const state = createActiveFightState();
      state.keys.a.wear = 18;
      state.input = 'qu';
      state.rejection = 'unknown';
      state.lastKeyTimeMs = 1000;
      state.keys.a.totalMs = 250;
      state.keys.a.samples = 2;

      const lower = handleKeyInput(state, 'a', enableWordSet, 1250);
      expect(lower).toEqual({ handled: true, action: 'jammed', result: null });

      const upper = handleKeyInput(state, { key: 'A', shiftKey: true }, enableWordSet, 1350);
      expect(upper).toEqual({ handled: true, action: 'jammed', result: null });

      expect(state.input).toBe('qu');
      expect(state.rejection).toBe('unknown');
      expect(state.lastKeyTimeMs).toBe(1000);
      expect(state.keys.a.totalMs).toBe(250);
      expect(state.keys.a.samples).toBe(2);
    });

    it('calls preventDefault and onChange on jammed events in attachKeyboard()', () => {
      const target = new EventTarget();
      const state = createActiveFightState();
      state.keys.k.wear = 12;
      state.input = 'in';
      state.rejection = 'short';
      state.lastKeyTimeMs = 500;
      const onChange = vi.fn();
      const nowFn = vi.fn(() => 650);

      const detach = attachKeyboard(target, state, enableWordSet, onChange, nowFn);
      const event = createKeyDownEvent('k');
      target.dispatchEvent(event);

      expect(event.preventDefault).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenLastCalledWith(
        { handled: true, action: 'jammed', result: null },
        state
      );
      expect(state.input).toBe('in');
      expect(state.rejection).toBe('short');
      expect(state.lastKeyTimeMs).toBe(500);
      expect(state.keys.k.totalMs).toBe(0);
      expect(state.keys.k.samples).toBe(0);

      detach();
    });
  });

  describe('timing and usage tracking', () => {
    it('counts uses only for accepted words, never for rejected words, paused Enter, or backspaced letters', () => {
      const state = createFightState();

      handleKeyInput(state, 'c', enableWordSet, 100);
      handleKeyInput(state, 'a', enableWordSet, 200);
      handleKeyInput(state, 'z', enableWordSet, 300);
      handleKeyInput(state, 'Backspace', enableWordSet, 350);
      handleKeyInput(state, 't', enableWordSet, 400);
      expect(state.input).toBe('cat');

      expect(handleKeyInput(state, 'Enter', enableWordSet, 500).result.reason).toBe('paused');
      expect(state.keys.c.uses).toBe(0);
      expect(state.keys.a.uses).toBe(0);
      expect(state.keys.t.uses).toBe(0);
      expect(state.keys.z.uses).toBe(0);

      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);

      handleKeyInput(state, 'z', enableWordSet, 600);
      expect(handleKeyInput(state, 'Enter', enableWordSet, 700).result).toEqual({
        accepted: false,
        reason: 'unknown',
        damage: 0,
      });
      expect(state.keys.z.uses).toBe(0);
      expect(state.keys.c.uses).toBe(0);

      handleKeyInput(state, 'Backspace', enableWordSet, 800);
      expect(handleKeyInput(state, 'Enter', enableWordSet, 900).result.accepted).toBe(true);
      expect(state.keys.c.uses).toBe(1);
      expect(state.keys.a.uses).toBe(1);
      expect(state.keys.t.uses).toBe(1);
      expect(state.keys.z.uses).toBe(0);

      expect(submitWord(state, 'cat', enableWordSet)).toEqual({
        accepted: false,
        reason: 'repeated',
        damage: 0,
      });
      expect(state.keys.c.uses).toBe(1);
      expect(state.keys.a.uses).toBe(1);
      expect(state.keys.t.uses).toBe(1);

      expect(submitWord(state, 'assess', enableWordSet).accepted).toBe(true);
      expect(state.keys.a.uses).toBe(2);
      expect(state.keys.s.uses).toBe(4);
      expect(state.keys.e.uses).toBe(1);
    });

    it('accumulates totalMs and samples for 0 <= gap <= 2000 and ignores > 2000 while updating lastKeyTimeMs', () => {
      const state = createActiveFightState();
      expect(state.lastKeyTimeMs).toBeNull();

      expect(recordKeyTiming(state.keys, state, 'a', 1000)).toBe(true);
      expect(state.lastKeyTimeMs).toBe(1000);
      expect(state.keys.a.totalMs).toBe(0);
      expect(state.keys.a.samples).toBe(0);

      expect(recordKeyTiming(state.keys, state, 'b', 1000)).toBe(true);
      expect(state.lastKeyTimeMs).toBe(1000);
      expect(state.keys.b.totalMs).toBe(0);
      expect(state.keys.b.samples).toBe(1);

      expect(recordKeyTiming(state.keys, state, 'c', 3000)).toBe(true);
      expect(state.lastKeyTimeMs).toBe(3000);
      expect(state.keys.c.totalMs).toBe(2000);
      expect(state.keys.c.samples).toBe(1);

      expect(recordKeyTiming(state.keys, state, 'd', 5001)).toBe(true);
      expect(state.lastKeyTimeMs).toBe(5001);
      expect(state.keys.d.totalMs).toBe(0);
      expect(state.keys.d.samples).toBe(0);

      expect(recordKeyTiming(state.keys, state, 'd', 5351)).toBe(true);
      expect(state.lastKeyTimeMs).toBe(5351);
      expect(state.keys.d.totalMs).toBe(350);
      expect(state.keys.d.samples).toBe(1);

      expect(recordKeyTiming(state.keys, state, 'e', 5000)).toBe(true);
      expect(state.lastKeyTimeMs).toBe(5000);
      expect(state.keys.e.totalMs).toBe(0);
      expect(state.keys.e.samples).toBe(0);
    });

    it('integrates timing and usage tracking through attachKeyboard(..., nowFn)', () => {
      const target = new EventTarget();
      const state = createActiveFightState();
      const times = [100, 350, 750, 2800, 2950, 3100, 3200];
      let idx = 0;
      const nowFn = () => times[idx++];

      const detach = attachKeyboard(target, state, enableWordSet, undefined, nowFn);

      target.dispatchEvent(createKeyDownEvent('c'));
      target.dispatchEvent(createKeyDownEvent('a'));
      target.dispatchEvent(createKeyDownEvent('t'));
      target.dispatchEvent(createKeyDownEvent('x'));
      target.dispatchEvent(createKeyDownEvent('Backspace'));
      target.dispatchEvent(createKeyDownEvent('Enter'));

      expect(state.lastKeyTimeMs).toBe(2800);
      expect(state.keys.c).toMatchObject({ totalMs: 0, samples: 0, uses: 1, wear: 1 });
      expect(state.keys.a).toMatchObject({ totalMs: 250, samples: 1, uses: 1, wear: 1 });
      expect(state.keys.t).toMatchObject({ totalMs: 400, samples: 1, uses: 1, wear: 1 });
      expect(state.keys.x).toMatchObject({ totalMs: 0, samples: 0, uses: 0, wear: 0 });

      detach();
    });
  });

  describe('combo chain, multiplier, waiver, and 5th-step repair', () => {
    it('computes getComboMultiplier() across chains 0..10+', () => {
      expect(getComboMultiplier(-1)).toBe(1);
      expect(getComboMultiplier(0)).toBe(1);
      expect(getComboMultiplier(1)).toBe(1);
      expect(getComboMultiplier(2)).toBe(1.25);
      expect(getComboMultiplier(3)).toBe(1.5);
      expect(getComboMultiplier(4)).toBe(1.75);
      expect(getComboMultiplier(5)).toBe(2);
      expect(getComboMultiplier(6)).toBe(2.25);
      expect(getComboMultiplier(7)).toBe(2.5);
      expect(getComboMultiplier(8)).toBe(2.75);
      expect(getComboMultiplier(9)).toBe(3);
      expect(getComboMultiplier(10)).toBe(3);
      expect(getComboMultiplier(15)).toBe(3);
    });

    it('chains valid words up to 3.0x cap (9+) and resets chain to 1 on non-chaining words', () => {
      const state = createActiveFightState(500);
      const chainWords = [
        { word: 'cat', expectedChain: 1, expectedDamage: 3 },
        { word: 'tab', expectedChain: 2, expectedDamage: 4 },
        { word: 'bat', expectedChain: 3, expectedDamage: 5 },
        { word: 'tap', expectedChain: 4, expectedDamage: 5 },
        { word: 'pat', expectedChain: 5, expectedDamage: 6 },
        { word: 'top', expectedChain: 6, expectedDamage: 7 },
        { word: 'pot', expectedChain: 7, expectedDamage: 8 },
        { word: 'ten', expectedChain: 8, expectedDamage: 8 },
        { word: 'net', expectedChain: 9, expectedDamage: 9 },
        { word: 'tar', expectedChain: 10, expectedDamage: 9 },
        { word: 'rapid', expectedChain: 11, expectedDamage: 15 },
      ];

      for (const { word, expectedChain, expectedDamage } of chainWords) {
        const res = submitWord(state, word, enableWordSet);
        expect(res).toEqual({ accepted: true, reason: null, damage: expectedDamage });
        expect(state.chain).toBe(expectedChain);
        expect(state.lastLetter).toBe(word[word.length - 1]);
      }

      expect(submitWord(state, 'owl', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 3,
      });
      expect(state.chain).toBe(1);
      expect(state.lastLetter).toBe('l');
    });

    it('rounds damage both up and down with Math.round(length * multiplier)', () => {
      const upState = createActiveFightState(200);
      submitWord(upState, 'cat', enableWordSet);
      expect(submitWord(upState, 'tab', enableWordSet).damage).toBe(4);

      const downState = createActiveFightState(200);
      submitWord(downState, 'cat', enableWordSet);
      expect(submitWord(downState, 'tiger', enableWordSet).damage).toBe(6);
    });

    it('leaves chain, lastLetter, uses, and wear untouched on rejected words and paused Enter', () => {
      const state = createActiveFightState(200);
      submitWord(state, 'cat', enableWordSet);
      submitWord(state, 'tab', enableWordSet);
      expect(state.chain).toBe(2);
      expect(state.lastLetter).toBe('b');

      const usesBefore = Object.fromEntries(ALPHABET.map((l) => [l, state.keys[l].uses]));
      const wearBefore = Object.fromEntries(ALPHABET.map((l) => [l, state.keys[l].wear]));

      for (const badWord of ['ab', 'Bad', 'blorp', 'tab']) {
        const res = submitWord(state, badWord, enableWordSet);
        expect(res.accepted).toBe(false);
        expect(state.chain).toBe(2);
        expect(state.lastLetter).toBe('b');
        for (const l of ALPHABET) {
          expect(state.keys[l].uses).toBe(usesBefore[l]);
          expect(state.keys[l].wear).toBe(wearBefore[l]);
        }
      }

      advanceFight(state, state.attack.remainingMs, () => 0);
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);
      expect(submitWord(state, 'bat', enableWordSet)).toEqual({
        accepted: false,
        reason: 'paused',
        damage: 0,
      });
      expect(state.chain).toBe(2);
      expect(state.lastLetter).toBe('b');
      for (const l of ALPHABET) {
        expect(state.keys[l].uses).toBe(usesBefore[l]);
        expect(state.keys[l].wear).toBe(wearBefore[l]);
      }
    });

    it('applies broken-letter waiver only when state.keys[state.lastLetter] is broken', () => {
      const state = createActiveFightState(200);
      submitWord(state, 'cat', enableWordSet);

      state.keys.z.wear = 12;
      expect(submitWord(state, 'ink', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 3,
      });
      expect(state.chain).toBe(1);
      expect(state.lastLetter).toBe('k');

      state.keys.k.wear = 12;
      expect(submitWord(state, 'owl', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 4,
      });
      expect(state.chain).toBe(2);
      expect(state.lastLetter).toBe('l');
    });

    it('repairs highest wear/durability ratio key (including broken keys) with ties by uses then alpha', () => {
      const cleanKeys = createKeys();
      expect(repairMostWornKey(cleanKeys)).toBeNull();

      const ratioKeys = createKeys();
      ratioKeys.a.wear = 13;
      ratioKeys.a.uses = 20;
      ratioKeys.b.wear = 9;
      ratioKeys.b.uses = 1;
      expect(repairMostWornKey(ratioKeys)).toBe('b');
      expect(ratioKeys.b.wear).toBe(0);
      expect(ratioKeys.b.uses).toBe(1);
      expect(ratioKeys.a.wear).toBe(13);

      const brokenKeys = createKeys();
      brokenKeys.e.wear = 17;
      brokenKeys.c.wear = 11;
      brokenKeys.k.wear = 12;
      brokenKeys.k.uses = 5;
      brokenKeys.k.totalMs = 900;
      brokenKeys.k.samples = 3;
      expect(repairMostWornKey(brokenKeys)).toBe('k');
      expect(brokenKeys.k.wear).toBe(0);
      expect(isBroken(brokenKeys.k)).toBe(false);
      expect(brokenKeys.k.uses).toBe(5);
      expect(brokenKeys.k.totalMs).toBe(900);
      expect(brokenKeys.k.samples).toBe(3);

      const tieUsesKeys = createKeys();
      tieUsesKeys.b.wear = 6;
      tieUsesKeys.b.uses = 4;
      tieUsesKeys.e.wear = 9;
      tieUsesKeys.e.uses = 7;
      expect(repairMostWornKey(tieUsesKeys)).toBe('e');
      expect(tieUsesKeys.e.wear).toBe(0);

      const tieAlphaKeys = createKeys();
      tieAlphaKeys.e.wear = 9;
      tieAlphaKeys.e.uses = 4;
      tieAlphaKeys.b.wear = 6;
      tieAlphaKeys.b.uses = 4;
      expect(repairMostWornKey(tieAlphaKeys)).toBe('b');
      expect(tieAlphaKeys.b.wear).toBe(0);
    });

    it('applies 5th-step repair on chain 5, 10, ... after the 5th word adds its wear and uses', () => {
      const state = createActiveFightState(500);

      submitWord(state, 'cat', enableWordSet);
      submitWord(state, 'tab', enableWordSet);
      submitWord(state, 'bat', enableWordSet);
      submitWord(state, 'tap', enableWordSet);

      state.keys.z.wear = 6;
      state.keys.z.uses = 1;
      state.keys.p.wear = 5;

      submitWord(state, 'pat', enableWordSet);
      expect(state.chain).toBe(5);
      expect(state.keys.p.wear).toBe(0);
      expect(state.keys.p.uses).toBe(2);
      expect(state.keys.z.wear).toBe(6);
      expect(state.keys.a.wear).toBe(5);
      expect(state.keys.t.wear).toBe(5);

      submitWord(state, 'top', enableWordSet);
      submitWord(state, 'pot', enableWordSet);
      submitWord(state, 'ten', enableWordSet);
      submitWord(state, 'net', enableWordSet);
      expect(state.keys.t.wear).toBe(9);

      submitWord(state, 'tar', enableWordSet);
      expect(state.chain).toBe(10);
      expect(state.keys.t.wear).toBe(0);
      expect(state.keys.t.uses).toBe(10);
    });
  });

  describe('pure core module constraint (no DOM or real timer calls)', () => {
    it('contains no DOM references or real timer/clock calls in src/core/keys.js', () => {
      expect(typeof document).toBe('undefined');
      expect(typeof window).toBe('undefined');

      const source = readFileSync(KEYS_SOURCE_PATH, 'utf8');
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
