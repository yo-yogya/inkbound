import { CONFIG } from '../config.js';
import { isBroken } from '../core/keys.js';

/**
 * Clamp a numeric value within `[min, max]`.
 *
 * @param {number} value Numeric value to clamp.
 * @param {number} min Minimum allowed value.
 * @param {number} max Maximum allowed value.
 * @returns {number} Clamped number.
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Compare two target key candidates by slowest average keypress time,
 * breaking ties by highest `uses`, then alphabetically.
 *
 * @param {{ letter: string, totalMs: number, samples: number, uses: number }} a First candidate.
 * @param {{ letter: string, totalMs: number, samples: number, uses: number }} b Second candidate.
 * @returns {number} Sort comparator result.
 */
function compareTargetCandidates(a, b) {
  const avgDiff = b.totalMs * a.samples - a.totalMs * b.samples;
  if (avgDiff !== 0) {
    return avgDiff;
  }

  if (b.uses !== a.uses) {
    return b.uses - a.uses;
  }

  return a.letter < b.letter ? -1 : a.letter > b.letter ? 1 : 0;
}

/**
 * Pick the unbroken key with `uses > 0` that has the highest `uses`.
 * Breaks ties alphabetically (`key.letter < best.letter`).
 *
 * @param {Record<string, { letter?: string, wear: number, durability: number, uses: number }>} keys Key state map.
 * @returns {string | null} Selected armour letter, or `null` if no unbroken key has `uses > 0`.
 */
export function pickArmourLetter(keys) {
  if (!keys || typeof keys !== 'object') {
    return null;
  }

  let best = null;

  for (const [prop, key] of Object.entries(keys)) {
    if (
      !key ||
      isBroken(key) ||
      typeof key.uses !== 'number' ||
      !Number.isFinite(key.uses) ||
      key.uses <= 0
    ) {
      continue;
    }

    const letter = typeof key.letter === 'string' ? key.letter : prop;

    if (
      !best ||
      key.uses > best.uses ||
      (key.uses === best.uses && letter < best.letter)
    ) {
      best = { letter, uses: key.uses };
    }
  }

  return best ? best.letter : null;
}

/**
 * Compute the player's global mean inter-keypress time across all keys with `samples > 0`.
 *
 * @param {Record<string, { totalMs: number, samples: number }>} keys Key state map.
 * @returns {number | null} Mean milliseconds per keypress, or `null` when total samples is 0.
 */
export function computePlayerAverageMs(keys) {
  if (!keys || typeof keys !== 'object') {
    return null;
  }

  let totalMs = 0;
  let totalSamples = 0;

  for (const key of Object.values(keys)) {
    if (
      !key ||
      typeof key.samples !== 'number' ||
      !Number.isFinite(key.samples) ||
      key.samples <= 0 ||
      typeof key.totalMs !== 'number' ||
      !Number.isFinite(key.totalMs)
    ) {
      continue;
    }

    totalMs += key.totalMs;
    totalSamples += key.samples;
  }

  return totalSamples > 0 ? totalMs / totalSamples : null;
}

/**
 * Compute a monster's adapted ms-per-character speed from the player's average keypress timing.
 *
 * @param {number} baseCharMs Monster's base ms per character.
 * @param {Record<string, { totalMs: number, samples: number }>} keys Key state map.
 * @returns {number} Adapted ms per character.
 */
export function computeAdaptedCharMs(baseCharMs, keys) {
  const avgMs = computePlayerAverageMs(keys);
  const factor =
    avgMs === null
      ? 1
      : clamp(
          avgMs / CONFIG.adapt.speedBaselineMs,
          CONFIG.adapt.speedMinFactor,
          CONFIG.adapt.speedMaxFactor
        );

  return baseCharMs * factor;
}

/**
 * Pick up to `count` unbroken keys with `samples > 0` and finite `totalMs`,
 * ordered by slowest average keypress time, then highest `uses`, then alphabetically.
 *
 * @param {Record<string, { letter?: string, wear: number, durability: number, uses?: number, totalMs: number, samples: number }>} keys Key state map.
 * @param {number} [count=CONFIG.adapt.targetCount] Maximum number of target letters to select.
 * @returns {string[]} Selected target letters.
 */
export function pickTargetLetters(keys, count = CONFIG.adapt.targetCount) {
  const limit =
    typeof count === 'number' && !Number.isNaN(count)
      ? Math.max(0, Math.floor(count))
      : 0;

  if (limit === 0 || !keys || typeof keys !== 'object') {
    return [];
  }

  const candidates = [];

  for (const [prop, key] of Object.entries(keys)) {
    if (
      !key ||
      isBroken(key) ||
      typeof key.samples !== 'number' ||
      !Number.isFinite(key.samples) ||
      key.samples <= 0 ||
      typeof key.totalMs !== 'number' ||
      !Number.isFinite(key.totalMs)
    ) {
      continue;
    }

    candidates.push({
      letter: typeof key.letter === 'string' ? key.letter : prop,
      totalMs: key.totalMs,
      samples: key.samples,
      uses: typeof key.uses === 'number' && Number.isFinite(key.uses) ? key.uses : 0,
    });
  }

  candidates.sort(compareTargetCandidates);

  return candidates.slice(0, limit).map((candidate) => candidate.letter);
}

/**
 * Build a monster state object for the given monster config and 0-based index.
 * Monster 1 (`monsterIndex === 0`) uses unadapted defaults; Monsters 2+ adapt to `keys`.
 *
 * @param {{ name: string, hp: number, charMs: number }} monsterConfig Base monster definition from `CONFIG.monsters`.
 * @param {number} monsterIndex Zero-based monster index (`0`, `1`, `2`).
 * @param {Record<string, { letter?: string, wear: number, durability: number, uses: number, totalMs: number, samples: number }>} keys Key state map.
 * @returns {{ name: string, hp: number, maxHp: number, charMs: number, armour: string | null, targets: string[] }} Monster state.
 */
export function adaptMonster(monsterConfig, monsterIndex, keys) {
  const isAdapted = typeof monsterIndex === 'number' && monsterIndex >= 1;

  return {
    name: monsterConfig.name,
    hp: monsterConfig.hp,
    maxHp: monsterConfig.hp,
    charMs: isAdapted
      ? computeAdaptedCharMs(monsterConfig.charMs, keys)
      : monsterConfig.charMs,
    armour: isAdapted ? pickArmourLetter(keys) : null,
    targets: isAdapted ? pickTargetLetters(keys) : [],
  };
}
