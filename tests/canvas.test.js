import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { createFightState, advanceFight, submitWord } from '../src/core/fight.js';
import { renderStatus, renderFight } from '../src/ui/canvas.js';
import { startGame } from '../src/ui/app.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const rawWordsText = readFileSync(WORDS_FILE_PATH, 'utf8');

function createMockContext() {
  const fillTextCalls = [];
  const fillRectCalls = [];
  const clearRectCalls = [];
  const strokeRectCalls = [];

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    clearRect: vi.fn((x, y, width, height) => {
      clearRectCalls.push({ x, y, width, height });
    }),
    fillRect: vi.fn((x, y, width, height) => {
      fillRectCalls.push({
        x,
        y,
        width,
        height,
        fillStyle: ctx.fillStyle,
      });
    }),
    strokeRect: vi.fn((x, y, width, height) => {
      strokeRectCalls.push({
        x,
        y,
        width,
        height,
        strokeStyle: ctx.strokeStyle,
        lineWidth: ctx.lineWidth,
      });
    }),
    fillText: vi.fn((text, x, y) => {
      fillTextCalls.push({
        text,
        x,
        y,
        fillStyle: ctx.fillStyle,
        font: ctx.font,
        textAlign: ctx.textAlign,
        textBaseline: ctx.textBaseline,
      });
    }),
    getCalls: () => ({
      fillTextCalls,
      fillRectCalls,
      clearRectCalls,
      strokeRectCalls,
    }),
    resetRecorded: () => {
      fillTextCalls.length = 0;
      fillRectCalls.length = 0;
      clearRectCalls.length = 0;
      strokeRectCalls.length = 0;
      ctx.clearRect.mockClear();
      ctx.fillRect.mockClear();
      ctx.strokeRect.mockClear();
      ctx.fillText.mockClear();
    },
  };

  return ctx;
}

function getLatestFrameTexts(ctx) {
  return ctx.getCalls().fillTextCalls.map((call) => call.text);
}

function createMockCanvas(width = 800, height = 500) {
  const ctx = createMockContext();
  const canvas = {
    width,
    height,
    getContext: vi.fn((type) => (type === '2d' ? ctx : null)),
  };
  return { canvas, ctx };
}

function createFakeRafClock(initialMs = 1000) {
  let now = initialMs;
  let nextId = 1;
  const scheduled = new Map();

  const nowFn = vi.fn(() => now);
  const requestFrame = vi.fn((cb) => {
    const id = nextId++;
    scheduled.set(id, cb);
    return id;
  });
  const cancelFrame = vi.fn((id) => {
    scheduled.delete(id);
  });

  function step(dtMs) {
    now += dtMs;
    const entries = [...scheduled.entries()];
    if (entries.length === 0) {
      throw new Error('Expected a scheduled animation frame');
    }
    const [id, cb] = entries[0];
    scheduled.delete(id);
    cb(now);
  }

  return {
    nowFn,
    requestFrame,
    cancelFrame,
    scheduled,
    step,
  };
}

function pressKey(target, key) {
  const event = new Event('keydown', { cancelable: true });
  Object.defineProperty(event, 'key', { value: key, enumerable: true });
  vi.spyOn(event, 'preventDefault');
  target.dispatchEvent(event);
  return event;
}

function typeWordAndSubmit(target, word) {
  for (const ch of word) {
    pressKey(target, ch);
  }
  pressKey(target, 'Enter');
}

