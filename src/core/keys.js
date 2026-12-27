import { CONFIG } from '../config.js';

const FIRST_LETTER_CODE = 'a'.charCodeAt(0);
const LAST_LETTER_CODE = 'z'.charCodeAt(0);

/**
 * Check whether a lowercase letter is configured as a vowel for key durability.
 *
 * @param {string} letter Single lowercase letter.
 * @returns {boolean} True if the letter is in `CONFIG.wear.vowels`.
 */
export function isVowel(letter) {
  return CONFIG.wear.vowels.includes(letter);
}

/**
 * Create the initial `'a'`..`'z'` key state map for a run.
 *
 * @returns {Record<string, { letter: string, wear: number, durability: number, uses: number, totalMs: number, samples: number }>}
 */
export function createKeys() {
  const keys = {};

  for (let code = FIRST_LETTER_CODE; code <= LAST_LETTER_CODE; code += 1) {
    const letter = String.fromCharCode(code);
    keys[letter] = {
      letter,
      wear: 0,
      durability: isVowel(letter)
        ? CONFIG.wear.vowelDurability
        : CONFIG.wear.consonantDurability,
      uses: 0,
      totalMs: 0,
      samples: 0,
    };
  }

  return keys;
}

/**
 * Determine whether a key has reached its broken wear threshold.
 *
 * @param {{ wear: number, durability: number } | null | undefined} key Key state entry.
 * @returns {boolean} True when the key is broken.
 */
export function isBroken(key) {
  return Boolean(key && key.wear >= key.durability * CONFIG.wear.brokenRatio);
}

/**
 * Determine whether a key has reached its cracked wear threshold.
 *
 * @param {{ wear: number, durability: number } | null | undefined} key Key state entry.
 * @returns {boolean} True when the key is cracked.
 */
export function isCracked(key) {
  return Boolean(key && key.wear / key.durability >= CONFIG.wear.crackedRatio);
}

/**
 * Count total broken keys and broken vowel keys in a key map.
 *
 * @param {Record<string, { letter?: string, wear: number, durability: number }>} keys Key state map.
 * @returns {{ total: number, vowels: number }} Counts of broken keys.
 */
export function countBroken(keys) {
  let total = 0;
  let vowels = 0;

  if (!keys || typeof keys !== 'object') {
    return { total, vowels };
  }

  for (const [prop, key] of Object.entries(keys)) {
    if (isBroken(key)) {
      total += 1;
      const letter = key.letter ?? prop;
      if (isVowel(letter)) {
        vowels += 1;
      }
    }
  }

  return { total, vowels };
}

/**
 * Apply wear left-to-right across `letters`, respecting max broken key and vowel limits.
 * Skips keys that are already broken and stops capped keys at `durability - CONFIG.wear.limitOffset`.
 *
 * @param {Record<string, { letter: string, wear: number, durability: number }>} keys Key state map.
 * @param {Iterable<string>} letters Letters to wear in order (repeats included).
 * @param {number} [amount=CONFIG.wear.wearPerLetter] Wear steps to apply per letter.
 * @returns {{ newlyBroken: string[], newlyCracked: string[] }} Threshold crossings during this call.
 */
export function addWear(keys, letters, amount = CONFIG.wear.wearPerLetter) {
  const newlyBroken = [];
  const newlyCracked = [];

  if (!keys || typeof keys !== 'object' || !letters) {
    return { newlyBroken, newlyCracked };
  }

  const steps =
    typeof amount === 'number' && Number.isFinite(amount) && amount > 0
      ? Math.floor(amount)
      : 0;
  if (steps <= 0) {
    return { newlyBroken, newlyCracked };
  }

  for (const ch of letters) {
    const key = keys[ch];
    if (!key || isBroken(key)) {
      continue;
    }

    const wasCracked = isCracked(key);

    for (let i = 0; i < steps; i += 1) {
      if (isBroken(key)) {
        break;
      }

      const nextWear = key.wear + 1;
      if (nextWear >= key.durability * CONFIG.wear.brokenRatio) {
        const { total, vowels } = countBroken(keys);
        const atTotalLimit = total >= CONFIG.wear.maxBrokenKeys;
        const atVowelLimit = isVowel(ch) && vowels >= CONFIG.wear.maxBrokenVowels;

        if (atTotalLimit || atVowelLimit) {
          key.wear = Math.max(0, key.durability - CONFIG.wear.limitOffset);
          break;
        }

        key.wear = key.durability;
      } else {
        key.wear = nextWear;
      }
    }

    if (!wasCracked && isCracked(key)) {
      newlyCracked.push(ch);
    }
    if (isBroken(key)) {
      newlyBroken.push(ch);
    }
  }

  return { newlyBroken, newlyCracked };
}

/**
 * Increment accepted word usage counts for each character in `word` (repeats included).
 *
 * @param {Record<string, { uses: number }>} keys Key state map.
 * @param {string} word Accepted lowercase word.
 */
export function recordAcceptedWordUses(keys, word) {
  if (!keys || typeof keys !== 'object' || typeof word !== 'string') {
    return;
  }

  for (const ch of word) {
    if (keys[ch]) {
      keys[ch].uses += 1;
    }
  }
}

/**
 * Record inter-keypress timing for a working letter key using an explicit timestamp.
 * Ignores gaps outside `[0, CONFIG.adapt.gapIgnoreMs]` while still updating `state.lastKeyTimeMs`.
 *
 * @param {Record<string, { wear: number, durability: number, totalMs: number, samples: number }>} keys Key state map.
 * @param {{ lastKeyTimeMs: number | null }} state Fight state holding `lastKeyTimeMs`.
 * @param {string} letter Lowercase letter pressed.
 * @param {number} nowMs Current timestamp in milliseconds.
 * @returns {boolean} True when timing state was updated; false if ignored or broken.
 */
export function recordKeyTiming(keys, state, letter, nowMs) {
  if (
    !state ||
    !keys?.[letter] ||
    isBroken(keys[letter]) ||
    typeof nowMs !== 'number' ||
    !Number.isFinite(nowMs)
  ) {
    return false;
  }

  if (typeof state.lastKeyTimeMs === 'number' && Number.isFinite(state.lastKeyTimeMs)) {
    const gap = nowMs - state.lastKeyTimeMs;
    if (gap >= 0 && gap <= CONFIG.adapt.gapIgnoreMs) {
      keys[letter].totalMs += gap;
      keys[letter].samples += 1;
    }
  }

  state.lastKeyTimeMs = nowMs;
  return true;
}

/**
 * Repair (reset wear to 0) on the worn key with the highest `wear / durability` ratio,
 * including broken keys. Breaks ties by highest `uses`, then alphabetically.
 *
 * @param {Record<string, { letter: string, wear: number, durability: number, uses: number }>} keys Key state map.
 * @returns {string | null} Repaired letter, or `null` if no key has `wear > 0`.
 */
export function repairMostWornKey(keys) {
  if (!keys || typeof keys !== 'object') {
    return null;
  }

  let best = null;

  for (const key of Object.values(keys)) {
    if (!key || !(key.wear > 0) || !(key.durability > 0)) {
      continue;
    }

    if (!best) {
      best = key;
      continue;
    }

    const candidateRatio = key.wear * best.durability;
    const bestRatio = best.wear * key.durability;

    if (candidateRatio > bestRatio) {
      best = key;
    } else if (candidateRatio === bestRatio) {
      if (key.uses > best.uses || (key.uses === best.uses && key.letter < best.letter)) {
        best = key;
      }
    }
  }

  if (!best) {
    return null;
  }

  best.wear = 0;
  return best.letter;
}
