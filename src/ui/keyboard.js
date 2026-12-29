import { handleKeyInput } from '../core/input.js';

const LETTER_KEY_PATTERN = /^[a-zA-Z]$/;
const NON_FIGHT_ADVANCE_PHASES = new Set(['menu', 'intro', 'won', 'lost']);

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

function isNonFightAdvancePhase(phase) {
  return NON_FIGHT_ADVANCE_PHASES.has(phase);
}

export function attachKeyboard(
  target = typeof window !== 'undefined' ? window : null,
  getState,
  getWordSet,
  onChange,
  nowFn = () => performance.now()
) {
  assertEventTarget(target);

  function onKeyDown(event) {
    const state = typeof getState === 'function' ? getState(event) : getState;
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