describe('Phase 1 Task 5: minimal canvas rendering and game loop', () => {
  describe('renderStatus (src/ui/canvas.js)', () => {
    it('clears and fills the canvas background and draws centered status text', () => {
      const ctx = createMockContext();

      renderStatus(ctx, 'Loading word list...', 800, 500, false);

      const { clearRectCalls, fillRectCalls, fillTextCalls } = ctx.getCalls();
      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 500);
      expect(clearRectCalls).toEqual([{ x: 0, y: 0, width: 800, height: 500 }]);

      expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 800, 500);
      expect(fillRectCalls).toHaveLength(1);

      expect(ctx.fillText).toHaveBeenCalledWith('Loading word list...', 400, 250);
      expect(fillTextCalls).toHaveLength(1);
      expect(fillTextCalls[0]).toMatchObject({
        text: 'Loading word list...',
        x: 400,
        y: 250,
        textAlign: 'center',
        textBaseline: 'middle',
      });
    });

    it('uses error styling when isError = true vs normal styling when isError = false', () => {
      const ctx = createMockContext();

      renderStatus(ctx, 'Normal status', 640, 360, false);
      const normalCall = ctx.getCalls().fillTextCalls[0];

      ctx.resetRecorded();

      renderStatus(ctx, 'Failed to load words', 640, 360, true);
      const errorCall = ctx.getCalls().fillTextCalls[0];

      expect(normalCall.text).toBe('Normal status');
      expect(normalCall.x).toBe(320);
      expect(normalCall.y).toBe(180);

      expect(errorCall.text).toBe('Failed to load words');
      expect(errorCall.x).toBe(320);
      expect(errorCall.y).toBe(180);

      expect(errorCall.fillStyle).not.toBe(normalCall.fillStyle);
      expect(normalCall.fillStyle).toBe('#f0ece2');
      expect(errorCall.fillStyle).toBe('#ff6b6b');
    });

    it('falls back to default dimensions and ignores invalid canvas contexts safely', () => {
      const ctx = createMockContext();
      renderStatus(ctx, 'Default size', 0, Number.NaN);

      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 500);
      expect(ctx.fillText).toHaveBeenCalledWith('Default size', 400, 250);

      expect(() => renderStatus(null, 'No context')).not.toThrow();
      expect(() => renderStatus({}, 'Missing methods')).not.toThrow();
    });
  });

  describe('renderFight (src/ui/canvas.js)', () => {
    it('draws Monster name, Monster HP, Player HP, initial 1.5s pause with note, and Input without rejection', () => {
      const ctx = createMockContext();
      const state = createFightState();

      renderFight(ctx, state, 800, 500);

      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 500);
      expect(ctx.fillRect).toHaveBeenCalled();
      expect(ctx.strokeRect).toHaveBeenCalled();
      expect(ctx.fillText).toHaveBeenCalled();

      const texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('Blot');
      expect(texts).toContain('Monster HP: 60 / 60');
      expect(texts).toContain(`Player HP: 100 / ${CONFIG.fight.playerMaxHp}`);
      expect(texts).toContain('Pause: 1.5s');
      expect(texts).toContain('Enter is paused — typing allowed');
      expect(texts).toContain('Input: _');
      expect(texts.some((text) => text.startsWith('Rejected:'))).toBe(false);
      expect(texts).not.toContain('INCOMING ATTACK');
      expect(texts).not.toContain('BLOCKED');
    });

    it('draws active unblocked attack countdown and INCOMING ATTACK, switching to BLOCKED when blocked', () => {
      const ctx = createMockContext();
      const state = createFightState();

      // Exit initial 1.5s pause into a 3.6s attack (30 * 120 ms) and advance 500 ms
      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
      advanceFight(state, 500, () => 0);
      state.hp = 85;
      state.input = 'qui';

      renderFight(ctx, state, 800, 500);

      const unblockedCalls = ctx.getCalls().fillTextCalls;
      const unblockedTexts = unblockedCalls.map((call) => call.text);
      expect(unblockedTexts).toContain('Blot');
      expect(unblockedTexts).toContain('Monster HP: 60 / 60');
      expect(unblockedTexts).toContain('Player HP: 85 / 100');
      expect(unblockedTexts).toContain('INCOMING ATTACK');
      expect(unblockedTexts).toContain('Attack: 3.1s / 3.6s');
      expect(unblockedTexts).toContain('Input: qui_');
      expect(unblockedTexts).not.toContain('BLOCKED');
      expect(unblockedTexts.some((text) => text.startsWith('Pause:'))).toBe(false);

      const incomingCall = unblockedCalls.find((call) => call.text === 'INCOMING ATTACK');
      expect(incomingCall.fillStyle).toBe('#ff6b6b');

      // Submitting a valid word blocks the attack while countdown keeps running
      submitWord(state, 'quill', new Set(['quill']));
      state.input = '';
      ctx.resetRecorded();

      renderFight(ctx, state, 800, 500);

      const blockedCalls = ctx.getCalls().fillTextCalls;
      const blockedTexts = blockedCalls.map((call) => call.text);
      expect(blockedTexts).toContain('BLOCKED');
      expect(blockedTexts).toContain('Attack: 3.1s / 3.6s');
      expect(blockedTexts).toContain('Monster HP: 55 / 60');
      expect(blockedTexts).toContain('Input: _');
      expect(blockedTexts).not.toContain('INCOMING ATTACK');

      const blockedCall = blockedCalls.find((call) => call.text === 'BLOCKED');
      expect(blockedCall.fillStyle).toBe('#6ee7b7');
    });

    it('draws current input and shows Rejected reason only when state.rejection is present', () => {
      const ctx = createMockContext();
      const state = createFightState();
      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);

      state.input = 'blorp';
      state.rejection = null;
      renderFight(ctx, state, 800, 500);

      let texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('Input: blorp_');
      expect(texts.some((text) => text.startsWith('Rejected:'))).toBe(false);

      ctx.resetRecorded();
      state.rejection = 'unknown';
      renderFight(ctx, state, 800, 500);

      const calls = ctx.getCalls().fillTextCalls;
      texts = calls.map((call) => call.text);
      expect(texts).toContain('Input: blorp_');
      expect(texts).toContain('Rejected: unknown');

      const rejectedCall = calls.find((call) => call.text === 'Rejected: unknown');
      expect(rejectedCall.fillStyle).toBe('#ff6b6b');
    });

    it("draws YOU WIN when phase === 'won' and YOU LOST when phase === 'lost'", () => {
      const ctx = createMockContext();
      const wonState = createFightState();
      wonState.phase = 'won';
      wonState.monster.hp = 0;

      renderFight(ctx, wonState, 800, 500);
      let texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('YOU WIN');
      expect(texts).toContain('Monster HP: 0 / 60');
      expect(texts).toContain('Player HP: 100 / 100');
      expect(texts).not.toContain('YOU LOST');
      expect(texts).not.toContain('INCOMING ATTACK');
      expect(texts).not.toContain('BLOCKED');

      ctx.resetRecorded();

      const lostState = createFightState();
      lostState.phase = 'lost';
      lostState.hp = 0;

      renderFight(ctx, lostState, 800, 500);
      texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('YOU LOST');
      expect(texts).toContain('Player HP: 0 / 100');
      expect(texts).toContain('Monster HP: 60 / 60');
      expect(texts).not.toContain('YOU WIN');
      expect(texts).not.toContain('INCOMING ATTACK');
      expect(texts).not.toContain('BLOCKED');
    });

    it('handles null state and missing context safely', () => {
      const ctx = createMockContext();
      renderFight(ctx, null, 800, 500);

      const call = ctx.getCalls().fillTextCalls[0];
      expect(call.text).toBe('No active fight');
      expect(call.fillStyle).toBe('#ff6b6b');

      expect(() => renderFight(null, createFightState())).not.toThrow();
    });
  });

  describe('startGame (src/ui/app.js)', () => {
    it("throws TypeError when canvas or getContext('2d') is missing", () => {
      expect(() => startGame()).toThrow(TypeError);
      expect(() => startGame(null)).toThrow(TypeError);
      expect(() => startGame({})).toThrow(TypeError);
      expect(() => startGame({ getContext: () => null })).toThrow(TypeError);
      expect(() =>
        startGame({ getContext: (type) => (type === 'webgl' ? {} : null) })
      ).toThrow(TypeError);
    });

    it('renders loading text initially, loads via injected fetchFn, and handles 404 / failed loads', async () => {
      const { canvas, ctx } = createMockCanvas();
      const target = new EventTarget();
      const addListenerSpy = vi.spyOn(target, 'addEventListener');
      const clock = createFakeRafClock();

      const fetch404 = vi.fn(async () => ({
        ok: false,
        status: 404,
        text: async () => 'Not Found',
      }));

      const game = startGame(canvas, {
        fetchFn: fetch404,
        wordsUrl: '/missing/words.txt',
        target,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      // Loading text is rendered synchronously before the fetch settles
      const initialCalls = ctx.getCalls().fillTextCalls;
      expect(initialCalls).toHaveLength(1);
      expect(initialCalls[0].text).toBe('Loading word list...');
      expect(initialCalls[0].fillStyle).toBe('#f0ece2');
      expect(game.getState()).toBeNull();

      ctx.resetRecorded();

      await expect(game.ready).rejects.toThrow(/404/);

      expect(fetch404).toHaveBeenCalledTimes(1);
      expect(fetch404).toHaveBeenCalledWith('/missing/words.txt');

      const errorCalls = ctx.getCalls().fillTextCalls;
      expect(errorCalls).toHaveLength(1);
      expect(errorCalls[0].text).toContain('404');
      expect(errorCalls[0].fillStyle).toBe('#ff6b6b');
      expect(addListenerSpy).not.toHaveBeenCalled();
      expect(clock.requestFrame).not.toHaveBeenCalled();
      expect(game.getState()).toBeNull();
    });

    it('handles network rejection during load by drawing error status and rejecting ready', async () => {
      const { canvas, ctx } = createMockCanvas();
      const target = new EventTarget();
      const clock = createFakeRafClock();
      const fetchError = vi.fn(async () => {
        throw new Error('Network offline');
      });

      const game = startGame(canvas, {
        fetchFn: fetchError,
        target,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      await expect(game.ready).rejects.toThrow('Network offline');

      const calls = ctx.getCalls().fillTextCalls;
      const lastCall = calls[calls.length - 1];
      expect(lastCall.text).toBe('Network offline');
      expect(lastCall.fillStyle).toBe('#ff6b6b');
      expect(clock.requestFrame).not.toHaveBeenCalled();
    });

    it('aborts cleanly when stop() is called before the word list finishes loading', async () => {
      const { canvas, ctx } = createMockCanvas();
      const target = new EventTarget();
      const addListenerSpy = vi.spyOn(target, 'addEventListener');
      const removeListenerSpy = vi.spyOn(target, 'removeEventListener');
      const clock = createFakeRafClock();

      let resolveFetch;
      const pendingFetch = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          })
      );

      const game = startGame(canvas, {
        fetchFn: pendingFetch,
        target,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      expect(getLatestFrameTexts(ctx)).toEqual(['Loading word list...']);
      ctx.resetRecorded();

      // Stop before fetch completes (including duplicate stop() call)
      game.stop();
      game.stop();

      resolveFetch({
        ok: true,
        status: 200,
        text: async () => 'cat\r\ndog\r\nquill\r\n',
      });

      await expect(game.ready).resolves.toBeUndefined();

      expect(addListenerSpy).not.toHaveBeenCalled();
      expect(removeListenerSpy).not.toHaveBeenCalled();
      expect(clock.requestFrame).not.toHaveBeenCalled();
      expect(clock.cancelFrame).not.toHaveBeenCalled();
      expect(game.getState()).toBeNull();
      expect(ctx.getCalls().fillTextCalls).toEqual([]);
    });

    it('does not render error status when stop() is called before a failing word list fetch rejects', async () => {
      const { canvas, ctx } = createMockCanvas();
      const target = new EventTarget();
      const addListenerSpy = vi.spyOn(target, 'addEventListener');
      const clock = createFakeRafClock();

      let rejectFetch;
      const pendingFetch = vi.fn(
        () =>
          new Promise((_, reject) => {
            rejectFetch = reject;
          })
      );

      const game = startGame(canvas, {
        fetchFn: pendingFetch,
        target,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      ctx.resetRecorded();
      game.stop();
      rejectFetch(new Error('Aborted after stop'));

      await expect(game.ready).rejects.toThrow('Aborted after stop');
      expect(addListenerSpy).not.toHaveBeenCalled();
      expect(clock.requestFrame).not.toHaveBeenCalled();
      expect(ctx.getCalls().fillTextCalls).toEqual([]);
    });

    it('cleans up keyboard listener and pending RAF when stop() is called mid-fight', async () => {
      const { canvas } = createMockCanvas();
      const target = new EventTarget();
      const addListenerSpy = vi.spyOn(target, 'addEventListener');
      const removeListenerSpy = vi.spyOn(target, 'removeEventListener');
      const clock = createFakeRafClock(100);
      const fetchFn = vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => 'cat\r\ndog\r\nquill\r\n',
      }));

      const game = startGame(canvas, {
        fetchFn,
        target,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      await game.ready;

      const attachedHandler = addListenerSpy.mock.calls[0][1];
      const scheduledFrameId = [...clock.scheduled.keys()][0];
      const scheduledCallback = clock.scheduled.get(scheduledFrameId);
      expect(clock.scheduled.size).toBe(1);

      game.stop();

      expect(removeListenerSpy).toHaveBeenCalledTimes(1);
      expect(removeListenerSpy).toHaveBeenCalledWith('keydown', attachedHandler);
      expect(clock.cancelFrame).toHaveBeenCalledTimes(1);
      expect(clock.cancelFrame).toHaveBeenCalledWith(scheduledFrameId);
      expect(clock.scheduled.size).toBe(0);

      // Stale RAF callback or post-stop keydown does not advance state or reschedule
      scheduledCallback(5000);
      const postStopKey = pressKey(target, 'a');
      expect(postStopKey.preventDefault).not.toHaveBeenCalled();
      expect(game.getState().pauseMs).toBe(1500);
      expect(game.getState().input).toBe('');
      expect(clock.requestFrame).toHaveBeenCalledTimes(1);
    });

    it('drives a full win against Monster 1 via keyboard input + fake clock/RAF and cleans up', async () => {
      const { canvas, ctx } = createMockCanvas(800, 500);
      const target = new EventTarget();
      const addListenerSpy = vi.spyOn(target, 'addEventListener');
      const removeListenerSpy = vi.spyOn(target, 'removeEventListener');
      const clock = createFakeRafClock(1000);
      const fetchFn = vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => rawWordsText,
      }));

      const game = startGame(canvas, {
        fetchFn,
        target,
        randomFn: () => 0,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      await game.ready;
      expect(fetchFn).toHaveBeenCalledWith('./words.txt');

      const state = game.getState();
      expect(state).not.toBeNull();
      expect(state.phase).toBe('fight');
      expect(state.monster.name).toBe('Blot');
      expect(state.monster.hp).toBe(60);
      expect(state.hp).toBe(100);
      expect(state.pauseMs).toBe(1500);

      expect(addListenerSpy).toHaveBeenCalledTimes(1);
      expect(addListenerSpy.mock.calls[0][0]).toBe('keydown');
      const attachedHandler = addListenerSpy.mock.calls[0][1];
      expect(clock.scheduled.size).toBe(1);

      // Type and edit during initial 1.5s pause; Enter is ignored while paused
      pressKey(target, 'c');
      pressKey(target, 'a');
      pressKey(target, 'x');
      pressKey(target, 'Backspace');
      pressKey(target, 't');
      pressKey(target, 'Enter');
      expect(state.input).toBe('cat');
      expect(state.monster.hp).toBe(60);

      // Advance past initial 1.5s pause -> Attack 1 starts (30 * 120 = 3600 ms)
      ctx.resetRecorded();
      clock.step(1500);
      expect(state.pauseMs).toBe(0);
      expect(state.attack.totalMs).toBe(3600);
      expect(state.attack.remainingMs).toBe(3600);
      expect(state.attack.blocked).toBe(false);
      expect(getLatestFrameTexts(ctx)).toContain('INCOMING ATTACK');
      expect(getLatestFrameTexts(ctx)).toContain('Attack: 3.6s / 3.6s');
      expect(getLatestFrameTexts(ctx)).toContain('Input: cat_');

      // Submit buffered 'cat' (3 damage, blocks Attack 1)
      ctx.resetRecorded();
      pressKey(target, 'Enter');
      expect(state.monster.hp).toBe(57);
      expect(state.attack.blocked).toBe(true);
      expect(state.input).toBe('');
      expect(getLatestFrameTexts(ctx)).toContain('BLOCKED');
      expect(getLatestFrameTexts(ctx)).toContain('Monster HP: 57 / 60');

      // Verify rejected word draws notice without losing HP, then clear via Backspace
      ctx.resetRecorded();
      typeWordAndSubmit(target, 'blorp');
      expect(state.rejection).toBe('unknown');
      expect(getLatestFrameTexts(ctx)).toContain('Rejected: unknown');
      for (let i = 0; i < 'blorp'.length; i += 1) {
        pressKey(target, 'Backspace');
      }
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();

      // Finish blocked Attack 1 and the 1.5s pause before Attack 2
      clock.step(3600);
      expect(state.hp).toBe(100);
      expect(state.pauseMs).toBe(1500);
      clock.step(1500);
      expect(state.pauseMs).toBe(0);
      expect(state.attack.blocked).toBe(false);

      // Deal remaining 57 damage (13 + 13 + 13 + 12 + 17 >= 57) via keyboard
      typeWordAndSubmit(target, 'counterattack');
      typeWordAndSubmit(target, 'blacksmithing');
      typeWordAndSubmit(target, 'thunderstorms');
      typeWordAndSubmit(target, 'alphabetical');
      expect(state.monster.hp).toBe(6);
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);

      const requestCountBeforeWin = clock.requestFrame.mock.calls.length;
      ctx.resetRecorded();
      typeWordAndSubmit(target, 'misinterpretation');

      expect(state.monster.hp).toBe(0);
      expect(state.hp).toBe(100);
      expect(state.phase).toBe('won');
      expect(state.input).toBe('');

      const winTexts = getLatestFrameTexts(ctx);
      expect(winTexts).toContain('YOU WIN');
      expect(winTexts).toContain('Monster HP: 0 / 60');
      expect(winTexts).toContain('Player HP: 100 / 100');

      // Keyboard listener removed and scheduled RAF cancelled without scheduling more
      expect(removeListenerSpy).toHaveBeenCalledTimes(1);
      expect(removeListenerSpy).toHaveBeenCalledWith('keydown', attachedHandler);
      expect(clock.cancelFrame).toHaveBeenCalledTimes(1);
      expect(clock.scheduled.size).toBe(0);
      expect(clock.requestFrame.mock.calls.length).toBe(requestCountBeforeWin);

      // Post-win key presses are ignored
      const postWinKey = pressKey(target, 'a');
      expect(postWinKey.preventDefault).not.toHaveBeenCalled();
      expect(state.input).toBe('');
    });

    it('drives a full loss against Monster 1 via fake clock/RAF unblocked attacks and cleans up', async () => {
      const { canvas, ctx } = createMockCanvas(800, 500);
      const target = new EventTarget();
      const addListenerSpy = vi.spyOn(target, 'addEventListener');
      const removeListenerSpy = vi.spyOn(target, 'removeEventListener');
      const clock = createFakeRafClock(0);
      const fetchFn = vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => rawWordsText,
      }));

      const game = startGame(canvas, {
        fetchFn,
        target,
        randomFn: () => 0,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
      });

      await game.ready;
      expect(fetchFn).toHaveBeenCalledWith('./words.txt');

      const state = game.getState();
      const attachedHandler = addListenerSpy.mock.calls[0][1];
      const expectedHp = [85, 70, 55, 40, 25, 10, 0];

      for (let i = 0; i < expectedHp.length; i += 1) {
        // 1.5s pause ends and starts a 3600 ms attack
        clock.step(1500);
        expect(state.pauseMs).toBe(0);
        expect(state.attack.remainingMs).toBe(3600);
        expect(clock.scheduled.size).toBe(1);

        const requestCountBeforeTick = clock.requestFrame.mock.calls.length;
        ctx.resetRecorded();
        clock.step(3600);

        expect(state.hp).toBe(expectedHp[i]);
        if (i < expectedHp.length - 1) {
          expect(state.phase).toBe('fight');
          expect(state.pauseMs).toBe(1500);
          expect(clock.scheduled.size).toBe(1);
          expect(clock.requestFrame.mock.calls.length).toBe(requestCountBeforeTick + 1);
        } else {
          expect(state.phase).toBe('lost');
          expect(clock.scheduled.size).toBe(0);
          expect(clock.requestFrame.mock.calls.length).toBe(requestCountBeforeTick);
        }
      }

      const lossTexts = getLatestFrameTexts(ctx);
      expect(lossTexts).toContain('YOU LOST');
      expect(lossTexts).toContain('Player HP: 0 / 100');
      expect(lossTexts).toContain('Monster HP: 60 / 60');

      expect(removeListenerSpy).toHaveBeenCalledTimes(1);
      expect(removeListenerSpy).toHaveBeenCalledWith('keydown', attachedHandler);

      // Post-loss key presses are ignored
      const postLossKey = pressKey(target, 'c');
      expect(postLossKey.preventDefault).not.toHaveBeenCalled();
      expect(state.input).toBe('');
    });
  });
});
