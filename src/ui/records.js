import { SEALS } from '../core/journal.js';

const KEY = 'inkbound.v1';

export function localStore() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function readRecords(store, motion) {
  let saved;
  try {
    saved = JSON.parse(store?.getItem(KEY) ?? 'null');
  } catch {
  }
  const value = (n) => Number.isSafeInteger(n) && n > 0 ? n : 0;
  return {
    best: value(saved?.best),
    chain: value(saved?.chain),
    wins: value(saved?.wins),
    seals: SEALS.map(s => s.id).filter(id => Array.isArray(saved?.seals) && saved.seals.includes(id)),
    muted: saved?.muted === true,
    musicOff: saved?.musicOff === true,
    motion: typeof saved?.motion === 'boolean' ? saved.motion : motion,
  };
}

export function saveRecords(store, records) {
  try {
    store?.setItem(KEY, JSON.stringify(records));
  } catch {
  }
}

export function updateRecords(records, state) {
  const { journal } = state;
  const improved = journal.score > records.best;
  records.best = Math.max(records.best, journal.score);
  records.chain = Math.max(records.chain, journal.bestChain);
  if (state.phase === 'won') records.wins++;
  records.seals = [...new Set([...records.seals, ...journal.seals])];
  return improved;
}
