import { CONFIG } from '../config.js';

export const SEALS = [
  { id: 'quill', name: 'Golden quill', goal: `Use a word of ${CONFIG.score.longWord}+ letters` },
  { id: 'chain', name: 'Unbroken', goal: `Reach a chain of ${CONFIG.score.longChain}` },
  { id: 'shield', name: 'Untouched', goal: 'Beat a foe at full health' },
];

export function createJournal() {
  return {
    score: 0, words: 0, blocks: 0, repairs: 0, bestChain: 0, longest: '',
    seals: [], lastStrike: null,
  };
}

export function recordStrike(state, word, strike, repaired) {
  const book = state.journal;
  const { score } = CONFIG;
  const cleared = strike.damage >= state.monster.hp;
  const firstBlock = !state.attack.blocked;
  const pace = Math.max(0, score.paceBonus - Math.floor(state.fightMs / score.paceStepMs));
  const points = Math.min(state.monster.hp, strike.damage) * score.perHp
    + (cleared ? state.hp + pace : 0);

  book.words++;
  if (firstBlock) book.blocks++;
  if (repaired) book.repairs++;
  book.score += points;
  book.bestChain = Math.max(book.bestChain, strike.chain);
  if (word.length > book.longest.length) book.longest = word;

  const earned = {
    quill: word.length >= score.longWord,
    chain: strike.chain >= score.longChain,
    shield: cleared && state.hp === CONFIG.fight.playerMaxHp,
  };
  const unlocked = SEALS.filter(({ id }) => earned[id] && !book.seals.includes(id));
  book.seals.push(...unlocked.map(({ id }) => id));
  book.lastStrike = {
    ...strike, word, points, repaired, firstBlock, unlocked,
    defeated: cleared ? state.monster.name : null,
  };
}
