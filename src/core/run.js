import { CONFIG } from '../config.js';
import { adaptMonster } from '../adapt/adapt.js';
import { createKeys } from './keys.js';
import { createFightState, resetFightRound } from './fight.js';
import { MONSTER_FLAVOUR, TUTORIAL_TEXT } from './placeholders.js';

/**
 * Create the initial full-run game state starting on the `'menu'` phase
 * for a 3-monster run with attack line rendering enabled.
 *
 * @returns {object} Initial run state object.
 */
export function createRunState() {
  const state = createFightState({
    monsterIndex: 0,
    totalMonsters: CONFIG.monsters.length,
    useAttackLines: true,
  });
  state.phase = 'menu';
  return state;
}

/**
 * Advance non-fight run phases:
 * - `'menu'` -> `'intro'`
 * - `'intro'` -> `'fight'` (resetting fight-scoped fields while preserving keys and monster)
 * - `'won'` or `'lost'` -> `'intro'` (resetting full run back to Monster 1)
 * Other phases (such as `'fight'`) are left unchanged.
 *
 * @param {object} state Run state object to update and return.
 * @returns {object} Updated run state object.
 */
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

/**
 * Build the view data needed to display the current monster's `'intro'` screen.
 *
 * @param {object} state Current run state object.
 * @returns {{ monster: object | null, monsterIndex: number, totalMonsters: number, flavour: string, tutorial: string[], isAdapted: boolean }}
 */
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
