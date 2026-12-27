import { handleKeyInput } from '../core/input.js';

const LETTER_KEY_PATTERN = /^[a-zA-Z]$/;
const NON_FIGHT_ADVANCE_PHASES = new Set(['menu', 'intro', 'won', 'lost']);

/**
 * Validate that a keyboard listener target supports DOM EventTarget subscription methods.
 *
 * @param {unknown} target Candidate event target.
 */
function assertEventTarget(target) {
  if (
    !target ||
    (typeof target !== 'object' && typeof target !== 'function') ||
    typeof target.addEventListener !== 'function' ||
    typeof target.removeEventListener !== 'function'
  ) {
    throw new TypeError(
      'Expected keyboard target to provide addEventListener and removeEventListener functions'
    );
  }
}

/**
 * Check whether a keydown event is an unmodified fight input key
 * whose default browser action should be suppressed.
 *
 * @param {KeyboardEvent | { key?: unknown, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean } | null | undefined} event
 * @returns {boolean} True for unmodified Backspace, Enter, or single a-z/A-Z keys.
 */
function isFightInputKey(event) {
  if (!event || typeof event !== 'object') {
    return false;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }

  return (
    event.key === 'Backspace' ||
    event.key === 'Enter' ||
    (typeof event.key === 'string' && LETTER_KEY_PATTERN.test(event.key))
  );
}

/**
 * Check whether a game phase supports advancing or restarting on Enter.
 *
 * @param {unknown} phase Current game phase.
 * @returns {boolean} True for `'menu'`, `'intro'`, `'won'`, and `'lost'`.
 */
function isNonFightAdvancePhase(phase) {
  return NON_FIGHT_ADVANCE_PHASES.has(phase);
}

/**
 * Attach a `'keydown'` listener that routes fight and phase-advance events to `handleKeyInput`.
 * Calls `event.preventDefault?.()` for unmodified Backspace, Enter, and a-z/A-Z keys
 * whenever `state?.phase === 'fight'` (including during the 1.5 s pause), and for
 * unmodified `Enter` on `'menu'`, `'intro'`, `'won'`, and `'lost'`.
 *
 * @param {EventTarget | null} [target] Event target to listen on; defaults to `window` when defined.
 * @param {object | (() => object)} [getState] Fight/run state object or getter returning the current state.
 * @param {Set<string> | (() => Set<string>)} [getWordSet] Dictionary Set or getter returning the word Set.
 * @param {(outcome: { handled: boolean, action: 'letter' | 'jammed' | 'backspace' | 'enter' | 'phase' | 'ignored', result: { accepted: boolean, reason: string | null, damage: number } | null }, state: object) => void} [onChange] Callback invoked when an input is handled.
 * @param {() => number} [nowFn] Timestamp provider in milliseconds; defaults to `() => performance.now()`.
 * @returns {() => void} Cleanup function that removes the `'keydown'` listener.
 */
export function attachKeyboard(
  target = typeof window !== 'undefined' ? window : null,
  getState,
  getWordSet,
  onChange,
  nowFn = () => performance.now()
) {
  assertEventTarget(target);

  /**
   * Process a dispatched `'keydown'` event against the current game state.
   *
   * @param {KeyboardEvent} event Dispatched keyboard event.
   */
  function onKeyDown(event) {
    const state = typeof getState === 'function' ? getState() : getState;
    const wordSet = typeof getWordSet === 'function' ? getWordSet() : getWordSet;

    const isFightKey = state?.phase === 'fight' && isFightInputKey(event);
    const isPhaseAdvanceEnter =
      isNonFightAdvancePhase(state?.phase) &&
      event &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key === 'Enter';

    if (isFightKey || isPhaseAdvanceEnter) {
      event.preventDefault?.();
    }

    const timestamp = typeof nowFn === 'function' ? nowFn() : null;
    const outcome = handleKeyInput(state, event, wordSet, timestamp);
    if (outcome.handled && typeof onChange === 'function') {
      onChange(outcome, state);
    }
  }

  target.addEventListener('keydown', onKeyDown);

  return function detach() {
    target.removeEventListener('keydown', onKeyDown);
  };
}
