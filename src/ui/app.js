import { loadWordList } from '../core/words.js';
import { advanceFight } from '../core/fight.js';
import { isCracked, isBroken } from '../core/keys.js';
import { createRunState, advancePhase } from '../core/run.js';
import { attachKeyboard } from './keyboard.js';
import { renderFight, renderStatus } from './canvas.js';
import { createSoundController } from './sound.js';
import { createSpriteBank } from './sprites.js';

const ADVANCEABLE_PHASES = new Set(['menu', 'intro', 'won', 'lost']);

/**
 * Resolve default `requestAnimationFrame` / `cancelAnimationFrame` bound to `window` or `globalThis`.
 *
 * @param {'requestAnimationFrame' | 'cancelAnimationFrame'} name Global method name.
 * @returns {Function | null} Bound function or null if unavailable.
 */
function resolveDefaultFrameFn(name) {
  if (typeof window !== 'undefined' && typeof window[name] === 'function') {
    return window[name].bind(window);
  }
  if (typeof globalThis !== 'undefined' && typeof globalThis[name] === 'function') {
    return globalThis[name].bind(globalThis);
  }
  return null;
}

/**
 * Capture a lightweight snapshot of `{ hp, phase, keys }` wear/cracked/broken status
 * for detecting state transitions that trigger audio feedback.
 *
 * @param {object | null | undefined} state Current game state.
 * @returns {{ hp: number, phase: string | null, keys: Record<string, { wear: number, cracked: boolean, broken: boolean }> } | null}
 */
function captureSnapshot(state) {
  if (!state || typeof state !== 'object') {
    return null;
  }

  const keys = {};
  if (state.keys && typeof state.keys === 'object') {
    for (const [letter, key] of Object.entries(state.keys)) {
      keys[letter] = {
        wear: key?.wear ?? 0,
        cracked: isCracked(key),
        broken: isBroken(key),
      };
    }
  }

  return {
    hp: state.hp ?? 0,
    phase: state.phase ?? null,
    keys,
  };
}

/**
 * Trigger procedural sound effects based on input outcomes and before/after state diffs.
 *
 * @param {object | null | undefined} sound Sound controller instance.
 * @param {ReturnType<typeof captureSnapshot>} before Snapshot captured before the transition.
 * @param {object | null | undefined} after Mutated state after the transition.
 * @param {{ action?: string, result?: { accepted?: boolean } | null } | null} [outcome=null] Keyboard outcome if triggered by keydown.
 */
function emitTransitionSounds(sound, before, after, outcome = null) {
  if (!sound || !after) {
    return;
  }

  if (outcome?.action === 'letter' || outcome?.action === 'backspace') {
    sound.playType?.();
  } else if (outcome?.action === 'jammed') {
    sound.playJam?.();
  } else if (outcome?.action === 'enter') {
    if (outcome.result?.accepted) {
      sound.playAccept?.();
    } else if (outcome.result?.accepted === false) {
      sound.playReject?.();
    }
  }

  if (before && before.phase === 'fight') {
    if ((after.hp ?? 0) < (before.hp ?? 0)) {
      sound.playHit?.();
    }

    let anyRepaired = false;
    let anyNewlyCracked = false;
    let anyNewlyBroken = false;

    if (after.keys && typeof after.keys === 'object') {
      for (const [letter, afterKey] of Object.entries(after.keys)) {
        const beforeKey = before.keys?.[letter];
        if (!beforeKey || !afterKey) {
          continue;
        }

        if ((afterKey.wear ?? 0) < beforeKey.wear) {
          anyRepaired = true;
        }

        const afterBroken = isBroken(afterKey);
        const afterCracked = isCracked(afterKey);

        if (!beforeKey.broken && afterBroken) {
          anyNewlyBroken = true;
        } else if (!beforeKey.cracked && afterCracked && !afterBroken) {
          anyNewlyCracked = true;
        }
      }
    }

    if (anyNewlyBroken && outcome?.action !== 'jammed') {
      sound.playJam?.();
    }
    if (anyNewlyCracked) {
      sound.playCracked?.();
    }
    if (anyRepaired) {
      sound.playRepair?.();
    }
  }

  if (before?.phase !== 'won' && after.phase === 'won') {
    sound.playVictory?.();
  } else if (before?.phase !== 'lost' && after.phase === 'lost') {
    sound.playDefeat?.();
  }
}

