import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { parseWordList } from '../src/core/words.js';
import {
  pickAttackLength,
  createFightState,
  advanceFight,
  submitWord,
} from '../src/core/fight.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const FIGHT_SOURCE_PATH = resolve(ROOT_DIR, 'src/core/fight.js');

const enableWordSet = parseWordList(readFileSync(WORDS_FILE_PATH, 'utf8'));

describe('Phase 1 Task 3: fight state, countdowns, and win/loss', () => {
  describe('createFightState', () => {
    it('initializes SPEC.md fields for Monster 1 (Slime) with initial 1.5 s pause', () => {
      const state = createFightState();

      expect(state.phase).toBe('fight');
      expect(state.hp).toBe(CONFIG.fight.playerMaxHp);
      expect(state.hp).toBe(100);
      const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(97 + i));
      expect(Object.keys(state.keys)).toEqual(letters);
      for (const letter of letters) {
        const expectedDurability = CONFIG.wear.vowels.includes(letter) ? 18 : 12;
        expect(state.keys[letter]).toEqual({
          letter,
          wear: 0,
          durability: expectedDurability,
          uses: 0,
          totalMs: 0,
          samples: 0,
        });
      }
      expect(state.monster).toEqual({
        name: 'Slime',
        hp: 60,
        maxHp: 60,
        charMs: 120,
        armour: null,
        targets: [],
      });
      expect(state.attack).toEqual({
        text: '',
        shown: 0,
        blocked: false,
        length: 0,
        totalMs: 0,
        remainingMs: 0,
      });
      expect(state.chain).toBe(0);
      expect(state.lastLetter).toBeNull();
      expect(state.lastKeyTimeMs).toBeNull();
      expect(state.used).toBeInstanceOf(Set);
      expect(state.used.size).toBe(0);
      expect(state.input).toBe('');
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);
      expect(state.pauseMs).toBe(1500);
      expect(state.rejection).toBeNull();
    });

    it('returns independent state objects across calls', () => {
      const first = createFightState();
      const second = createFightState();

      first.hp = 50;
      first.monster.hp = 10;
      first.used.add('quill');

      expect(second.hp).toBe(100);
      expect(second.monster.hp).toBe(60);
      expect(second.used.size).toBe(0);
    });
  });

  describe('injectable RNG (pickAttackLength and advanceFight)', () => {
    it('maps boundary RNG values and out-of-range inputs to 30..50', () => {
      expect(pickAttackLength(() => 0)).toBe(30);
      expect(pickAttackLength(() => 0.5)).toBe(40);
      expect(pickAttackLength(() => 0.999999)).toBe(50);

      // Out-of-range and non-finite RNG values clamp safely to [30, 50]
      expect(pickAttackLength(() => -0.5)).toBe(30);
      expect(pickAttackLength(() => 1)).toBe(50);
      expect(pickAttackLength(() => 2.5)).toBe(50);
      expect(pickAttackLength(() => Number.NaN)).toBe(30);
      expect(pickAttackLength(() => Number.POSITIVE_INFINITY)).toBe(30);
      expect(pickAttackLength(() => Number.NEGATIVE_INFINITY)).toBe(30);
    });

    it.each([
      { label: '0', value: 0, expectedLength: 30, expectedTotalMs: 3600 },
      { label: '0.5', value: 0.5, expectedLength: 40, expectedTotalMs: 4800 },
      { label: '0.999999', value: 0.999999, expectedLength: 50, expectedTotalMs: 6000 },
      { label: '-1 (clamped low)', value: -1, expectedLength: 30, expectedTotalMs: 3600 },
      { label: '2 (clamped high)', value: 2, expectedLength: 50, expectedTotalMs: 6000 },
    ])(
      'starts a plain countdown of length * charMs after 1500 ms pause for RNG $label',
      ({ value, expectedLength, expectedTotalMs }) => {
        const state = createFightState();
        const rng = vi.fn(() => value);

        // Still inside initial 1500 ms pause after 1499 ms
        advanceFight(state, 1499, rng);
        expect(state.pauseMs).toBe(1);
        expect(state.attack.remainingMs).toBe(0);
        expect(rng).not.toHaveBeenCalled();

        // Completing the pause triggers the attack countdown
        advanceFight(state, 1, rng);
        expect(rng).toHaveBeenCalledTimes(1);
        expect(state.pauseMs).toBe(0);
        expect(state.attack.length).toBe(expectedLength);
        expect(state.attack.totalMs).toBe(expectedTotalMs);
        expect(state.attack.remainingMs).toBe(expectedTotalMs);
        expect(state.attack.blocked).toBe(false);

        // Advancing mid-attack counts down linearly
        advanceFight(state, 500, rng);
        expect(state.attack.remainingMs).toBe(expectedTotalMs - 500);
        expect(state.attack.totalMs).toBe(expectedTotalMs);
      }
    );

    it('ignores non-positive or invalid dtMs values and handles pause overflow into attack', () => {
      const state = createFightState();
      const rng = () => 0;

      advanceFight(state, 0, rng);
      advanceFight(state, -250, rng);
      advanceFight(state, Number.NaN, rng);
      expect(state.pauseMs).toBe(1500);
      expect(state.attack.remainingMs).toBe(0);

      // 1500 ms pause + 600 ms into the 3600 ms attack
      advanceFight(state, 2100, rng);
      expect(state.pauseMs).toBe(0);
      expect(state.attack.length).toBe(30);
      expect(state.attack.totalMs).toBe(3600);
      expect(state.attack.remainingMs).toBe(3000);
    });
  });

  describe('1.5 s pause rejects Enter', () => {
    it('rejects submitWord during the initial 1500 ms pause without mutating state', () => {
      const state = createFightState();
      const attackBefore = { ...state.attack };

      expect(submitWord(state, 'quill', enableWordSet)).toEqual({
        accepted: false,
        reason: 'paused',
        damage: 0,
      });
      expect(state.used.size).toBe(0);
      expect(state.monster.hp).toBe(60);
      expect(state.hp).toBe(100);
      expect(state.attack).toEqual(attackBefore);
      expect(state.rejection).toBeNull();

      // Still paused after 1000 ms (500 ms remaining); even invalid words get 'paused'
      advanceFight(state, 1000, () => 0);
      expect(state.pauseMs).toBe(500);
      expect(submitWord(state, 'xx', enableWordSet)).toEqual({
        accepted: false,
        reason: 'paused',
        damage: 0,
      });
      expect(state.used.size).toBe(0);
      expect(state.monster.hp).toBe(60);
      expect(state.hp).toBe(100);
      expect(state.attack).toEqual(attackBefore);
      expect(state.rejection).toBeNull();
    });

    it('rejects submitWord during the 1500 ms between-attacks pause without mutating state', () => {
      const state = createFightState();
      const rng = () => 0;

      // Enter attack 1 (3600 ms), trigger a rejection, then let attack 1 complete unblocked
      advanceFight(state, 1500, rng);
      expect(submitWord(state, 'blorp', enableWordSet)).toEqual({
        accepted: false,
        reason: 'unknown',
        damage: 0,
      });
      expect(state.rejection).toBe('unknown');

      advanceFight(state, 3600, rng);
      expect(state.hp).toBe(85);
      expect(state.pauseMs).toBe(1500);

      const attackSnapshot = { ...state.attack };

      expect(submitWord(state, 'quill', enableWordSet)).toEqual({
        accepted: false,
        reason: 'paused',
        damage: 0,
      });
      expect(state.used.size).toBe(0);
      expect(state.monster.hp).toBe(60);
      expect(state.hp).toBe(85);
      expect(state.attack).toEqual(attackSnapshot);
      expect(state.rejection).toBe('unknown');

      // Still paused at 1499 ms elapsed into the between-attacks pause
      advanceFight(state, 1499, rng);
      expect(state.pauseMs).toBe(1);
      expect(submitWord(state, 'blot', enableWordSet)).toEqual({
        accepted: false,
        reason: 'paused',
        damage: 0,
      });
      expect(state.used.size).toBe(0);
      expect(state.monster.hp).toBe(60);
      expect(state.hp).toBe(85);
      expect(state.attack).toEqual(attackSnapshot);
      expect(state.rejection).toBe('unknown');
    });
  });

  describe('word blocks attack while line keeps running', () => {
    it('blocks the active attack, allows extra words until line ends, deals 0 player damage, and enters 1500 ms pause', () => {
      const state = createFightState();
      const rng = () => 0;

      // Start attack 1 (30 * 120 = 3600 ms) and advance 500 ms
      advanceFight(state, 1500, rng);
      advanceFight(state, 500, rng);
      expect(state.attack.remainingMs).toBe(3100);

      // First valid word blocks attack, deals length damage, and keeps countdown running
      expect(submitWord(state, 'quill', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 5,
      });
      expect(state.monster.hp).toBe(55);
      expect([...state.used]).toEqual(['quill']);
      expect(state.attack.blocked).toBe(true);
      expect(state.attack.remainingMs).toBe(3100);
      expect(state.attack.totalMs).toBe(3600);
      expect(state.rejection).toBeNull();

      // Advance further while blocked line is still running
      advanceFight(state, 1000, rng);
      expect(state.attack.remainingMs).toBe(2100);
      expect(state.attack.blocked).toBe(true);

      // Additional valid words deal more damage before the line completes
      expect(submitWord(state, 'blot', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 4,
      });
      expect(submitWord(state, 'ink', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 3,
      });
      expect(state.monster.hp).toBe(48);
      expect([...state.used]).toEqual(['quill', 'blot', 'ink']);
      expect(state.attack.remainingMs).toBe(2100);
      expect(state.attack.blocked).toBe(true);

      // Completing the blocked line deals 0 player damage and enters the 1500 ms pause
      advanceFight(state, 2100, rng);
      expect(state.hp).toBe(100);
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(1500);
      expect(state.attack).toEqual({
        text: '',
        shown: 0,
        blocked: false,
        length: 0,
        totalMs: 0,
        remainingMs: 0,
      });

      // Next attack begins unblocked after the 1500 ms pause
      advanceFight(state, 1500, rng);
      expect(state.pauseMs).toBe(0);
      expect(state.attack.blocked).toBe(false);
      expect(state.attack.remainingMs).toBe(3600);
    });
  });

  describe('rejected words', () => {
    it('sets state.rejection, costs nothing, does not add to used, and does not block the attack', () => {
      const state = createFightState();
      const rng = () => 0;

      advanceFight(state, 1500, rng);
      expect(state.attack.remainingMs).toBe(3600);

      const rejectedCases = [
        { word: 'ab', reason: 'short' },
        { word: 'Cat', reason: 'invalid' },
        { word: 'blorp', reason: 'unknown' },
      ];

      for (const { word, reason } of rejectedCases) {
        expect(submitWord(state, word, enableWordSet)).toEqual({
          accepted: false,
          reason,
          damage: 0,
        });
        expect(state.rejection).toBe(reason);
        expect(state.used.size).toBe(0);
        expect(state.monster.hp).toBe(60);
        expect(state.hp).toBe(100);
        expect(state.attack.blocked).toBe(false);
        expect(state.attack.remainingMs).toBe(3600);
      }

      // A valid word clears state.rejection and blocks attack 1
      expect(submitWord(state, 'cat', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 3,
      });
      expect(state.rejection).toBeNull();
      expect([...state.used]).toEqual(['cat']);
      expect(state.monster.hp).toBe(57);
      expect(state.attack.blocked).toBe(true);

      // Finish blocked attack 1 and its 1500 ms pause to start unblocked attack 2
      advanceFight(state, 3600, rng);
      advanceFight(state, 1500, rng);
      expect(state.attack.blocked).toBe(false);
      expect(state.attack.remainingMs).toBe(3600);

      // Repeating a previously used word on an unblocked attack does not block it
      expect(submitWord(state, 'cat', enableWordSet)).toEqual({
        accepted: false,
        reason: 'repeated',
        damage: 0,
      });
      expect(state.rejection).toBe('repeated');
      expect([...state.used]).toEqual(['cat']);
      expect(state.monster.hp).toBe(57);
      expect(state.attack.blocked).toBe(false);

      // Letting attack 2 finish deals full unblocked player damage
      advanceFight(state, 3600, rng);
      expect(state.hp).toBe(85);
    });
  });

  describe('win and loss outcomes', () => {
    it("sets phase to 'lost' when player HP reaches 0 after 7 unblocked attacks and ignores further calls", () => {
      const state = createFightState();
      const rng = () => 0; // 30 chars * 120 ms = 3600 ms per attack
      const expectedHpAfterAttack = [85, 70, 55, 40, 25, 10, 0];

      for (let i = 0; i < expectedHpAfterAttack.length; i += 1) {
        // 1500 ms pause before each attack
        advanceFight(state, 1500, rng);
        expect(state.pauseMs).toBe(0);
        expect(state.attack.remainingMs).toBe(3600);

        if (i < expectedHpAfterAttack.length - 1) {
          advanceFight(state, 3600, rng);
          expect(state.hp).toBe(expectedHpAfterAttack[i]);
          expect(state.phase).toBe('fight');
          expect(state.pauseMs).toBe(1500);
        } else {
          // Even with excess dtMs on the lethal attack, HP clamps at 0 and fight halts immediately
          advanceFight(state, 10000, rng);
          expect(state.hp).toBe(0);
          expect(state.phase).toBe('lost');
        }
      }

      // Further advanceFight and submitWord calls do nothing
      advanceFight(state, 5000, rng);
      expect(state.hp).toBe(0);
      expect(state.phase).toBe('lost');

      expect(submitWord(state, 'quill', enableWordSet)).toEqual({
        accepted: false,
        reason: 'inactive',
        damage: 0,
      });
      expect(state.hp).toBe(0);
      expect(state.monster.hp).toBe(60);
      expect(state.used.size).toBe(0);
      expect(state.phase).toBe('lost');
      expect(state.rejection).toBeNull();
    });

    it("sets monster HP to 0 and phase to 'won' immediately when words total >= 60 letters", () => {
      const state = createFightState();
      const rng = () => 0;

      advanceFight(state, 1500, rng);
      advanceFight(state, 400, rng);
      expect(state.attack.remainingMs).toBe(3200);

      // 13 + 13 + 13 + 12 = 51 damage, monster still alive at 9 HP
      const setupWords = ['counterattack', 'blacksmithing', 'thunderstorms', 'alphabetical'];
      for (const word of setupWords) {
        const result = submitWord(state, word, enableWordSet);
        expect(result).toEqual({
          accepted: true,
          reason: null,
          damage: word.length,
        });
      }
      expect(state.monster.hp).toBe(9);
      expect(state.phase).toBe('fight');
      expect(state.attack.remainingMs).toBe(3200);

      // 17-letter finishing word overshoots 9 HP -> monster.hp clamps at 0 and phase becomes 'won' immediately
      expect(submitWord(state, 'misinterpretation', enableWordSet)).toEqual({
        accepted: true,
        reason: null,
        damage: 17,
      });
      expect(state.monster.hp).toBe(0);
      expect(state.phase).toBe('won');
      expect(state.attack.remainingMs).toBe(3200);
      expect(state.hp).toBe(100);

      // Subsequent advanceFight calls do not hurt the player or change phase
      advanceFight(state, 10000, rng);
      expect(state.hp).toBe(100);
      expect(state.monster.hp).toBe(0);
      expect(state.phase).toBe('won');
      expect(state.attack.remainingMs).toBe(3200);

      // Subsequent submitWord calls are ignored as inactive
      const usedCount = state.used.size;
      expect(submitWord(state, 'cat', enableWordSet)).toEqual({
        accepted: false,
        reason: 'inactive',
        damage: 0,
      });
      expect(state.used.size).toBe(usedCount);
      expect(state.phase).toBe('won');
    });
  });

  describe('pure core module constraint (no DOM or real timer calls)', () => {
    it('contains no DOM references or real timer/clock calls in src/core/fight.js', () => {
      expect(typeof document).toBe('undefined');
      expect(typeof window).toBe('undefined');

      const source = readFileSync(FIGHT_SOURCE_PATH, 'utf8');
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
