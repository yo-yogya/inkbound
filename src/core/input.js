import { submitWord } from './fight.js';

const LETTER_KEY_PATTERN = /^[a-zA-Z]$/;

/**
 * Create a standardized input handling result object.
 *
 * @param {boolean} handled Whether the key input was processed by the fight.
 * @param {'letter' | 'backspace' | 'enter' | 'ignored'} action Input action category.
 * @param {{ accepted: boolean, reason: string | null, damage: number } | null} [result=null] Submission result for Enter, or null.
 * @returns {{ handled: boolean, action: 'letter' | 'backspace' | 'enter' | 'ignored', result: { accepted: boolean, reason: string | null, damage: number } | null }}
 */
function createInputResult(handled, action, result = null) {
  return { handled, action, result };
}

/**
 * Normalize a key string or key-event-like object into `{ key, hasModifier }`.
 *
 * @param {string | { key?: unknown, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean } | null | undefined} keyOrEvent
 * @returns {{ key: unknown, hasModifier: boolean }}
 */
function extractKeyInfo(keyOrEvent) {
  if (typeof keyOrEvent === 'string') {
    return {
      key: keyOrEvent,
      hasModifier: false,
    };
  }

  if (keyOrEvent && typeof keyOrEvent === 'object') {
    return {
      key: keyOrEvent.key,
      hasModifier: Boolean(keyOrEvent.ctrlKey || keyOrEvent.metaKey || keyOrEvent.altKey),
    };
  }

  return {
    key: null,
    hasModifier: false,
  };
}

/**
 * Handle a single key press or key-event-like input for the active fight state.
 * Accepts a-z / A-Z letters (lowercased), Backspace, and Enter.
 * Ignores inputs when not in the `'fight'` phase, when Ctrl/Meta/Alt modifiers
 * are held, or for any unsupported key.
 *
 * @param {object} state Current game/fight state.
 * @param {string | { key?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean }} keyOrEvent Key name or key-event-like object.
 * @param {Set<string>} wordSet Dictionary of valid words.
 * @returns {{ handled: boolean, action: 'letter' | 'backspace' | 'enter' | 'ignored', result: { accepted: boolean, reason: string | null, damage: number } | null }}
 */
export function handleKeyInput(state, keyOrEvent, wordSet) {
  if (!state || state.phase !== 'fight') {
    return createInputResult(false, 'ignored');
  }

  const { key, hasModifier } = extractKeyInfo(keyOrEvent);
  if (hasModifier || typeof key !== 'string') {
    return createInputResult(false, 'ignored');
  }

  if (key === 'Backspace') {
    const currentInput = typeof state.input === 'string' ? state.input : '';
    state.input = currentInput.slice(0, -1);
    state.rejection = null;
    return createInputResult(true, 'backspace');
  }

  if (key === 'Enter') {
    const result = submitWord(state, state.input, wordSet);
    if (result.reason === 'paused') {
      return createInputResult(false, 'enter', result);
    }

    if (result.accepted) {
      state.input = '';
    }

    return createInputResult(true, 'enter', result);
  }

  if (LETTER_KEY_PATTERN.test(key)) {
    const currentInput = typeof state.input === 'string' ? state.input : '';
    state.input = currentInput + key.toLowerCase();
    state.rejection = null;
    return createInputResult(true, 'letter');
  }

  return createInputResult(false, 'ignored');
}
