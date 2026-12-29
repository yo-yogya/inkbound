import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { parseWordList } from '../src/core/words.js';
import { createFightState, advanceFight } from '../src/core/fight.js';
import { createRunState } from '../src/core/run.js';
import { handleKeyInput } from '../src/core/input.js';
import { attachKeyboard } from '../src/ui/keyboard.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const INPUT_SOURCE_PATH = resolve(ROOT_DIR, 'src/core/input.js');

const enableWordSet = parseWordList(readFileSync(WORDS_FILE_PATH, 'utf8'));

function createActiveFightState() {
  const state = createFightState();
  advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
  return state;
}

function createNonFightPhaseState(phase) {
  const state = createRunState();
  state.phase = phase;

  if (phase === 'intro') {
    state.monsterIndex = 1;
    state.monster = {
      name: CONFIG.monsters[1].name,
      hp: CONFIG.monsters[1].hp,
      charMs: CONFIG.monsters[1].charMs,
      armour: 'e',
      targets: ['z', 'q'],
    };
    state.keys.e.wear = 4;
    state.keys.e.uses = 6;
  } else if (phase === 'won') {
    state.monsterIndex = 2;
    state.monster = {
      name: CONFIG.monsters[2].name,
      hp: 0,
      charMs: CONFIG.monsters[2].charMs,
      armour: 'e',
      targets: ['z', 'q'],
    };
    state.hp = 64;
    state.keys.e.wear = 5;
    state.keys.e.uses = 9;
    state.used = new Set(['quill']);
    state.chain = 3;
    state.lastLetter = 'l';
    state.input = 'keep';
    state.rejection = 'unknown';
  } else if (phase === 'lost') {
    state.monsterIndex = 1;
    state.monster = {
      name: CONFIG.monsters[1].name,
      hp: 45,
      charMs: CONFIG.monsters[1].charMs,
      armour: 'a',
      targets: ['x', 'q'],
    };
    state.hp = 0;
    state.keys.a.wear = 6;
    state.keys.a.uses = 7;
    state.used = new Set(['cat']);
    state.chain = 2;
    state.lastLetter = 't';
    state.input = 'dog';
    state.rejection = 'short';
  }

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
    repeat: { value: Boolean(modifiers.repeat), enumerable: true },
  });
  vi.spyOn(event, 'preventDefault');
  return event;
}

