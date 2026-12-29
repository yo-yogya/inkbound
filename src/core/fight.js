import { CONFIG } from '../config.js';
import { adaptMonster } from '../adapt/adapt.js';
import { validateWord } from './words.js';
import { createJournal, recordStrike } from './journal.js';
import { pickAttackLine } from './placeholders.js';
import {
  createKeys,
  isBroken,
  addWear,
  recordAcceptedWordUses,
  repairMostWornKey,
} from './keys.js';

export function createAttackState(length = 0, totalMs = 0, text = '') {
  return {
    text,
    shown: 0,
    blocked: false,
    length,
    totalMs,
    remainingMs: totalMs,
  };
}

export function resetFightRound(state) {
  state.fightMs = 0;
  state.lineRotation = { seen: new Set(), previous: null };
  state.hp = CONFIG.fight.playerMaxHp;
  state.attack = createAttackState();
  state.pauseMs = CONFIG.fight.attackPauseMs;
  state.chain = 0;
  state.lastLetter = null;
  state.lastKeyTimeMs = null;
  state.used = new Set();
  state.input = '';
  state.rejection = null;
  return state;
}

export function startNextAttack(state, randomFn = Math.random) {
  if (state.useAttackLines) {
    const text = pickAttackLine(state.monsterIndex, randomFn, state.lineRotation);
    const length = text.length;
    const totalMs = length * state.monster.charMs;
    state.attack = createAttackState(length, totalMs, text);
    return;
  }

  const length = pickAttackLength(randomFn);
  const totalMs = length * state.monster.charMs;
  state.attack = createAttackState(length, totalMs);
}

export function pickAttackLength(randomFn = Math.random) {
  const min = CONFIG.fight.attackLineMinLength;
  const max = CONFIG.fight.attackLineMaxLength;
  const raw = typeof randomFn === 'function' ? Number(randomFn()) : Math.random();
  const unit = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  const length = min + Math.floor(unit * (max - min + 1));
  return Math.min(max, Math.max(min, length));
}

export function createFightState(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const {
    monsterIndex = 0,
    totalMonsters = 1,
    useAttackLines = false,
    keys = createKeys(),
    monster = null,
  } = opts;
  const monsterConfig = CONFIG.monsters[monsterIndex] ?? CONFIG.monsters[0];
  const resolvedMonster = monster ?? adaptMonster(monsterConfig, monsterIndex, keys);

  const state = {
    journal: createJournal(),
    phase: 'fight',
    keys,
    monster: resolvedMonster,
    monsterIndex,
    totalMonsters,
    useAttackLines: Boolean(useAttackLines),
  };

  return resetFightRound(state);
}

export function getComboMultiplier(chain) {
  if (typeof chain !== 'number' || !Number.isFinite(chain) || chain <= 0) {
    return CONFIG.combo.baseMultiplier;
  }

  return Math.min(
    CONFIG.combo.maxMultiplier,
    CONFIG.combo.baseMultiplier + CONFIG.combo.stepBonus * (chain - 1)
  );
}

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

      if (typeof state.attack.text === 'string' && state.attack.text.length > 0) {
        state.attack.shown =
          state.monster.charMs > 0
            ? Math.min(
                state.attack.text.length,
                Math.floor(
                  (state.attack.totalMs - state.attack.remainingMs) / state.monster.charMs + 1e-9
                )
              )
            : state.attack.text.length;
      }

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

  state.fightMs += dtMs - remainingDt;
  return state;
}

export function predictStrike(state, word) {
  const linked = state.lastLetter &&
    (word[0] === state.lastLetter || isBroken(state.keys?.[state.lastLetter]));
  const chain = linked ? (state.chain ?? 0) + 1 : 1;
  const raw = Math.round(word.length * getComboMultiplier(chain));
  const armoured = Boolean(state.monster?.armour && word.includes(state.monster.armour));
  const damage = armoured ? Math.ceil(raw / CONFIG.adapt.armourDamageDivisor) : raw;
  return { chain, damage, armoured };
}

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

  const strike = predictStrike(state, word);
  const { damage } = strike;
  state.chain = strike.chain;
  state.lastLetter = word[word.length - 1];

  if (state.keys) {
    recordAcceptedWordUses(state.keys, word);
    addWear(state.keys, word);
  }

  const repaired = state.chain % CONFIG.combo.repairEvery === 0 && state.keys
    ? repairMostWornKey(state.keys) : null;
  recordStrike(state, word, strike, repaired);

  state.monster.hp = Math.max(0, state.monster.hp - damage);
  state.attack.blocked = true;

  if (state.monster.hp <= 0) {
    const currentIndex = typeof state.monsterIndex === 'number' ? state.monsterIndex : 0;
    const totalMonsters = typeof state.totalMonsters === 'number' ? state.totalMonsters : 1;
    const nextIndex = currentIndex + 1;

    if (nextIndex < totalMonsters && nextIndex < CONFIG.monsters.length) {
      state.monsterIndex = nextIndex;
      state.monster = adaptMonster(CONFIG.monsters[nextIndex], nextIndex, state.keys);
      resetFightRound(state);
      state.phase = 'intro';
    } else {
      state.phase = 'won';
    }
  }

  return { accepted: true, reason: null, damage };
}
