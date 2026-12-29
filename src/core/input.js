import { submitWord } from './fight.js';
import { isBroken, recordKeyTiming } from './keys.js';
import { advancePhase } from './run.js';

const LETTER_KEY_PATTERN = /^[a-zA-Z]$/;
const ADVANCEABLE_PHASES = new Set(['menu', 'intro', 'won', 'lost']);

function createInputResult(handled, action, result = null) {
  return { handled, action, result };
}

function extractKeyInfo(keyOrEvent) {
  if (typeof keyOrEvent === 'string') {
    return {
      key: keyOrEvent,
      hasModifier: false,
      isRepeat: false,
    };
  }

  if (keyOrEvent && typeof keyOrEvent === 'object') {
    return {
      key: keyOrEvent.key,
      hasModifier: Boolean(keyOrEvent.ctrlKey || keyOrEvent.metaKey || keyOrEvent.altKey),
      isRepeat: Boolean(keyOrEvent.repeat),
    };
  }

  return {
    key: null,
    hasModifier: false,
    isRepeat: false,
  };
}

export function handleKeyInput(state, keyOrEvent, wordSet, nowMs = null) {
  const { key, hasModifier, isRepeat } = extractKeyInfo(keyOrEvent);
  if (!state || hasModifier || typeof key !== 'string') {
    return createInputResult(false, 'ignored');
  }

  if (state.phase !== 'fight') {
    if (key === 'Enter' && !isRepeat && ADVANCEABLE_PHASES.has(state.phase)) {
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
