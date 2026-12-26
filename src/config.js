/**
 * Tunable game numbers for Inkbound.
 * Starting values match SPEC.md — update SPEC.md first, then mirror changes here.
 */
export const CONFIG = {
  words: {
    minLength: 3,
  },
  fight: {
    playerMaxHp: 100,
    unblockedDamage: 15,
    attackPauseMs: 1500,
    attackLineMinLength: 30,
    attackLineMaxLength: 50,
  },
  monsters: [
    { name: 'Blot', hp: 60, charMs: 120 },
    { name: 'Smudge', hp: 90, charMs: 105 },
    { name: 'The Redactor', hp: 130, charMs: 90 },
  ],
  combo: {
    baseMultiplier: 1,
    stepBonus: 0.25,
    maxMultiplier: 3,
    repairEvery: 5,
  },
  wear: {
    vowels: ['a', 'e', 'i', 'o', 'u'],
    vowelDurability: 18,
    consonantDurability: 12,
    wearPerLetter: 1,
    crackedRatio: 0.7,
    brokenRatio: 1,
    maxBrokenKeys: 5,
    maxBrokenVowels: 1,
    limitOffset: 1,
  },
  adapt: {
    gapIgnoreMs: 2000,
    speedBaselineMs: 300,
    speedMinFactor: 0.8,
    speedMaxFactor: 1.2,
    armourDamageDivisor: 2,
    targetCount: 2,
    targetWear: 2,
  },
};
