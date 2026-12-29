import { CONFIG } from '../config.js';
import { isBroken, isCracked } from '../core/keys.js';
import { gold, red, mint } from './paint.js';

const { keyMs, impactMs, messageMs } = CONFIG.feedback;

export function snapshot(state) {
  return {
    hp: state.hp, enemy: state.monster.hp,
    keys: Object.values(state.keys).map(key => ({
      letter: key.letter, broken: isBroken(key), cracked: isCracked(key),
    })),
  };
}

export function createFeedback() {
  const presses = {};
  let notice, impact, floating;

  function clear() {
    notice = impact = floating = null;
    for (const key in presses) delete presses[key];
  }

  function sample(now, motion) {
    for (const key in presses) {
      if (presses[key] <= now) delete presses[key];
    }
    const effect = (item, duration) => {
      if (!motion || !item || item.at + duration <= now) return null;
      return { ...item, life: 1 - (now - item.at) / duration };
    };
    return {
      notice: notice && notice.at + messageMs > now ? notice : null,
      impact: effect(impact, impactMs),
      float: effect(floating, messageMs * 0.7),
      pressed: presses,
    };
  }

  function emit(state, before, key, outcome, sound) {
    const at = state.fightMs;
    if (key) presses[key] = at + keyMs;
    if (outcome?.action === 'letter' || outcome?.action === 'backspace') {
      sound?.playType?.(key);
      if (notice?.kind === 'jammed') notice = null;
      return;
    }
    if (outcome?.action === 'jammed') {
      sound?.playJam?.();
      notice = { kind: 'jammed', at, color: red, text: `${key.toUpperCase()} is jammed. Try another letter.` };
      return;
    }
    if (outcome?.result && !outcome.result.accepted) {
      sound?.playReject?.();
      impact = { kind: 'reject', at };
      return;
    }
    if (!before) return;
    const broken = [], cracked = [];
    for (const prior of before.keys) {
      const k = state.keys[prior.letter];
      if (!prior.broken && isBroken(k)) broken.push(prior.letter);
      else if (!prior.cracked && isCracked(k)) cracked.push(prior.letter);
    }
    if (broken.length) sound?.playJam?.();
    if (cracked.length) sound?.playCracked?.();
    const wear = broken.length ? `${broken.join(', ').toUpperCase()} jammed`
      : cracked.length ? `${cracked.join(', ').toUpperCase()} cracked` : '';
    if (state.hp < before.hp) {
      const loss = before.hp - state.hp;
      sound?.playHit?.();
      impact = { at, kind: 'hit', hp: before.hp };
      floating = { at, hit: true, text: `−${loss}` };
      const targets = state.monster.targets.join(', ').toUpperCase();
      const damage = targets ? `  ·  +${CONFIG.adapt.targetWear} wear on ${targets}` : '';
      notice = { kind: 'hit', at, text: `−${loss} HP${damage}${wear ? '  ·  ' + wear : ''}` };
    } else if (outcome?.result?.accepted) {
      const s = state.journal.lastStrike;
      sound?.playAccept?.(s.chain);
      if (s.repaired) sound?.playRepair?.();
      impact = { at, kind: 'strike', hp: before.enemy };
      floating = { at, text: `−${s.damage}` };
      const detail = [`${s.word.toUpperCase()}  −${s.damage} HP`];
      if (s.armoured) detail.push('Armour');
      if (s.repaired) detail.push(`${s.repaired.toUpperCase()} repaired!`);
      if (wear) detail.push(wear);
      if (s.unlocked.length) detail.push(s.unlocked[0].name + '!');
      notice = {
        kind: 'strike', at, text: detail.join('  ·  '), repaired: s.repaired,
        color: s.repaired ? mint : gold,
      };
    }
  }

  return { clear, sample, emit };
}
