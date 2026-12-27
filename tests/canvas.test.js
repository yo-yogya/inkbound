import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { adaptMonster } from '../src/adapt/adapt.js';
import { createFightState, advanceFight, submitWord } from '../src/core/fight.js';
import { createKeys } from '../src/core/keys.js';
import { TUTORIAL_TEXT, MONSTER_FLAVOUR, ATTACK_LINES } from '../src/core/placeholders.js';
import { createRunState, advancePhase } from '../src/core/run.js';
import { renderStatus, renderFight } from '../src/ui/canvas.js';
import { startGame } from '../src/ui/app.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const rawWordsText = readFileSync(WORDS_FILE_PATH, 'utf8');

function createMockContext() {
  const fillTextCalls = [];
  const latestFrameTexts = [];
  const fillRectCalls = [];
  const clearRectCalls = [];
  const strokeRectCalls = [];
  const lineCalls = [];
  let currentPath = [];

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    clearRect: vi.fn((x, y, width, height) => {
      latestFrameTexts.length = 0;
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
      latestFrameTexts.push(text);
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
    beginPath: vi.fn(() => {
      currentPath = [];
    }),
    moveTo: vi.fn((x, y) => {
      currentPath.push({ type: 'moveTo', x, y });
    }),
    lineTo: vi.fn((x, y) => {
      currentPath.push({ type: 'lineTo', x, y });
    }),
    stroke: vi.fn(() => {
      lineCalls.push({
        path: [...currentPath],
        strokeStyle: ctx.strokeStyle,
        lineWidth: ctx.lineWidth,
      });
    }),
    measureText: vi.fn((text) => ({
      width: String(text ?? '').length * 9.6,
    })),
    getCalls: () => ({
      fillTextCalls,
      latestFrameTexts,
      fillRectCalls,
      clearRectCalls,
      strokeRectCalls,
      lineCalls,
    }),
    resetRecorded: () => {
      fillTextCalls.length = 0;
      latestFrameTexts.length = 0;
      fillRectCalls.length = 0;
      clearRectCalls.length = 0;
      strokeRectCalls.length = 0;
      lineCalls.length = 0;
      currentPath = [];
      ctx.clearRect.mockClear();
      ctx.fillRect.mockClear();
      ctx.strokeRect.mockClear();
      ctx.fillText.mockClear();
      ctx.beginPath.mockClear();
      ctx.moveTo.mockClear();
      ctx.lineTo.mockClear();
      ctx.stroke.mockClear();
      ctx.measureText.mockClear();
    },
  };

  return ctx;
}

function getLatestFrameTexts(ctx) {
  return [...ctx.getCalls().latestFrameTexts];
}

function createMockCanvas(width = 800, height = 600) {
  const ctx = createMockContext();
  const events = new EventTarget();
  const canvas = {
    width,
    height,
    getContext: vi.fn((type) => (type === '2d' ? ctx : null)),
    addEventListener: vi.fn((type, listener, options) => {
      events.addEventListener(type, listener, options);
    }),
    removeEventListener: vi.fn((type, listener, options) => {
      events.removeEventListener(type, listener, options);
    }),
    dispatchEvent: vi.fn((event) => events.dispatchEvent(event)),
  };
  return { canvas, ctx };
}

function createMockSoundController() {
  return {
    unlock: vi.fn(),
    playType: vi.fn(),
    playJam: vi.fn(),
    playCracked: vi.fn(),
    playAccept: vi.fn(),
    playReject: vi.fn(),
    playRepair: vi.fn(),
    playHit: vi.fn(),
    playVictory: vi.fn(),
    playDefeat: vi.fn(),
  };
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

  function advance(dtMs) {
    now += dtMs;
  }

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
    advance,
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

function clickCanvas(canvas) {
  const event = new Event('click', { cancelable: true });
  canvas.dispatchEvent(event);
  return event;
}

function typeWordAndSubmit(target, clock, state, word, gapMs = 120) {
  if (state.pauseMs > 0) {
    clock.step(state.pauseMs);
  }

  for (const ch of word) {
    clock.advance(gapMs);
    pressKey(target, ch);
  }

  clock.step(0);
  if (state.pauseMs > 0) {
    clock.step(state.pauseMs);
  }

  pressKey(target, 'Enter');
}

describe('Phase 2 canvas rendering and full-run game loop', () => {
  describe('renderStatus (src/ui/canvas.js)', () => {
    it('clears and fills the 800x600 canvas background and draws centered status text', () => {
      const ctx = createMockContext();

      renderStatus(ctx, 'Loading word list...', 800, 600, false);

      const { clearRectCalls, fillRectCalls, fillTextCalls } = ctx.getCalls();
      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
      expect(clearRectCalls).toEqual([{ x: 0, y: 0, width: 800, height: 600 }]);

      expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);
      expect(fillRectCalls).toHaveLength(1);

      expect(ctx.fillText).toHaveBeenCalledWith('Loading word list...', 400, 300);
      expect(fillTextCalls).toHaveLength(1);
      expect(fillTextCalls[0]).toMatchObject({
        text: 'Loading word list...',
        x: 400,
        y: 300,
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

      expect(errorCall.fillStyle).toBe('#ff6b6b');
      expect(normalCall.fillStyle).toBe('#f0ece2');
    });

    it('falls back to default 800x600 dimensions and ignores invalid canvas contexts safely', () => {
      const ctx = createMockContext();
      renderStatus(ctx, 'Default size', 0, Number.NaN);

      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
      expect(ctx.fillText).toHaveBeenCalledWith('Default size', 400, 300);

      expect(() => renderStatus(null, 'No context')).not.toThrow();
      expect(() => renderStatus({}, 'Missing methods')).not.toThrow();
    });
  });

  describe('renderFight (src/ui/canvas.js)', () => {
    it("renders the 'menu' screen at 800x600", () => {
      const ctx = createMockContext();
      const state = createRunState();
      expect(state.phase).toBe('menu');

      renderFight(ctx, state, 800, 600);

      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
      const texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('INKBOUND');
      expect(texts).toContain('Your keyboard is your health bar.');
      expect(texts).toContain('Press Enter or Click to Begin');
      expect(texts).toContain('1. Blot (60 HP)  •  2. Smudge (90 HP)  •  3. The Redactor (130 HP)');
      expect(texts.some((t) => t.startsWith('Input:'))).toBe(false);
      expect(texts.some((t) => t.startsWith('Rejected:'))).toBe(false);
    });

    it("renders the 'intro' screen for Monster 1 with tutorial and flavour, without learned traits", () => {
      const ctx = createMockContext();
      const state = createRunState();
      advancePhase(state);
      expect(state.phase).toBe('intro');

      renderFight(ctx, state, 800, 600);

      const texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('Monster 1 of 3: Blot');
      expect(texts).toContain('HP: 60  |  Speed: 120 ms/char');
      expect(texts).toContain(MONSTER_FLAVOUR[0]);
      expect(texts).toContain('HOW TO DUEL');
      for (const line of TUTORIAL_TEXT) {
        expect(texts).toContain(line);
      }
      expect(texts).toContain('Broken keys: 0/5 (vowels: 0/1)');
      expect(texts).toContain('Press Enter or Click to Fight');

      expect(texts).not.toContain('ADAPTED TRAITS — IT LEARNED FROM YOU');
      expect(texts.some((t) => t.startsWith('Armour:'))).toBe(false);
      expect(texts.some((t) => t.startsWith('Targets:'))).toBe(false);
      expect(texts.some((t) => t.startsWith('Input:'))).toBe(false);
      expect(texts.some((t) => t.startsWith('Rejected:'))).toBe(false);
    });

    it("renders the 'intro' screen for Monsters 2 and 3 (isAdapted) with Armour, Speed, Targets, and prompt", () => {
      const ctx = createMockContext();
      const keys = createKeys();
      keys.e.uses = 14;
      keys.t.uses = 8;
      keys.m.totalMs = 600;
      keys.m.samples = 1;
      keys.d.totalMs = 450;
      keys.d.samples = 1;
      keys.a.totalMs = 1500;
      keys.a.samples = 8; // total 2550 / 10 = 255 ms -> 0.85 factor

      // Monster 2 (Smudge)
      const smudgeState = createRunState();
      smudgeState.keys = keys;
      smudgeState.monsterIndex = 1;
      smudgeState.monster = adaptMonster(CONFIG.monsters[1], 1, keys);
      smudgeState.phase = 'intro';

      renderFight(ctx, smudgeState, 800, 600);
      let texts = getLatestFrameTexts(ctx);

      expect(texts).toContain('Monster 2 of 3: Smudge');
      expect(texts).toContain(MONSTER_FLAVOUR[1]);
      expect(texts).toContain('ADAPTED TRAITS — IT LEARNED FROM YOU');
      expect(texts).toContain('Armour: E');
      expect(texts).toContain(`Speed: ${Math.round(smudgeState.monster.charMs)} ms/char`);
      expect(texts).toContain('Targets: M, D');
      expect(texts).toContain('Press Enter or Click to Fight');
      expect(texts).not.toContain('HOW TO DUEL');

      // Monster 3 (The Redactor)
      ctx.resetRecorded();
      const redactorState = createRunState();
      redactorState.keys = keys;
      redactorState.monsterIndex = 2;
      redactorState.monster = adaptMonster(CONFIG.monsters[2], 2, keys);
      redactorState.phase = 'intro';

      renderFight(ctx, redactorState, 800, 600);
      texts = getLatestFrameTexts(ctx);

      expect(texts).toContain('Monster 3 of 3: The Redactor');
      expect(texts).toContain(MONSTER_FLAVOUR[2]);
      expect(texts).toContain('ADAPTED TRAITS — IT LEARNED FROM YOU');
      expect(texts).toContain('Armour: E');
      expect(texts).toContain(`Speed: ${Math.round(redactorState.monster.charMs)} ms/char`);
      expect(texts).toContain('Targets: M, D');
      expect(texts).toContain('Press Enter or Click to Fight');
      expect(texts).not.toContain('HOW TO DUEL');
    });

    it("renders the 'fight' screen with monster header, pause, letter-by-letter attack line, combo, repair, input, and rejection", () => {
      const ctx = createMockContext();
      const state = createRunState();
      advancePhase(state); // menu -> intro
      advancePhase(state); // intro -> fight

      // 1. Initial 1.5 s pause
      renderFight(ctx, state, 800, 600);
      let texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('Blot (1/3)');
      expect(texts).toContain('Monster HP: 60 / 60');
      expect(texts).toContain(`Player HP: 100 / ${CONFIG.fight.playerMaxHp}`);
      expect(texts).toContain('Pause: 1.5s');
      expect(texts).toContain('Enter is paused — typing allowed');
      expect(texts).toContain('Chain: 0 (1.00x)');
      expect(texts).toContain('Next: ANY');
      expect(texts).toContain('Repair in 5');
      expect(texts).toContain('Input: _');
      expect(texts.some((t) => t.startsWith('Rejected:'))).toBe(false);
      expect(texts).not.toContain('INCOMING ATTACK');
      expect(texts).not.toContain('BLOCKED');

      // 2. Active unblocked attack with letter-by-letter reveal + badges + combo + rejection
      ctx.resetRecorded();
      advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
      const expectedLine = ATTACK_LINES[0][0];
      advanceFight(state, CONFIG.monsters[0].charMs * 7, () => 0);
      expect(state.attack.shown).toBe(7);

      state.monster.armour = 'e';
      state.monster.targets = ['q', 'z'];
      state.hp = 85;
      state.chain = 2;
      state.lastLetter = 't';
      state.input = 'blorp';
      state.rejection = 'unknown';

      renderFight(ctx, state, 800, 600);
      const activeCalls = ctx.getCalls().fillTextCalls;
      texts = activeCalls.map((c) => c.text);

      expect(texts).toContain('Blot (1/3)');
      expect(texts).toContain('Armour: E');
      expect(texts).toContain('Targets: Q, Z');
      expect(texts).toContain('INCOMING ATTACK');
      expect(texts).toContain(expectedLine.slice(0, 7));
      expect(texts).toContain('·'.repeat(expectedLine.length - 7));
      expect(texts).not.toContain(expectedLine);
      expect(texts).toContain('Player HP: 85 / 100');
      expect(texts).toContain('Chain: 2 (1.25x)');
      expect(texts).toContain('Next: T');
      expect(texts).toContain('Repair in 3');
      expect(texts).toContain('Input: blorp_');
      expect(texts).toContain('Rejected: unknown');

      expect(activeCalls.find((c) => c.text === 'INCOMING ATTACK').fillStyle).toBe('#ff6b6b');
      expect(activeCalls.find((c) => c.text === 'Rejected: unknown').fillStyle).toBe('#ff6b6b');

      // 3. Blocked attack + chain 5 REPAIRED! + waiver when lastLetter is broken
      ctx.resetRecorded();
      state.rejection = null;
      state.input = '';
      submitWord(state, 'quill', new Set(['quill']));
      state.chain = 5;
      state.lastLetter = 'q';
      state.keys.q.wear = state.keys.q.durability; // broken -> waiver

      renderFight(ctx, state, 800, 600);
      const blockedCalls = ctx.getCalls().fillTextCalls;
      texts = blockedCalls.map((c) => c.text);

      expect(texts).toContain('BLOCKED');
      expect(texts).toContain(expectedLine.slice(0, 7));
      expect(texts).toContain('Chain: 5 (2.00x)');
      expect(texts).toContain('Next: ANY (waiver)');
      expect(texts).toContain('REPAIRED!');
      expect(texts.some((t) => t.startsWith('Rejected:'))).toBe(false);

      expect(blockedCalls.find((c) => c.text === 'BLOCKED').fillStyle).toBe('#6ee7b7');
      expect(blockedCalls.find((c) => c.text === 'REPAIRED!').fillStyle).toBe('#6ee7b7');
    });

    it('renders the 3-row QWERTY keyboard with 26 keycaps, broken summary, cracked amber style, and broken red-X lines', () => {
      const ctx = createMockContext();
      const state = createRunState();
      advancePhase(state);
      advancePhase(state);

      // Crack 's' (9/12 = 75% >= 70%), break 'q' (12/12) and vowel 'a' (18/18)
      state.keys.s.wear = 9;
      state.keys.q.wear = state.keys.q.durability;
      state.keys.a.wear = state.keys.a.durability;

      renderFight(ctx, state, 800, 600);
      const { fillTextCalls, strokeRectCalls, lineCalls } = ctx.getCalls();
      const texts = fillTextCalls.map((c) => c.text);

      // All 26 keycaps A..Z are rendered across 3 QWERTY rows
      const row0 = 'QWERTYUIOP'.split('');
      const row1 = 'ASDFGHJKL'.split('');
      const row2 = 'ZXCVBNM'.split('');
      const rowY = (letters) =>
        letters.map((ch) => fillTextCalls.find((c) => c.text === ch));

      const r0Calls = rowY(row0);
      const r1Calls = rowY(row1);
      const r2Calls = rowY(row2);

      for (const call of [...r0Calls, ...r1Calls, ...r2Calls]) {
        expect(call).toBeDefined();
      }
      expect(new Set(r0Calls.map((c) => c.y)).size).toBe(1);
      expect(new Set(r1Calls.map((c) => c.y)).size).toBe(1);
      expect(new Set(r2Calls.map((c) => c.y)).size).toBe(1);
      expect(r0Calls[0].y).toBeLessThan(r1Calls[0].y);
      expect(r1Calls[0].y).toBeLessThan(r2Calls[0].y);

      // Broken summary footer
      expect(texts).toContain('Broken keys: 2/5 (vowels: 1/1)');

      // Cracked key ('S'): amber border + amber letter + 2 amber crack lines
      const sLetter = fillTextCalls.find((c) => c.text === 'S');
      expect(sLetter.fillStyle).toBe('#fbbf24');
      const crackedBorders = strokeRectCalls.filter(
        (r) => r.strokeStyle === '#f59e0b' && r.lineWidth === 2
      );
      expect(crackedBorders).toHaveLength(1);
      const amberLines = lineCalls.filter((l) => l.strokeStyle === '#f59e0b');
      expect(amberLines).toHaveLength(2);

      // Broken keys ('Q' and 'A'): muted letter + red borders + 2 red-X lines per broken key (4 total)
      const qLetter = fillTextCalls.find((c) => c.text === 'Q');
      const aLetter = fillTextCalls.find((c) => c.text === 'A');
      expect(qLetter.fillStyle).toBe('#57534e');
      expect(aLetter.fillStyle).toBe('#57534e');

      const brokenBorders = strokeRectCalls.filter(
        (r) => r.strokeStyle === '#ff6b6b' && r.lineWidth === 2
      );
      expect(brokenBorders).toHaveLength(2);

      const redXLines = lineCalls.filter(
        (l) => l.strokeStyle === '#ff6b6b' && l.lineWidth === 2
      );
      expect(redXLines).toHaveLength(4);
      // First broken key ('Q') X diagonals cross opposite corners
      expect(redXLines[0].path[0].x).toBeLessThan(redXLines[0].path[1].x);
      expect(redXLines[0].path[0].y).toBeLessThan(redXLines[0].path[1].y);
      expect(redXLines[1].path[0].x).toBeGreaterThan(redXLines[1].path[1].x);
      expect(redXLines[1].path[0].y).toBeLessThan(redXLines[1].path[1].y);
    });

    it("renders 'won' and 'lost' screens and explicitly omits Input: and Rejected:", () => {
      const ctx = createMockContext();

      const wonState = createRunState();
      wonState.monsterIndex = 2;
      wonState.monster = adaptMonster(CONFIG.monsters[2], 2, wonState.keys);
      wonState.monster.hp = 0;
      wonState.phase = 'won';
      wonState.input = 'leftover';
      wonState.rejection = 'unknown';

      renderFight(ctx, wonState, 800, 600);
      let texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('YOU WIN');
      expect(texts).toContain('All 3 monsters defeated!');
      expect(texts).toContain('Monster HP: 0 / 130');
      expect(texts).toContain('Player HP: 100 / 100');
      expect(texts).toContain('Press Enter or Click to Play Again');
      expect(texts.some((t) => t.startsWith('Input:'))).toBe(false);
      expect(texts.some((t) => t.startsWith('Rejected:'))).toBe(false);
      expect(texts).not.toContain('YOU LOST');
      expect(texts).not.toContain('INCOMING ATTACK');
      expect(texts).not.toContain('BLOCKED');

      ctx.resetRecorded();

      const lostState = createRunState();
      lostState.phase = 'lost';
      lostState.hp = 0;
      lostState.input = 'ab';
      lostState.rejection = 'short';

      renderFight(ctx, lostState, 800, 600);
      texts = getLatestFrameTexts(ctx);
      expect(texts).toContain('YOU LOST');
      expect(texts).toContain('Defeated by Blot');
      expect(texts).toContain('Player HP: 0 / 100');
      expect(texts).toContain('Monster HP: 60 / 60');
      expect(texts).toContain('Press Enter or Click to Play Again');
      expect(texts.some((t) => t.startsWith('Input:'))).toBe(false);
      expect(texts.some((t) => t.startsWith('Rejected:'))).toBe(false);
      expect(texts).not.toContain('YOU WIN');
      expect(texts).not.toContain('INCOMING ATTACK');
      expect(texts).not.toContain('BLOCKED');
    });

    it('handles null state and missing context safely', () => {
      const ctx = createMockContext();
      renderFight(ctx, null, 800, 600);

      const call = ctx.getCalls().fillTextCalls[0];
      expect(call.text).toBe('No active fight');
      expect(call.fillStyle).toBe('#ff6b6b');

      expect(() => renderFight(null, createRunState())).not.toThrow();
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
      const sound = createMockSoundController();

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
        sound,
      });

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
      const sound = createMockSoundController();
      const fetchError = vi.fn(async () => {
        throw new Error('Network offline');
      });

      const game = startGame(canvas, {
        fetchFn: fetchError,
        target,
        requestFrame: clock.requestFrame,
        cancelFrame: clock.cancelFrame,
        nowFn: clock.nowFn,
        sound,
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
      const sound = createMockSoundController();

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
        sound,
      });

      expect(getLatestFrameTexts(ctx)).toEqual(['Loading word list...']);
      ctx.resetRecorded();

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
      expect(canvas.addEventListener).not.toHaveBeenCalled();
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
      const sound = createMockSoundController();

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
        sound,
      });

      ctx.resetRecorded();
      game.stop();
      rejectFetch(new Error('Aborted after stop'));

      await expect(game.ready).rejects.toThrow('Aborted after stop');
      expect(addListenerSpy).not.toHaveBeenCalled();
      expect(clock.requestFrame).not.toHaveBeenCalled();
      expect(ctx.getCalls().fillTextCalls).toEqual([]);
    });

    it("starts on 'menu', advances 'menu' -> 'intro' -> 'fight' via Enter and via canvas click, and starts RAF only during 'fight'", async () => {
      const fetchFn = vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => rawWordsText,
      }));

      // Path A: advance via Enter
      {
        const { canvas, ctx } = createMockCanvas();
        const target = new EventTarget();
        const clock = createFakeRafClock();
        const sound = createMockSoundController();

        const game = startGame(canvas, {
          fetchFn,
          target,
          randomFn: () => 0,
          requestFrame: clock.requestFrame,
          cancelFrame: clock.cancelFrame,
          nowFn: clock.nowFn,
          sound,
        });

        await game.ready;
        const state = game.getState();

        expect(state.phase).toBe('menu');
        expect(clock.requestFrame).not.toHaveBeenCalled();
        expect(clock.scheduled.size).toBe(0);
        expect(getLatestFrameTexts(ctx)).toContain('INKBOUND');

        ctx.resetRecorded();
        const enterMenu = pressKey(target, 'Enter');
        expect(enterMenu.defaultPrevented).toBe(true);
        expect(state.phase).toBe('intro');
        expect(sound.unlock).toHaveBeenCalledTimes(1);
        expect(clock.requestFrame).not.toHaveBeenCalled();
        expect(clock.scheduled.size).toBe(0);
        expect(getLatestFrameTexts(ctx)).toContain('Monster 1 of 3: Blot');

        ctx.resetRecorded();
        const enterIntro = pressKey(target, 'Enter');
        expect(enterIntro.defaultPrevented).toBe(true);
        expect(state.phase).toBe('fight');
        expect(sound.unlock).toHaveBeenCalledTimes(2);
        expect(clock.requestFrame).toHaveBeenCalledTimes(1);
        expect(clock.scheduled.size).toBe(1);
        expect(getLatestFrameTexts(ctx)).toContain('Blot (1/3)');

        game.stop();
      }

      // Path B: advance via canvas click
      {
        const { canvas, ctx } = createMockCanvas();
        const target = new EventTarget();
        const clock = createFakeRafClock();
        const sound = createMockSoundController();

        const game = startGame(canvas, {
          fetchFn,
          target,
          randomFn: () => 0,
          requestFrame: clock.requestFrame,
          cancelFrame: clock.cancelFrame,
          nowFn: clock.nowFn,
          sound,
        });

        await game.ready;
        const state = game.getState();
        expect(state.phase).toBe('menu');
        expect(clock.requestFrame).not.toHaveBeenCalled();

        ctx.resetRecorded();
        clickCanvas(canvas);
        expect(state.phase).toBe('intro');
        expect(sound.unlock).toHaveBeenCalledTimes(1);
        expect(clock.requestFrame).not.toHaveBeenCalled();
        expect(getLatestFrameTexts(ctx)).toContain('Monster 1 of 3: Blot');

        ctx.resetRecorded();
        clickCanvas(canvas);
        expect(state.phase).toBe('fight');
        expect(sound.unlock).toHaveBeenCalledTimes(2);
        expect(clock.requestFrame).toHaveBeenCalledTimes(1);
        expect(clock.scheduled.size).toBe(1);
        expect(getLatestFrameTexts(ctx)).toContain('Blot (1/3)');

        // Clicking canvas during active 'fight' does not alter phase
        clickCanvas(canvas);
        expect(state.phase).toBe('fight');

        game.stop();
      }
    });

    it('drives a full 3-monster run win, triggers all sound effects, and restarts cleanly from won via Enter or click', async () => {
      const { canvas, ctx } = createMockCanvas(800, 600);
      const target = new EventTarget();
      const clock = createFakeRafClock(1000);
      const sound = createMockSoundController();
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
        sound,
      });

      await game.ready;
      const state = game.getState();
      expect(state.phase).toBe('menu');

      // menu -> intro -> fight (Blot)
      pressKey(target, 'Enter');
      expect(state.phase).toBe('intro');
      pressKey(target, 'Enter');
      expect(state.phase).toBe('fight');
      expect(state.monster.name).toBe('Blot');
      expect(clock.scheduled.size).toBe(1);

      // Let Attack 1 complete unblocked -> Player HP drops 100 -> 85 and playHit fires
      clock.step(CONFIG.fight.attackPauseMs);
      expect(state.attack.text).toBe(ATTACK_LINES[0][0]);
      clock.step(state.attack.totalMs);
      expect(state.hp).toBe(85);
      expect(sound.playHit).toHaveBeenCalledTimes(1);

      // Enter Attack 2 and verify rejected word + backspace
      clock.step(CONFIG.fight.attackPauseMs);
      typeWordAndSubmit(target, clock, state, 'blorp', 120);
      expect(state.rejection).toBe('unknown');
      expect(sound.playReject).toHaveBeenCalledTimes(1);
      for (let i = 0; i < 5; i += 1) {
        clock.advance(80);
        pressKey(target, 'Backspace');
      }
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();

      // Fight 1 (Blot): crack 't' (9/12 on 'tatters'), repair 't' on chain 5 ('statutes'), then defeat Blot
      for (const word of ['tatter', 'reenter', 'retreat', 'tatters']) {
        typeWordAndSubmit(target, clock, state, word, 150);
      }
      expect(sound.playCracked).toHaveBeenCalledTimes(1);
      expect(state.keys.t.wear).toBe(9);

      typeWordAndSubmit(target, clock, state, 'statutes', 150);
      expect(sound.playRepair).toHaveBeenCalledTimes(1);
      expect(state.keys.t.wear).toBe(0);

      typeWordAndSubmit(target, clock, state, 'sense', 150);

      // Defeating Blot transitions to intro(Smudge) and cancels RAF until Fight 2 starts
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(1);
      expect(state.monster.name).toBe('Smudge');
      expect(state.monster.armour).toBe('t');
      expect(state.monster.charMs).toBe(84); // 105 * 0.8 min clamp
      expect(state.monster.targets.length).toBe(2);
      expect(clock.scheduled.size).toBe(0);
      expect(getLatestFrameTexts(ctx)).toContain('Monster 2 of 3: Smudge');

      // Advance intro(Smudge) -> fight(Smudge) via Enter
      pressKey(target, 'Enter');
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);

      // Fight 2 (Smudge): break 's' (12/12 on 'assesses'), attempt jammed 's', then finish Smudge via waiver chain
      typeWordAndSubmit(target, clock, state, 'sasses', 120);
      typeWordAndSubmit(target, clock, state, 'assesses', 120);
      expect(state.keys.s.wear).toBe(12);
      expect(sound.playJam).toHaveBeenCalledTimes(1);

      // Pressing broken 's' plays jam sound and leaves input untouched
      pressKey(target, 's');
      expect(sound.playJam).toHaveBeenCalledTimes(2);
      expect(state.input).toBe('');

      for (const word of [
        'counterattack',
        'kayaking',
        'gigantic',
        'challenging',
        'galvanically',
      ]) {
        typeWordAndSubmit(target, clock, state, word, 120);
      }
      expect(sound.playRepair).toHaveBeenCalledTimes(2);

      // Defeating Smudge transitions to intro(The Redactor) and cancels RAF
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(2);
      expect(state.monster.name).toBe('The Redactor');
      expect(state.monster.armour).toBe('t');
      expect(clock.scheduled.size).toBe(0);
      expect(getLatestFrameTexts(ctx)).toContain('Monster 3 of 3: The Redactor');

      // Advance intro(The Redactor) -> fight(The Redactor) via canvas click
      clickCanvas(canvas);
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);

      // Fight 3 (The Redactor): defeat all 130 HP -> 'won'
      for (const word of [
        'downpour',
        'roughhousing',
        'gulf',
        'fluff',
        'fjord',
        'drowning',
        'goldfish',
        'humbug',
        'whirlpool',
      ]) {
        typeWordAndSubmit(target, clock, state, word, 100);
      }

      expect(state.monster.hp).toBe(0);
      expect(state.phase).toBe('won');
      expect(clock.scheduled.size).toBe(0);

      const winTexts = getLatestFrameTexts(ctx);
      expect(winTexts).toContain('YOU WIN');
      expect(winTexts).toContain('Press Enter or Click to Play Again');
      expect(winTexts.some((t) => t.startsWith('Input:'))).toBe(false);
      expect(winTexts.some((t) => t.startsWith('Rejected:'))).toBe(false);

      expect(sound.playType).toHaveBeenCalled();
      expect(sound.playAccept).toHaveBeenCalledTimes(22);
      expect(sound.playReject).toHaveBeenCalledTimes(1);
      expect(sound.playJam).toHaveBeenCalled();
      expect(sound.playCracked).toHaveBeenCalled();
      expect(sound.playRepair).toHaveBeenCalledTimes(3);
      expect(sound.playHit).toHaveBeenCalledTimes(1);
      expect(sound.playVictory).toHaveBeenCalledTimes(1);
      expect(sound.playDefeat).not.toHaveBeenCalled();

      // Restart from 'won' via Enter -> resets to Monster 1 'intro' and can fight again
      pressKey(target, 'Enter');
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.monster.name).toBe('Blot');
      expect(state.monster.hp).toBe(60);
      expect(state.hp).toBe(100);
      expect(state.keys.s.wear).toBe(0);
      expect(clock.scheduled.size).toBe(0);
      expect(getLatestFrameTexts(ctx)).toContain('Monster 1 of 3: Blot');

      pressKey(target, 'Enter');
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);
      typeWordAndSubmit(target, clock, state, 'cat', 120);
      expect(state.monster.hp).toBe(57);

      // Restart from 'won' via canvas click -> also resets to Monster 1 'intro' and can fight again
      state.phase = 'won';
      clock.step(0); // ensure loop stops cleanly on non-fight phase
      clickCanvas(canvas);
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.monster.name).toBe('Blot');
      expect(state.monster.hp).toBe(60);

      clickCanvas(canvas);
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);
      typeWordAndSubmit(target, clock, state, 'dog', 120);
      expect(state.monster.hp).toBe(57);

      game.stop();
    });

    it("drives a loss ('lost', playDefeat), hides Input:/Rejected:, restarts from 'lost', and stop() removes keydown/click listeners and cancels RAF", async () => {
      const { canvas, ctx } = createMockCanvas(800, 600);
      const target = new EventTarget();
      const addTargetSpy = vi.spyOn(target, 'addEventListener');
      const removeTargetSpy = vi.spyOn(target, 'removeEventListener');
      const clock = createFakeRafClock(0);
      const sound = createMockSoundController();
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
        sound,
      });

      await game.ready;
      const state = game.getState();
      const keyHandler = addTargetSpy.mock.calls[0][1];
      const clickHandler = canvas.addEventListener.mock.calls[0][1];

      // menu -> intro -> fight via canvas click
      clickCanvas(canvas);
      clickCanvas(canvas);
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);

      const expectedHp = [85, 70, 55, 40, 25, 10, 0];
      const attackDuration = ATTACK_LINES[0][0].length * CONFIG.monsters[0].charMs;

      for (let i = 0; i < expectedHp.length; i += 1) {
        clock.step(CONFIG.fight.attackPauseMs);
        expect(state.pauseMs).toBe(0);
        expect(state.attack.remainingMs).toBe(attackDuration);
        expect(clock.scheduled.size).toBe(1);

        if (i === expectedHp.length - 1) {
          // Leave active input and rejection before the lethal hit completes
          pressKey(target, 'a');
          pressKey(target, 'b');
          pressKey(target, 'Enter');
          expect(state.input).toBe('ab');
          expect(state.rejection).toBe('short');
        }

        ctx.resetRecorded();
        clock.step(attackDuration);
        expect(state.hp).toBe(expectedHp[i]);
      }

      expect(state.phase).toBe('lost');
      expect(clock.scheduled.size).toBe(0);
      expect(sound.playHit).toHaveBeenCalledTimes(7);
      expect(sound.playDefeat).toHaveBeenCalledTimes(1);

      const lossTexts = getLatestFrameTexts(ctx);
      expect(lossTexts).toContain('YOU LOST');
      expect(lossTexts).toContain('Player HP: 0 / 100');
      expect(lossTexts).toContain('Monster HP: 60 / 60');
      expect(lossTexts).toContain('Press Enter or Click to Play Again');
      expect(lossTexts.some((t) => t.startsWith('Input:'))).toBe(false);
      expect(lossTexts.some((t) => t.startsWith('Rejected:'))).toBe(false);

      // Restarting from 'lost' resets back to Monster 1 'intro'
      pressKey(target, 'Enter');
      expect(state.phase).toBe('intro');
      expect(state.monsterIndex).toBe(0);
      expect(state.monster.name).toBe('Blot');
      expect(state.hp).toBe(100);
      expect(state.input).toBe('');
      expect(state.rejection).toBeNull();
      expect(clock.scheduled.size).toBe(0);

      // Re-enter fight so a RAF frame is scheduled, then stop()
      clickCanvas(canvas);
      expect(state.phase).toBe('fight');
      expect(clock.scheduled.size).toBe(1);
      const pendingFrameId = [...clock.scheduled.keys()][0];
      const staleCallback = clock.scheduled.get(pendingFrameId);

      game.stop();

      expect(removeTargetSpy).toHaveBeenCalledTimes(1);
      expect(removeTargetSpy).toHaveBeenCalledWith('keydown', keyHandler);
      expect(canvas.removeEventListener).toHaveBeenCalledTimes(1);
      expect(canvas.removeEventListener).toHaveBeenCalledWith('click', clickHandler);
      expect(clock.cancelFrame).toHaveBeenCalledWith(pendingFrameId);
      expect(clock.scheduled.size).toBe(0);

      // Post-stop keydowns, clicks, and stale RAF callbacks do nothing
      const postStopKey = pressKey(target, 'a');
      expect(postStopKey.defaultPrevented).toBe(false);
      expect(state.input).toBe('');

      state.phase = 'intro';
      clickCanvas(canvas);
      expect(state.phase).toBe('intro');

      state.phase = 'fight';
      staleCallback(99999);
      expect(state.pauseMs).toBe(1500);
      expect(clock.scheduled.size).toBe(0);
    });
  });
});