describe('Phase 1 Task 4: keyboard input and DOM listener wiring', () => {
  describe('handleKeyInput: typing a-z and A-Z', () => {
    it('appends lowercase a-z and lowercased A-Z letters and clears state.rejection', () => {
      const state = createActiveFightState();
      state.rejection = 'unknown';

      expect(handleKeyInput(state, 'a', enableWordSet)).toEqual({
        handled: true,
        action: 'letter',
        result: null,
      });
      expect(state.input).toBe('a');
      expect(state.rejection).toBeNull();

      state.rejection = 'short';
      expect(handleKeyInput(state, { key: 'Z', shiftKey: true }, enableWordSet)).toEqual({
        handled: true,
        action: 'letter',
        result: null,
      });
      expect(state.input).toBe('az');
      expect(state.rejection).toBeNull();

      handleKeyInput(state, 'C', enableWordSet);
      handleKeyInput(state, 'a', enableWordSet);
      handleKeyInput(state, { key: 'T', shiftKey: true }, enableWordSet);
      expect(state.input).toBe('azcat');
    });
  });

  describe('handleKeyInput: non-a-z and modified keys ignored', () => {
    it.each([
      { label: 'digit 0', keyOrEvent: '0' },
      { label: 'digit 7', keyOrEvent: '7' },
      { label: 'space', keyOrEvent: ' ' },
      { label: 'hyphen', keyOrEvent: '-' },
      { label: 'period', keyOrEvent: '.' },
      { label: 'apostrophe', keyOrEvent: "'" },
      { label: 'accented letter', keyOrEvent: 'é' },
      { label: 'Shift', keyOrEvent: 'Shift' },
      { label: 'Tab', keyOrEvent: 'Tab' },
      { label: 'ArrowLeft', keyOrEvent: 'ArrowLeft' },
      { label: 'empty key', keyOrEvent: '' },
      { label: 'null', keyOrEvent: null },
      { label: 'undefined', keyOrEvent: undefined },
      { label: 'number', keyOrEvent: 123 },
      { label: 'empty object', keyOrEvent: {} },
      { label: 'object with null key', keyOrEvent: { key: null } },
      { label: 'Ctrl+a', keyOrEvent: { key: 'a', ctrlKey: true } },
      { label: 'Meta+A', keyOrEvent: { key: 'A', metaKey: true } },
      { label: 'Alt+z', keyOrEvent: { key: 'z', altKey: true } },
      { label: 'Ctrl+Backspace', keyOrEvent: { key: 'Backspace', ctrlKey: true } },
      { label: 'Ctrl+Enter', keyOrEvent: { key: 'Enter', ctrlKey: true } },
      { label: 'Meta+Enter', keyOrEvent: { key: 'Enter', metaKey: true } },
      { label: 'Alt+Enter', keyOrEvent: { key: 'Enter', altKey: true } },
    ])('ignores $label without altering state.input or state.rejection', ({ keyOrEvent }) => {
      const state = createActiveFightState();
      state.input = 'ink';
      state.rejection = 'unknown';

      const outcome = handleKeyInput(state, keyOrEvent, enableWordSet);

      expect(outcome).toEqual({
        handled: false,
        action: 'ignored',
        result: null,
      });
      expect(state.input).toBe('ink');
      expect(state.rejection).toBe('unknown');
    });
  });

  describe('handleKeyInput: Backspace editing', () => {
    it('deletes the last letter, clears state.rejection, and is safe on empty input', () => {
      const state = createActiveFightState();
      state.input = 'cats';
      state.rejection = 'unknown';

      expect(handleKeyInput(state, 'Backspace', enableWordSet)).toEqual({
        handled: true,
        action: 'backspace',
        result: null,
      });
      expect(state.input).toBe('cat');
      expect(state.rejection).toBeNull();

      handleKeyInput(state, { key: 'Backspace' }, enableWordSet);
      handleKeyInput(state, 'Backspace', enableWordSet);
      handleKeyInput(state, 'Backspace', enableWordSet);
      expect(state.input).toBe('');

      state.rejection = 'short';
      expect(handleKeyInput(state, 'Backspace', enableWordSet)).toEqual({
        handled: true,
        action: 'backspace',
        result: null,
      });
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
    });
  });

  describe('handleKeyInput: Enter submission', () => {
    it('accepts a valid word: deals damage, records used word, blocks attack, and clears input', () => {
      const state = createActiveFightState();
      state.rejection = null;

      for (const ch of 'quill') {
        handleKeyInput(state, ch, enableWordSet);
      }

      const outcome = handleKeyInput(state, 'Enter', enableWordSet);

      expect(outcome).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: true, reason: null, damage: 5 },
      });
      expect(state.monster.hp).toBe(CONFIG.monsters[0].hp - 5);
      expect(state.used.has('quill')).toBe(true);
      expect(state.attack.blocked).toBe(true);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
    });

    it('keeps input editable on short rejection so typing fixes it and resubmits', () => {
      const state = createActiveFightState();
      handleKeyInput(state, 'a', enableWordSet);
      handleKeyInput(state, 'b', enableWordSet);

      const rejected = handleKeyInput(state, 'Enter', enableWordSet);
      expect(rejected).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: false, reason: 'short', damage: 0 },
      });
      expect(state.rejection).toBe('short');
      expect(state.input).toBe('ab');
      expect(state.monster.hp).toBe(60);
      expect(state.attack.blocked).toBe(false);

      handleKeyInput(state, 's', enableWordSet);
      expect(state.input).toBe('abs');
      expect(state.rejection).toBeNull();

      const accepted = handleKeyInput(state, 'Enter', enableWordSet);
      expect(accepted).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: true, reason: null, damage: 3 },
      });
      expect(state.monster.hp).toBe(57);
      expect(state.used.has('abs')).toBe(true);
      expect(state.attack.blocked).toBe(true);
      expect(state.input).toBe('');
    });

    it('keeps input editable on unknown rejection so Backspace fixes it and resubmits', () => {
      const state = createActiveFightState();
      for (const ch of 'catz') {
        handleKeyInput(state, ch, enableWordSet);
      }

      const rejected = handleKeyInput(state, 'Enter', enableWordSet);
      expect(rejected).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: false, reason: 'unknown', damage: 0 },
      });
      expect(state.rejection).toBe('unknown');
      expect(state.input).toBe('catz');
      expect(state.monster.hp).toBe(60);
      expect(state.attack.blocked).toBe(false);

      handleKeyInput(state, 'Backspace', enableWordSet);
      expect(state.input).toBe('cat');
      expect(state.rejection).toBeNull();

      const accepted = handleKeyInput(state, 'Enter', enableWordSet);
      expect(accepted).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: true, reason: null, damage: 3 },
      });
      expect(state.monster.hp).toBe(57);
      expect(state.used.has('cat')).toBe(true);
      expect(state.attack.blocked).toBe(true);
      expect(state.input).toBe('');
    });

    it('keeps input editable on repeated rejection so typing edits it and resubmits', () => {
      const state = createActiveFightState();
      for (const ch of 'cat') {
        handleKeyInput(state, ch, enableWordSet);
      }
      expect(handleKeyInput(state, 'Enter', enableWordSet).result.accepted).toBe(true);

      advanceFight(state, state.attack.remainingMs + CONFIG.fight.attackPauseMs, () => 0);
      expect(state.pauseMs).toBe(0);
      expect(state.attack.blocked).toBe(false);

      for (const ch of 'cat') {
        handleKeyInput(state, ch, enableWordSet);
      }

      const rejected = handleKeyInput(state, 'Enter', enableWordSet);
      expect(rejected).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: false, reason: 'repeated', damage: 0 },
      });
      expect(state.rejection).toBe('repeated');
      expect(state.input).toBe('cat');
      expect(state.monster.hp).toBe(57);
      expect(state.attack.blocked).toBe(false);

      handleKeyInput(state, 's', enableWordSet);
      expect(state.input).toBe('cats');
      expect(state.rejection).toBeNull();

      const accepted = handleKeyInput(state, 'Enter', enableWordSet);
      expect(accepted).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: true, reason: null, damage: 4 },
      });
      expect(state.monster.hp).toBe(53);
      expect(state.used.has('cats')).toBe(true);
      expect(state.attack.blocked).toBe(true);
      expect(state.input).toBe('');
    });

    it('allows typing and Backspace during the initial 1.5 s pause while Enter is ignored as paused', () => {
      const state = createFightState();
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);

      handleKeyInput(state, 'q', enableWordSet);
      handleKeyInput(state, 'u', enableWordSet);
      handleKeyInput(state, 'i', enableWordSet);
      handleKeyInput(state, 'x', enableWordSet);
      handleKeyInput(state, 'Backspace', enableWordSet);
      handleKeyInput(state, 'l', enableWordSet);
      handleKeyInput(state, 'l', enableWordSet);
      expect(state.input).toBe('quill');

      state.rejection = 'unknown';
      const enterOutcome = handleKeyInput(state, 'Enter', enableWordSet);

      expect(enterOutcome).toEqual({
        handled: false,
        action: 'enter',
        result: { accepted: false, reason: 'paused', damage: 0 },
      });
      expect(state.input).toBe('quill');
      expect(state.rejection).toBe('unknown');
      expect(state.monster.hp).toBe(60);
      expect(state.used.size).toBe(0);
      expect(state.attack.blocked).toBe(false);

      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
      const afterPause = handleKeyInput(state, 'Enter', enableWordSet);
      expect(afterPause).toEqual({
        handled: true,
        action: 'enter',
        result: { accepted: true, reason: null, damage: 5 },
      });
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
      expect(state.monster.hp).toBe(55);
    });

    it('allows typing and Backspace during the 1.5 s pause between attacks while Enter does nothing', () => {
      const state = createActiveFightState();

      advanceFight(state, state.attack.remainingMs, () => 0);
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);

      state.rejection = 'short';
      handleKeyInput(state, 'c', enableWordSet);
      handleKeyInput(state, 'a', enableWordSet);
      handleKeyInput(state, 'x', enableWordSet);
      handleKeyInput(state, 'Backspace', enableWordSet);
      handleKeyInput(state, 't', enableWordSet);
      expect(state.input).toBe('cat');
      expect(state.rejection).toBeNull();

      state.rejection = 'unknown';
      const enterOutcome = handleKeyInput(state, 'Enter', enableWordSet);
      expect(enterOutcome).toEqual({
        handled: false,
        action: 'enter',
        result: { accepted: false, reason: 'paused', damage: 0 },
      });
      expect(state.input).toBe('cat');
      expect(state.rejection).toBe('unknown');
      expect(state.monster.hp).toBe(60);
      expect(state.used.size).toBe(0);
    });
  });

  describe('handleKeyInput: non-fight phases (menu, intro, won, lost)', () => {
    it("advances 'menu' -> 'intro' -> 'fight' on unmodified Enter while ignoring non-Enter and modified Enter", () => {
      const state = createRunState();
      expect(state.phase).toBe('menu');

      for (const phase of ['menu', 'intro']) {
        state.phase = phase;
        state.input = '';
        state.rejection = null;

        for (const ignored of [
          'a',
          'Z',
          'Backspace',
          ' ',
          'Tab',
          { key: 'Enter', ctrlKey: true },
          { key: 'Enter', metaKey: true },
          { key: 'Enter', altKey: true },
        ]) {
          expect(handleKeyInput(state, ignored, enableWordSet)).toEqual({
            handled: false,
            action: 'ignored',
            result: null,
          });
          expect(state.phase).toBe(phase);
          expect(state.input).toBe('');
          expect(state.rejection).toBeNull();
        }
      }

      state.phase = 'menu';
      expect(handleKeyInput(state, 'Enter', enableWordSet)).toEqual({
        handled: true,
        action: 'phase',
        result: null,
      });
      expect(state.phase).toBe('intro');

      expect(handleKeyInput(state, { key: 'Enter', shiftKey: true }, enableWordSet)).toEqual({
        handled: true,
        action: 'phase',
        result: null,
      });
      expect(state.phase).toBe('fight');
      expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);
    });

    it("ignores letters, Backspace, other keys, and modified Enter on 'won', and restarts to 'intro' on unmodified Enter", () => {
      const state = createActiveFightState();
      state.monster.hp = 3;
      state.input = 'cat';

      const winningEnter = handleKeyInput(state, 'Enter', enableWordSet);
      expect(winningEnter.result).toEqual({ accepted: true, reason: null, damage: 3 });
      expect(state.phase).toBe('won');
      expect(state.input).toBe('');

      state.input = 'keep';
      state.rejection = 'unknown';

      for (const ignored of [
        'a',
        'Backspace',
        ' ',
        'Tab',
        { key: 'Enter', ctrlKey: true },
        { key: 'Enter', metaKey: true },
        { key: 'Enter', altKey: true },
      ]) {
        expect(handleKeyInput(state, ignored, enableWordSet)).toEqual({
          handled: false,
          action: 'ignored',
          result: null,
        });
      }

      expect(state.phase).toBe('won');
      expect(state.input).toBe('keep');
      expect(state.rejection).toBe('unknown');
      expect(state.used.size).toBe(1);
      expect(state.monster.hp).toBe(0);

      expect(handleKeyInput(state, 'Enter', enableWordSet)).toEqual({
        handled: true,
        action: 'phase',
        result: null,
      });
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.monster.name).toBe(CONFIG.monsters[0].name);
      expect(state.monster.hp).toBe(CONFIG.monsters[0].hp);
      expect(state.hp).toBe(CONFIG.fight.playerMaxHp);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
      expect(state.used.size).toBe(0);
    });

    it("ignores letters, Backspace, other keys, and modified Enter on 'lost', and restarts to 'intro' on unmodified Enter", () => {
      const state = createFightState();
      const rng = () => 0;

      for (let i = 0; i < 7; i += 1) {
        advanceFight(state, CONFIG.fight.attackPauseMs + 3600, rng);
      }
      expect(state.phase).toBe('lost');
      expect(state.hp).toBe(0);

      state.input = 'cat';
      state.rejection = 'short';

      for (const ignored of [
        's',
        'Backspace',
        ' ',
        'Escape',
        { key: 'Enter', ctrlKey: true },
        { key: 'Enter', metaKey: true },
        { key: 'Enter', altKey: true },
      ]) {
        expect(handleKeyInput(state, ignored, enableWordSet)).toEqual({
          handled: false,
          action: 'ignored',
          result: null,
        });
      }

      expect(state.phase).toBe('lost');
      expect(state.input).toBe('cat');
      expect(state.rejection).toBe('short');
      expect(state.monster.hp).toBe(60);
      expect(state.used.size).toBe(0);

      expect(handleKeyInput(state, 'Enter', enableWordSet)).toEqual({
        handled: true,
        action: 'phase',
        result: null,
      });
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.monster.name).toBe(CONFIG.monsters[0].name);
      expect(state.monster.hp).toBe(CONFIG.monsters[0].hp);
      expect(state.hp).toBe(CONFIG.fight.playerMaxHp);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
    });

    it.each(['menu', 'intro', 'won', 'lost'])(
      "ignores repeated Enter ({ key: 'Enter', repeat: true }) in '%s' without changing state.phase or monster/run state",
      (phase) => {
        const state = createNonFightPhaseState(phase);
        const snapshot = structuredClone(state);

        const outcome = handleKeyInput(
          state,
          { key: 'Enter', repeat: true },
          enableWordSet
        );

        expect(outcome).toEqual({
          handled: false,
          action: 'ignored',
          result: null,
        });
        expect(state.phase).toBe(phase);
        expect(state.monsterIndex).toBe(snapshot.monsterIndex);
        expect(state.monster).toEqual(snapshot.monster);
        expect(state).toEqual(snapshot);
      }
    );

    it.each([
      { from: 'menu', to: 'intro', expectedMonsterIndex: 0 },
      { from: 'intro', to: 'fight', expectedMonsterIndex: 1 },
      { from: 'won', to: 'intro', expectedMonsterIndex: 0 },
      { from: 'lost', to: 'intro', expectedMonsterIndex: 0 },
    ])(
      "still advances '$from' -> '$to' when Enter has { key: 'Enter', repeat: false }",
      ({ from, to, expectedMonsterIndex }) => {
        const state = createNonFightPhaseState(from);

        const outcome = handleKeyInput(
          state,
          { key: 'Enter', repeat: false },
          enableWordSet
        );

        expect(outcome).toEqual({
          handled: true,
          action: 'phase',
          result: null,
        });
        expect(state.phase).toBe(to);
        expect(state.monsterIndex).toBe(expectedMonsterIndex);
        expect(state.monster.name).toBe(CONFIG.monsters[expectedMonsterIndex].name);
        expect(state.monster.hp).toBe(CONFIG.monsters[expectedMonsterIndex].hp);
        expect(state.hp).toBe(CONFIG.fight.playerMaxHp);

        if (from === 'intro') {
          expect(state.pauseMs).toBe(CONFIG.fight.attackPauseMs);
          expect(state.keys.e.wear).toBe(4);
          expect(state.keys.e.uses).toBe(6);
        } else if (from === 'won' || from === 'lost') {
          expect(state.keys.a.wear).toBe(0);
          expect(state.keys.e.wear).toBe(0);
          expect(state.used.size).toBe(0);
          expect(state.input).toBe('');
          expect(state.rejection).toBeNull();
        }
      }
    );
  });

  describe('attachKeyboard (src/ui/keyboard.js)', () => {
    it('throws TypeError on invalid targets', () => {
      const state = createActiveFightState();

      expect(() => attachKeyboard(null, state, enableWordSet)).toThrow(TypeError);
      expect(() => attachKeyboard(undefined, state, enableWordSet)).toThrow(TypeError);
      expect(() => attachKeyboard({}, state, enableWordSet)).toThrow(TypeError);
      expect(() => attachKeyboard({ addEventListener() {} }, state, enableWordSet)).toThrow(
        TypeError
      );
      expect(() => attachKeyboard({ removeEventListener() {} }, state, enableWordSet)).toThrow(
        TypeError
      );
      expect(() => attachKeyboard('window', state, enableWordSet)).toThrow(TypeError);
    });

    it('calls preventDefault on fight input keys (even during pause) and fires onChange only when handled', () => {
      const target = new EventTarget();
      const state = createFightState();
      const onChange = vi.fn();

      const detach = attachKeyboard(target, state, enableWordSet, onChange);

      const letterEvent = createKeyDownEvent('C', { shiftKey: true });
      target.dispatchEvent(letterEvent);
      expect(letterEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(letterEvent.defaultPrevented).toBe(true);
      expect(state.input).toBe('c');
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenLastCalledWith(
        { handled: true, action: 'letter', result: null },
        state
      );

      const bsEvent = createKeyDownEvent('Backspace');
      target.dispatchEvent(bsEvent);
      expect(bsEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(bsEvent.defaultPrevented).toBe(true);
      expect(state.input).toBe('');
      expect(onChange).toHaveBeenCalledTimes(2);
      expect(onChange).toHaveBeenLastCalledWith(
        { handled: true, action: 'backspace', result: null },
        state
      );

      target.dispatchEvent(createKeyDownEvent('c'));
      target.dispatchEvent(createKeyDownEvent('a'));
      target.dispatchEvent(createKeyDownEvent('t'));
      expect(onChange).toHaveBeenCalledTimes(5);

      const pausedEnter = createKeyDownEvent('Enter');
      target.dispatchEvent(pausedEnter);
      expect(pausedEnter.preventDefault).toHaveBeenCalledTimes(1);
      expect(pausedEnter.defaultPrevented).toBe(true);
      expect(state.input).toBe('cat');
      expect(onChange).toHaveBeenCalledTimes(5);

      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
      const activeEnter = createKeyDownEvent('Enter');
      target.dispatchEvent(activeEnter);
      expect(activeEnter.preventDefault).toHaveBeenCalledTimes(1);
      expect(activeEnter.defaultPrevented).toBe(true);
      expect(state.monster.hp).toBe(57);
      expect(state.input).toBe('');
      expect(onChange).toHaveBeenCalledTimes(6);
      expect(onChange).toHaveBeenLastCalledWith(
        {
          handled: true,
          action: 'enter',
          result: { accepted: true, reason: null, damage: 3 },
        },
        state
      );

      target.dispatchEvent(createKeyDownEvent('x'));
      const shortEnter = createKeyDownEvent('Enter');
      target.dispatchEvent(shortEnter);
      expect(shortEnter.preventDefault).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledTimes(8);
      expect(onChange).toHaveBeenLastCalledWith(
        {
          handled: true,
          action: 'enter',
          result: { accepted: false, reason: 'short', damage: 0 },
        },
        state
      );

      detach();
    });

    it('does not call preventDefault or onChange on modifiers or ignored keys during fight', () => {
      const target = new EventTarget();
      const state = createActiveFightState();
      const onChange = vi.fn();

      const detach = attachKeyboard(target, state, enableWordSet, onChange);

      const ignoredEvents = [
        createKeyDownEvent('a', { ctrlKey: true }),
        createKeyDownEvent('Backspace', { metaKey: true }),
        createKeyDownEvent('Enter', { altKey: true }),
        createKeyDownEvent(' '),
        createKeyDownEvent('5'),
        createKeyDownEvent('Tab'),
        createKeyDownEvent('Shift'),
        createKeyDownEvent('ArrowLeft'),
      ];

      for (const event of ignoredEvents) {
        target.dispatchEvent(event);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(event.defaultPrevented).toBe(false);
      }
      expect(onChange).not.toHaveBeenCalled();

      detach();
    });

    it("calls preventDefault and onChange on unmodified Enter in menu/intro/won/lost while ignoring letters, Backspace, other keys, and modified keys", () => {
      const target = new EventTarget();
      const state = createRunState();
      const onChange = vi.fn();

      const detach = attachKeyboard(target, state, enableWordSet, onChange);

      for (const phase of ['menu', 'intro', 'won', 'lost']) {
        state.phase = phase;
        const ignoredInNonFight = [
          createKeyDownEvent('a'),
          createKeyDownEvent('Z', { shiftKey: true }),
          createKeyDownEvent('Backspace'),
          createKeyDownEvent(' '),
          createKeyDownEvent('Tab'),
          createKeyDownEvent('ArrowLeft'),
          createKeyDownEvent('Enter', { ctrlKey: true }),
          createKeyDownEvent('Enter', { metaKey: true }),
          createKeyDownEvent('Enter', { altKey: true }),
        ];

        for (const event of ignoredInNonFight) {
          target.dispatchEvent(event);
          expect(event.preventDefault).not.toHaveBeenCalled();
          expect(event.defaultPrevented).toBe(false);
          expect(state.phase).toBe(phase);
        }
      }
      expect(onChange).not.toHaveBeenCalled();

      const transitions = [
        { from: 'menu', to: 'intro' },
        { from: 'intro', to: 'fight' },
        { from: 'won', to: 'intro' },
        { from: 'lost', to: 'intro' },
      ];

      for (let i = 0; i < transitions.length; i += 1) {
        const { from, to } = transitions[i];
        state.phase = from;
        const enterEvent = createKeyDownEvent('Enter');
        target.dispatchEvent(enterEvent);

        expect(enterEvent.preventDefault).toHaveBeenCalledTimes(1);
        expect(enterEvent.defaultPrevented).toBe(true);
        expect(state.phase).toBe(to);
        expect(onChange).toHaveBeenCalledTimes(i + 1);
        expect(onChange).toHaveBeenLastCalledWith(
          { handled: true, action: 'phase', result: null },
          state
        );
      }

      detach();
    });

    it.each([
      { from: 'menu', to: 'intro' },
      { from: 'intro', to: 'fight' },
      { from: 'won', to: 'intro' },
      { from: 'lost', to: 'intro' },
    ])(
      "in non-fight phase '$from', repeated Enter calls preventDefault without changing state.phase or calling onChange, while repeat: false advances to '$to' and calls onChange",
      ({ from, to }) => {
        const target = new EventTarget();
        const state = createNonFightPhaseState(from);
        const beforeRepeat = structuredClone(state);
        const onChange = vi.fn();

        const detach = attachKeyboard(target, state, enableWordSet, onChange);

        const repeatEvent = createKeyDownEvent('Enter', { repeat: true });
        target.dispatchEvent(repeatEvent);

        expect(repeatEvent.preventDefault).toHaveBeenCalledTimes(1);
        expect(repeatEvent.defaultPrevented).toBe(true);
        expect(state.phase).toBe(from);
        expect(state).toEqual(beforeRepeat);
        expect(onChange).not.toHaveBeenCalled();

        const freshEvent = createKeyDownEvent('Enter', { repeat: false });
        target.dispatchEvent(freshEvent);

        expect(freshEvent.preventDefault).toHaveBeenCalledTimes(1);
        expect(freshEvent.defaultPrevented).toBe(true);
        expect(state.phase).toBe(to);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenLastCalledWith(
          { handled: true, action: 'phase', result: null },
          state
        );

        detach();
      }
    );

    it('supports both getter functions and direct values, and custom event targets', () => {
      let currentState = createActiveFightState();
      let currentWords = new Set(['ink']);
      const onChange = vi.fn();

      const listeners = new Map();
      const customTarget = {
        addEventListener(type, fn) {
          listeners.set(type, fn);
        },
        removeEventListener(type, fn) {
          if (listeners.get(type) === fn) {
            listeners.delete(type);
          }
        },
        dispatch(event) {
          listeners.get('keydown')?.(event);
        },
      };

      const detach = attachKeyboard(
        customTarget,
        () => currentState,
        () => currentWords,
        onChange
      );

      const customPrevent = vi.fn();
      customTarget.dispatch({ key: 'a', preventDefault: customPrevent });
      customTarget.dispatch({ key: 's', preventDefault: customPrevent });
      customTarget.dispatch({ key: 'k', preventDefault: customPrevent });
      expect(customPrevent).toHaveBeenCalledTimes(3);
      expect(currentState.input).toBe('ask');

      customTarget.dispatch({ key: 'Enter', preventDefault: customPrevent });
      expect(currentState.rejection).toBe('unknown');

      currentWords = new Set(['ask']);
      currentState = createActiveFightState();
      currentState.input = 'ask';

      customTarget.dispatch({ key: 'Enter', preventDefault: customPrevent });
      expect(currentState.monster.hp).toBe(57);
      expect(currentState.used.has('ask')).toBe(true);
      expect(onChange).toHaveBeenLastCalledWith(
        {
          handled: true,
          action: 'enter',
          result: { accepted: true, reason: null, damage: 3 },
        },
        currentState
      );

      detach();
      expect(listeners.has('keydown')).toBe(false);
    });

    it('detach() unregisters the listener so subsequent keydowns have no effect', () => {
      const target = new EventTarget();
      const addSpy = vi.spyOn(target, 'addEventListener');
      const removeSpy = vi.spyOn(target, 'removeEventListener');
      const state = createActiveFightState();
      const onChange = vi.fn();

      const detach = attachKeyboard(target, state, enableWordSet, onChange);

      expect(addSpy).toHaveBeenCalledTimes(1);
      const [eventType, handler] = addSpy.mock.calls[0];
      expect(eventType).toBe('keydown');

      target.dispatchEvent(createKeyDownEvent('a'));
      expect(state.input).toBe('a');
      expect(onChange).toHaveBeenCalledTimes(1);

      detach();
      expect(removeSpy).toHaveBeenCalledTimes(1);
      expect(removeSpy).toHaveBeenCalledWith('keydown', handler);

      const postDetachEvent = createKeyDownEvent('b');
      target.dispatchEvent(postDetachEvent);
      target.dispatchEvent(createKeyDownEvent('Backspace'));
      target.dispatchEvent(createKeyDownEvent('Enter'));

      expect(postDetachEvent.preventDefault).not.toHaveBeenCalled();
      expect(postDetachEvent.defaultPrevented).toBe(false);
      expect(state.input).toBe('a');
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('pure core module constraint (no DOM or real timer calls)', () => {
    it('contains no DOM references or real timer/clock calls in src/core/input.js', () => {
      expect(typeof document).toBe('undefined');
      expect(typeof window).toBe('undefined');

      const source = readFileSync(INPUT_SOURCE_PATH, 'utf8');
      const forbiddenPatterns = [
        /\bdocument\b/,
        /\bwindow\b/,
        /\bHTMLElement\b/,
        /\bHTMLCanvasElement\b/,
        /\bCanvasRenderingContext2D\b/,
        /\bElement\b/,
        /\bKeyboardEvent\b/,
        /\bEventTarget\b/,
        /\bquerySelector\b/,
        /\bgetElementById\b/,
        /\bcreateElement\b/,
        /\baddEventListener\b/,
        /\bremoveEventListener\b/,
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
