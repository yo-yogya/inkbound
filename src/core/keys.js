import { CONFIG } from '../config.js';

const FIRST_LETTER_CODE = 'a'.charCodeAt(0);
const LAST_LETTER_CODE = 'z'.charCodeAt(0);

export function isVowel(letter) {
  return CONFIG.wear.vowels.includes(letter);
}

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

export function isBroken(key) {
  return Boolean(key && key.wear >= key.durability * CONFIG.wear.brokenRatio);
}

export function isCracked(key) {
  return Boolean(key && key.wear / key.durability >= CONFIG.wear.crackedRatio);
}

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
