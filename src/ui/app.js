import { loadWordList } from '../core/words.js';
import { createFightState, advanceFight } from '../core/fight.js';
import { attachKeyboard } from './keyboard.js';
import { renderFight, renderStatus } from './canvas.js';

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
 * Start the Phase 1 Inkbound canvas game loop:
 * loads the dictionary, creates the fight state, attaches keyboard input,
 * and drives `advanceFight` + `renderFight` via `requestAnimationFrame`.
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
  } = opts;

  let state = null;
  let wordSet = null;
  let stopped = false;
  let detachKeyboard = null;
  let frameId = null;
  let lastTime = 0;

  /**
   * Draw the active fight state onto the canvas.
   */
  function draw() {
    if (state) {
      renderFight(ctx, state, canvas.width, canvas.height);
    }
  }

  /**
   * Detach active keyboard listeners and cancel any scheduled animation frame.
   */
  function cleanup() {
    if (detachKeyboard) {
      const detach = detachKeyboard;
      detachKeyboard = null;
      detach();
    }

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
   * Advance the fight simulation by elapsed wall time and re-render.
   */
  function tick() {
    frameId = null;

    if (stopped || !state || state.phase !== 'fight') {
      cleanup();
      return;
    }

    const now = nowFn();
    const dtMs = Math.max(0, now - lastTime);
    lastTime = now;

    advanceFight(state, dtMs, randomFn);
    draw();

    if (stopped || state.phase !== 'fight') {
      cleanup();
      return;
    }

    scheduleNextFrame();
  }

  /**
   * Stop the game loop and release listeners and frame handles.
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
    state = createFightState();
    detachKeyboard = attachKeyboard(
      target,
      () => state,
      () => wordSet,
      () => {
        draw();
        if (state && state.phase !== 'fight') {
          cleanup();
        }
      },
      nowFn
    );

    draw();

    if (!stopped && state.phase === 'fight') {
      lastTime = nowFn();
      scheduleNextFrame();
    } else {
      cleanup();
    }
  })();

  return {
    stop,
    getState: () => state,
    ready,
  };
}