/**
 * Start the Inkbound canvas game loop across all 5 run phases (`menu`, `intro`, `fight`, `won`, `lost`):
 * loads the dictionary, creates the 3-monster run state, attaches keyboard and click listeners,
 * drives `advanceFight` via `requestAnimationFrame` while in `'fight'`, and fires Web Audio cues.
 *
 * @param {HTMLCanvasElement} canvas Target canvas element providing a `'2d'` context.
 * @param {object} [options={}] Injectable dependencies for testing and custom environments.
 * @param {typeof globalThis.fetch} [options.fetchFn=globalThis.fetch] Fetch implementation for loading words.
 * @param {string} [options.wordsUrl='./words.txt'] URL of the word list asset.
 * @param {EventTarget | null} [options.target] Keyboard event target; defaults to `window` when defined.
 * @param {() => number} [options.randomFn=Math.random] RNG function passed to `advanceFight`.
 * @param {(cb: FrameRequestCallback) => number} [options.requestFrame] Frame scheduler; defaults to `window.requestAnimationFrame`.
 * @param {(id: number) => void} [options.cancelFrame] Frame canceller; defaults to `window.cancelAnimationFrame`.
 * @param {() => number} [options.nowFn] High-resolution clock; defaults to `() => performance.now()`.
 * @param {object | null} [options.sound] Optional sound controller; defaults to `createSoundController()`.
 * @param {object | null} [options.sprites] Optional monster sprite bank; defaults to `createSpriteBank({ onLoad: draw })`.
 * @returns {{ stop: () => void, getState: () => object | null, ready: Promise<void> }} Game controller handle.
 */
