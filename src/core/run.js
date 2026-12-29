import { CONFIG } from '../config.js';
import { adaptMonster } from '../adapt/adapt.js';
import { createKeys } from './keys.js';
import { createJournal } from './journal.js';
import { createFightState, resetFightRound } from './fight.js';
import { MONSTER_FLAVOUR, TUTORIAL_TEXT } from './placeholders.js';

export function createRunState() {
  const state = createFightState({
    monsterIndex: 0,
    totalMonsters: CONFIG.monsters.length,
    useAttackLines: true,
  });
  state.phase = 'menu';
  return state;
}

export function advancePhase(state) {
  if (!state || typeof state !== 'object') {
    return state;
  }

  if (state.phase === 'menu') {
    state.phase = 'intro';
    return state;
  }

  if (state.phase === 'intro') {
    resetFightRound(state);
    state.phase = 'fight';
    return state;
  }

  if (state.phase === 'won' || state.phase === 'lost') {
    state.journal = createJournal();
    state.keys = createKeys();
    state.monsterIndex = 0;
    state.totalMonsters = CONFIG.monsters.length;
    state.monster = adaptMonster(CONFIG.monsters[0], 0, state.keys);
    resetFightRound(state);
    state.phase = 'intro';
    return state;
  }

  return state;
}

export function getIntroData(state) {
  if (!state || typeof state !== 'object') {
    return {
      monster: null,
      monsterIndex: 0,
      totalMonsters: CONFIG.monsters.length,
      flavour: '',
      tutorial: [],
      isAdapted: false,
    };
  }

  return {
    monster: state.monster,
    monsterIndex: state.monsterIndex,
    totalMonsters: state.totalMonsters,
    flavour: MONSTER_FLAVOUR[state.monsterIndex] ?? '',
    tutorial: state.monsterIndex === 0 ? TUTORIAL_TEXT : [],
    isAdapted: state.monsterIndex >= 1,
  };
}
