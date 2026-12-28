import { CONFIG } from '../config.js';

const WORD_CHAR_PATTERN = /^[a-z]*$/;
const VALID_WORD_LINE_PATTERN = /^[a-z]+$/;

export function parseWordList(text) {
  if (typeof text !== 'string') {
    return new Set();
  }

  const words = new Set();
  const minLength = CONFIG.words.minLength;
  const lines = text.split(/\r?\n|\r/);

  for (const line of lines) {
    const word = line.trim();
    if (word.length >= minLength && VALID_WORD_LINE_PATTERN.test(word)) {
      words.add(word);
    }
  }

  return words;
}

export async function loadWordList(fetchFn = globalThis.fetch, url = './words.txt') {
  if (typeof fetchFn !== 'function') {
    throw new TypeError('Expected fetchFn to be a function');
  }

  const response = await fetchFn(url);
  if (!response || !response.ok) {
    const status = response && response.status !== undefined ? response.status : 'unknown';
    throw new Error(`Failed to load word list from "${url}" (status: ${status})`);
  }

  const text = await response.text();
  return parseWordList(text);
}

export function validateWord(word, wordSet, used = new Set()) {
  if (typeof word !== 'string' || !WORD_CHAR_PATTERN.test(word)) {
    return { valid: false, reason: 'invalid' };
  }

  if (word.length < CONFIG.words.minLength) {
    return { valid: false, reason: 'short' };
  }

  if (!wordSet || typeof wordSet.has !== 'function' || !wordSet.has(word)) {
    return { valid: false, reason: 'unknown' };
  }

  if (used && typeof used.has === 'function' && used.has(word)) {
    return { valid: false, reason: 'repeated' };
  }

  return { valid: true, reason: null };
}
