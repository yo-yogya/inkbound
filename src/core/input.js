import { submitWord } from './fight.js';
import { isBroken, recordKeyTiming } from './keys.js';
import { advancePhase } from './run.js';

const LETTER_KEY_PATTERN = /^[a-zA-Z]$/;
const ADVANCEABLE_PHASES = new Set(['menu', 'intro', 'won', 'lost']);

/**
 * Create a standardized input handling result object.
 *
 * @param {boolean} handled Whether the key input was processed.
 * @param {'letter' | 'jammed' | 'backspace' | 'enter' | 'phase' | 'ignored'} action Input action category.
 * @param {{ accepted: boolean, reason: string | null, damage: number } | null} [result=null] Submission result for Enter during fight, or null.
 * @returns {{ handled: boolean, action: 'letter' | 'jammed' | 'backspace' | 'enter' | 'phase' | 'ignored', result: { accepted: boolean, reason: string | null, damage: number } | null }}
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
 * Handle a single key press or key-event-like input for the current game state.
 * Outside `'fight'`, pressing `'Enter'` on `'menu'`, `'intro'`, `'won'`, or `'lost'`
 * advances the phase via `advancePhase` and returns `action: 'phase'`.
 * During `'fight'`, accepts a-z / A-Z letters (lowercased), Backspace, and Enter.
 * Broken letter keys return `action: 'jammed'` without altering input, rejection, or timing.
 * Ignores inputs when state is missing, when Ctrl/Meta/Alt modifiers are held,
 * or for any unsupported key or non-advanceable non-fight key press.
 *
 * @param {object} state Current game/fight state.
 * @param {string | { key?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean }} keyOrEvent Key name or key-event-like object.
 * @param {Set<string>} wordSet Dictionary of valid words.
 * @param {number | null} [nowMs=null] Optional timestamp in milliseconds for keypress timing.
 * @returns {{ handled: boolean, action: 'letter' | 'jammed' | 'backspace' | 'enter' | 'phase' | 'ignored', result: { accepted: boolean, reason: string | null, damage: number } | null }}
 */
export function handleKeyInput(state, keyOrEvent, wordSet, nowMs = null) {
  const { key, hasModifier } = extractKeyInfo(keyOrEvent);
  if (!state || hasModifier || typeof key !== 'string') {
    return createInputResult(false, 'ignored');
  }

  if (state.phase !== 'fight') {
    if (key === 'Enter' && ADVANCEABLE_PHASES.has(state.phase)) {
      advancePhase(state);
      return createInputResult(true, 'phase');
    }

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
    const letter = key.toLowerCase();
    if (state.keys?.[letter] && isBroken(state.keys[letter])) {
      return createInputResult(true, 'jammed');
    }

    recordKeyTiming(state.keys, state, letter, nowMs);
    const currentInput = typeof state.input === 'string' ? state.input : '';
    state.input = currentInput + letter;
    state.rejection = null;
    return createInputResult(true, 'letter');
  }

  return createInputResult(false, 'ignored');
}
