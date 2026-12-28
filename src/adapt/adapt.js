import { CONFIG } from '../config.js';
import { isBroken } from '../core/keys.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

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