export function startGame(canvas, options = {}) {
  const ctx = canvas?.getContext?.('2d');
  if (!canvas || !ctx) {
    throw new TypeError('Expected a canvas element with a 2d rendering context');
  }

  const opts = options && typeof options === 'object' ? options : {};
  const {
    fetchFn = globalThis.fetch,
    wordsUrl = './words.txt',
    target = typeof window !== 'undefined' ? window : null,
    randomFn = Math.random,
    requestFrame = resolveDefaultFrameFn('requestAnimationFrame'),
    cancelFrame = resolveDefaultFrameFn('cancelAnimationFrame'),
    nowFn = () => performance.now(),
    sound = createSoundController(),
  } = opts;

  let state = null;
  let wordSet = null;
  let stopped = false;
  let detachKeyboard = null;
  let detachClick = null;
  let frameId = null;
  let lastTime = 0;
  let pendingKeySnapshot = null;
  let spriteBank = null;

  /**
   * Draw the active game state onto the canvas.
   */
  function draw() {
    if (!stopped && state) {
      renderFight(ctx, state, canvas.width, canvas.height, spriteBank);
    }
  }

  spriteBank =
    opts.sprites !== undefined ? opts.sprites : createSpriteBank({ onLoad: draw });

  /**
   * Cancel any pending animation frame without detaching input listeners.
   */
  function cancelLoop() {
    if (frameId !== null && typeof cancelFrame === 'function') {
      const id = frameId;
      frameId = null;
      cancelFrame(id);
    }
  }

  /**
   * Schedule the next animation frame if the fight is active and not stopped.
   */
  function scheduleNextFrame() {
    if (stopped || !state || state.phase !== 'fight' || typeof requestFrame !== 'function') {
      return;
    }
    frameId = requestFrame(tick);
  }

  /**
   * Start or restart the `requestAnimationFrame` fight loop when entering `'fight'`.
   */
  function startLoop() {
    if (stopped || !state || state.phase !== 'fight' || frameId !== null) {
      return;
    }
    lastTime = nowFn();
    scheduleNextFrame();
  }

  /**
   * Detach active input listeners and cancel any scheduled animation frame.
   */
  function cleanup() {
    cancelLoop();

    if (detachKeyboard) {
      const detach = detachKeyboard;
      detachKeyboard = null;
      detach();
    }

    if (detachClick) {
      const detach = detachClick;
      detachClick = null;
      detach();
    }

    spriteBank?.dispose?.();
  }

  /**
   * Advance the fight simulation by elapsed wall time, emit sounds, and re-render.
   */
  function tick() {
    frameId = null;

    if (stopped || !state || state.phase !== 'fight') {
      return;
    }

    const before = captureSnapshot(state);
    const now = nowFn();
    const dtMs = Math.max(0, now - lastTime);
    lastTime = now;

    advanceFight(state, dtMs, randomFn);
    emitTransitionSounds(sound, before, state, null);
    draw();

    if (stopped || state.phase !== 'fight') {
      cancelLoop();
      return;
    }

    scheduleNextFrame();
  }

  /**
   * Provide current state to keyboard handling while capturing a pre-mutation snapshot.
   *
   * @returns {object | null} Current state or null when stopped.
   */
  function getKeyboardState() {
    if (stopped) {
      pendingKeySnapshot = null;
      return null;
    }
    pendingKeySnapshot = captureSnapshot(state);
    return state;
  }

  /**
   * React to handled keyboard input: unlock audio, play sounds, re-render, and sync RAF loop.
   *
   * @param {{ handled: boolean, action: string, result: object | null }} outcome Key handling outcome.
   * @param {object} currentState Mutated game state.
   */
  function onKeyboardChange(outcome, currentState) {
    if (stopped || !currentState) {
      return;
    }

    sound?.unlock?.();
    const before = pendingKeySnapshot ?? captureSnapshot(currentState);
    pendingKeySnapshot = null;

    emitTransitionSounds(sound, before, currentState, outcome);
    draw();

    if (currentState.phase === 'fight') {
      startLoop();
    } else {
      cancelLoop();
    }
  }

  /**
   * Advance non-fight phases (`menu`, `intro`, `won`, `lost`) when the player clicks the canvas.
   */
  function onCanvasClick() {
    if (stopped || !state) {
      return;
    }

    sound?.unlock?.();
    if (!ADVANCEABLE_PHASES.has(state.phase)) {
      return;
    }

    const before = captureSnapshot(state);
    advancePhase(state);
    emitTransitionSounds(sound, before, state, { action: 'phase', result: null });
    draw();

    if (state.phase === 'fight') {
      startLoop();
    } else {
      cancelLoop();
    }
  }

  /**
   * Stop the game loop and release keyboard/click listeners and frame handles.
   */
  function stop() {
    if (stopped) {
      return;
    }
    stopped = true;
    cleanup();
  }

  renderStatus(ctx, 'Loading word list...', canvas.width, canvas.height, false);

  const ready = (async () => {
    let loadedWords;
    try {
      loadedWords = await loadWordList(fetchFn, wordsUrl);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : String(err ?? 'Failed to load word list');
      if (!stopped) {
        renderStatus(ctx, message, canvas.width, canvas.height, true);
      }
      throw err;
    }

    if (stopped) {
      return;
    }

    wordSet = loadedWords;
    state = createRunState();

    detachKeyboard = attachKeyboard(
      target,
      getKeyboardState,
      () => wordSet,
      onKeyboardChange,
      nowFn
    );

    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('click', onCanvasClick);
      detachClick = () => {
        if (typeof canvas.removeEventListener === 'function') {
          canvas.removeEventListener('click', onCanvasClick);
        }
      };
    }

    draw();

    if (!stopped && state.phase === 'fight') {
      startLoop();
    }
  })();

  return {
    stop,
    getState: () => state,
    ready,
  };
}
