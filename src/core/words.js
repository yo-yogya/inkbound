import { CONFIG } from '../config.js';

const WORD_CHAR_PATTERN = /^[a-z]*$/;
const VALID_WORD_LINE_PATTERN = /^[a-z]+$/;

/**
 * Parse raw word-list text into a Set of valid lowercase words.
 * Splits lines, trims whitespace and `\r`, and keeps only `a-z` words
 * whose length is at least `CONFIG.words.minLength`.
 *
 * @param {string} text Raw text content of a word list.
 * @returns {Set<string>} Set of valid lowercase words.
 */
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

/**
 * Fetch and parse a word list from a URL.
 *
 * @param {typeof globalThis.fetch} [fetchFn=globalThis.fetch] Fetch function to use.
 * @param {string} [url='./words.txt'] URL to fetch the word list from.
 * @returns {Promise<Set<string>>} Parsed set of valid lowercase words.
 */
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

/**
 * Validate a candidate word in exact check order:
 * format (`invalid`), length (`short`), dictionary (`unknown`), and usage (`repeated`).
 *
 * @param {string} word Candidate word to validate.
 * @param {Set<string>} wordSet Dictionary of valid words.
 * @param {Set<string>} [used=new Set()] Words already used in the current fight.
 * @returns {{ valid: boolean, reason: 'invalid' | 'short' | 'unknown' | 'repeated' | null }}
 */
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
