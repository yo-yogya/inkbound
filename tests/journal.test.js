import { describe, it, expect } from 'vitest';
import { createRunState, advancePhase } from '../src/core/run.js';
import { predictStrike, advanceFight, submitWord } from '../src/core/fight.js';
import { readRecords, updateRecords, saveRecords } from '../src/ui/records.js';
import { createFeedback, snapshot } from '../src/ui/feedback.js';
import { CONFIG } from '../src/config.js';

function battle() {
  const state = createRunState();
  advancePhase(state);
  advancePhase(state);
  advanceFight(state, CONFIG.fight.attackPauseMs, () => 0);
  return state;
}

const words = new Set(['cat', 'tiger', 'triangle', 'echo', 'rabbit']);
const submit = (state, word) => submitWord(state, word, words);

describe('Run journal and combat feedback', () => {
  it('counts a block once per line, and never awards points for mistakes', () => {
    const s = battle();
    submit(s, 'cat');
    submit(s, 'tiger');
    expect(s.journal).toMatchObject({ words: 2, score: 90, bestChain: 2, longest: 'tiger', blocks: 1 });
    const after = structuredClone(s.journal);
    for (const word of ['cat', 'ab', 'kjfh']) {
      expect(submit(s, word).accepted).toBe(false);
      expect(s.journal).toEqual(after);
    }
    advanceFight(s, s.attack.remainingMs + CONFIG.fight.attackPauseMs);
    submit(s, 'rabbit');
    expect(s.journal.blocks).toBe(2);
  });

  it('uses identical chain, broken-key waiver and armour rounding in the preview and submission', () => {
    const s = battle();
    s.chain = 2;
    s.lastLetter = 'x';
    s.keys.x.wear = s.keys.x.durability;
    s.monster.armour = 't';
    const prior = structuredClone(s);
    const prediction = predictStrike(s, 'cat');
    expect(s).toEqual(prior);
    expect(prediction).toEqual({ chain: 3, armoured: true, damage: 3 });
    expect(submit(s, 'cat').damage).toBe(prediction.damage);
    expect(s.chain).toBe(prediction.chain);
  });

  it('caps overkill, scores elapsed time before reset and retains the decisive repair and seals', () => {
    const s = battle();
    advanceFight(s, 299);
    s.chain = 9;
    s.lastLetter = 't';
    s.monster.hp = 1;
    s.keys.z.wear = s.keys.z.durability;
    const { damage } = submit(s, 'triangle');
    expect(damage).toBe(24);
    expect(s.phase).toBe('intro');
    expect(s.fightMs).toBe(0);
    expect(s.journal).toMatchObject({
      score: 10 + 100 + 600 - 17, repairs: 1, bestChain: 10, longest: 'triangle',
      seals: ['quill', 'chain', 'shield'],
      lastStrike: { word: 'triangle', defeated: 'Slime', repaired: 'z' },
    });
    advancePhase(s);
    expect(s.chain).toBe(0);
    expect(s.journal.words).toBe(1);
    advanceFight(s, 100000);
    expect(s.phase).toBe('lost');
    advancePhase(s);
    expect(s.journal).toEqual(battle().journal);
  });

  it('floors the pace bonus and requires an undamaged victory for Untouched', () => {
    const s = battle();
    s.hp = 85;
    s.fightMs = 100000;
    s.monster.hp = 3;
    submit(s, 'cat');
    expect(s.journal.score).toBe(115);
    expect(s.journal.seals).toEqual([]);
  });

  it('keeps higher previous records and merges seals without duplicating them', () => {
    const records = readRecords(null, false);
    const s = battle();
    s.phase = 'won';
    Object.assign(s.journal, { score: 4500, bestChain: 10, seals: ['chain', 'shield'] });
    expect(updateRecords(records, s)).toBe(true);
    s.phase = 'lost';
    Object.assign(s.journal, { score: 900, bestChain: 11, seals: ['chain', 'quill'] });
    expect(updateRecords(records, s)).toBe(false);
    expect(records).toMatchObject({ best: 4500, chain: 11, wins: 1, seals: ['chain', 'shield', 'quill'] });
  });

  it('works with blocked storage, invalid JSON and partial saved settings', () => {
    const denied = { getItem() { throw Error(); }, setItem() { throw Error(); } };
    const empty = readRecords(denied, true);
    expect(() => saveRecords(denied, empty)).not.toThrow();
    expect(readRecords({ getItem: () => '{' }, true)).toEqual(empty);
    expect(readRecords({ getItem: () => JSON.stringify({
      best: -42, chain: 'eleven', motion: false, muted: true, seals: ['fake', 'shield', 'shield'],
    }) }, true)).toEqual({ ...empty, seals: ['shield'], motion: false, muted: true });
  });

  it('reduced motion suppresses particles and recoil while preserving strike details', () => {
    const s = battle();
    const fx = createFeedback();
    const before = snapshot(s);
    fx.emit(s, before, 'Enter', { action: 'enter', result: submit(s, 'cat') });
    const full = fx.sample(s.fightMs, true);
    expect(full.impact).toMatchObject({ kind: 'strike', life: 1 });
    expect(full.float.text).toContain('3');
    expect(fx.sample(s.fightMs, false)).toMatchObject({ impact: null, float: null, notice: full.notice });
    expect(fx.sample(s.fightMs + CONFIG.feedback.messageMs, true))
      .toEqual({ notice: null, impact: null, float: null, pressed: {} });
  });
});
