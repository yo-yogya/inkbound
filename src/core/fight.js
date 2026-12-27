import { CONFIG } from '../config.js';
import { validateWord } from './words.js';
import {
  createKeys,
  isBroken,
  addWear,
  recordAcceptedWordUses,
  repairMostWornKey,
} from './keys.js';

/**
 * Create an attack state object.
 *
 * @param {number} [length=0] Character length of the attack line.
 * @param {number} [totalMs=0] Total countdown duration in milliseconds.
 * @returns {{ text: string, shown: number, blocked: boolean, length: number, totalMs: number, remainingMs: number }}
 */
function createAttackState(length = 0, totalMs = 0) {
  return {
    text: '',
    shown: 0,
    blocked: false,
    length,
    totalMs,
    remainingMs: totalMs,
  };
}

/**
 * Start the next monster attack countdown on the given fight state.
 *
 * @param {object} state Fight state to update.
 * @param {() => number} randomFn Random number generator returning a value in [0, 1).
 */
function startNextAttack(state, randomFn) {
  const length = pickAttackLength(randomFn);
  const totalMs = length * state.monster.charMs;
  state.attack = createAttackState(length, totalMs);
}

/**
 * Pick an integer attack line length between `CONFIG.fight.attackLineMinLength`
 * and `CONFIG.fight.attackLineMaxLength` inclusive.
 *
 * @param {() => number} [randomFn=Math.random] Random generator function.
 * @returns {number} Integer length clamped within configured bounds.
 */
export function pickAttackLength(randomFn = Math.random) {
  const min = CONFIG.fight.attackLineMinLength;
  const max = CONFIG.fight.attackLineMaxLength;
  const raw = typeof randomFn === 'function' ? Number(randomFn()) : Math.random();
  const unit = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  const length = min + Math.floor(unit * (max - min + 1));
  return Math.min(max, Math.max(min, length));
}

/**
 * Create the initial fight state for Monster 1 (`CONFIG.monsters[0]`).
 * Every fight begins with the configured pause (`CONFIG.fight.attackPauseMs`).
 *
 * @returns {object} Initial fight state object.
 */
export function createFightState() {
  const monsterConfig = CONFIG.monsters[0];

  return {
    phase: 'fight',
    hp: CONFIG.fight.playerMaxHp,
    keys: createKeys(),
    monster: {
      name: monsterConfig.name,
      hp: monsterConfig.hp,
      maxHp: monsterConfig.hp,
      charMs: monsterConfig.charMs,
      armour: null,
      targets: [],
    },
    attack: createAttackState(),
    chain: 0,
    lastLetter: null,
    lastKeyTimeMs: null,
    used: new Set(),
    input: '',
    pauseMs: CONFIG.fight.attackPauseMs,
    rejection: null,
  };
}

/**
 * Compute the combo damage multiplier for a given chain length.
 * Returns `CONFIG.combo.baseMultiplier` for `chain <= 0`, otherwise steps up by
 * `CONFIG.combo.stepBonus` per chain step above 1, capped at `CONFIG.combo.maxMultiplier`.
 *
 * @param {number} chain Current combo chain length.
 * @returns {number} Combo multiplier.
 */
export function getComboMultiplier(chain) {
  if (typeof chain !== 'number' || !Number.isFinite(chain) || chain <= 0) {
    return CONFIG.combo.baseMultiplier;
  }

  return Math.min(
    CONFIG.combo.maxMultiplier,
    CONFIG.combo.baseMultiplier + CONFIG.combo.stepBonus * (chain - 1)
  );
}

/**
 * Advance fight pause and attack countdowns by `dtMs` milliseconds.
 *
 * @param {object} state Fight state to mutate and return.
 * @param {number} dtMs Elapsed time in milliseconds.
 * @param {() => number} [randomFn=Math.random] Random generator for attack line lengths.
 * @returns {object} Updated fight state.
 */
export function advanceFight(state, dtMs, randomFn = Math.random) {
  if (!state || state.phase !== 'fight' || typeof dtMs !== 'number' || !Number.isFinite(dtMs) || dtMs <= 0) {
    return state;
  }

  let remainingDt = dtMs;

  while (remainingDt > 0 && state.phase === 'fight') {
    if (state.pauseMs > 0) {
      const step = Math.min(state.pauseMs, remainingDt);
      state.pauseMs -= step;
      remainingDt -= step;

      if (state.pauseMs === 0) {
        startNextAttack(state, randomFn);
      }
    } else if (state.attack.remainingMs > 0) {
      const step = Math.min(state.attack.remainingMs, remainingDt);
      state.attack.remainingMs -= step;
      remainingDt -= step;

      if (state.attack.remainingMs === 0) {
        if (!state.attack.blocked) {
          state.hp = Math.max(0, state.hp - CONFIG.fight.unblockedDamage);
          if (state.keys && Array.isArray(state.monster?.targets) && state.monster.targets.length > 0) {
            addWear(state.keys, state.monster.targets, CONFIG.adapt.targetWear);
          }
          if (state.hp <= 0) {
            state.phase = 'lost';
            break;
          }
        }

        state.attack = createAttackState();
        state.pauseMs = CONFIG.fight.attackPauseMs;
      }
    } else {
      if (state.monster.charMs <= 0) {
        break;
      }
      startNextAttack(state, randomFn);
    }
  }

  return state;
}

/**
 * Submit a word against the active monster in the current fight.
 *
 * @param {object} state Current fight state.
 * @param {string} word Candidate word to validate and apply.
 * @param {Set<string>} wordSet Dictionary of valid words.
 * @returns {{ accepted: boolean, reason: string | null, damage: number }} Submission outcome.
 */
export function submitWord(state, word, wordSet) {
  if (!state || state.phase !== 'fight') {
    return { accepted: false, reason: 'inactive', damage: 0 };
  }

  if (state.pauseMs > 0) {
    return { accepted: false, reason: 'paused', damage: 0 };
  }

  const validation = validateWord(word, wordSet, state.used);
  if (!validation.valid) {
    state.rejection = validation.reason;
    return { accepted: false, reason: validation.reason, damage: 0 };
  }

  state.rejection = null;
  if (state.used && typeof state.used.add === 'function') {
    state.used.add(word);
  } else {
    state.used = new Set([word]);
  }

  if (state.lastLetter === null || state.lastLetter === undefined) {
    state.chain = 1;
  } else if (word[0] === state.lastLetter || isBroken(state.keys?.[state.lastLetter])) {
    state.chain = (typeof state.chain === 'number' ? state.chain : 0) + 1;
  } else {
    state.chain = 1;
  }

  state.lastLetter = word[word.length - 1];

  const multiplier = getComboMultiplier(state.chain);
  let damage = Math.round(word.length * multiplier);
  if (state.monster?.armour && word.includes(state.monster.armour)) {
    damage = Math.ceil(damage / CONFIG.adapt.armourDamageDivisor);
  }

  if (state.keys) {
    recordAcceptedWordUses(state.keys, word);
    addWear(state.keys, word);
  }

  if (state.chain > 0 && state.chain % CONFIG.combo.repairEvery === 0 && state.keys) {
    repairMostWornKey(state.keys);
  }

  state.monster.hp = Math.max(0, state.monster.hp - damage);
  state.attack.blocked = true;

  if (state.monster.hp <= 0) {
    state.phase = 'won';
  }

  return { accepted: true, reason: null, damage };
}
