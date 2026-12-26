import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { parseWordList, loadWordList, validateWord } from '../src/core/words.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_FILE_PATH = resolve(ROOT_DIR, 'public/words.txt');
const WORDS_SOURCE_PATH = resolve(ROOT_DIR, 'src/core/words.js');

const rawWordsText = readFileSync(WORDS_FILE_PATH, 'utf8');
const enableWordSet = parseWordList(rawWordsText);

describe('Phase 1 Task 2: word list loading and validation', () => {
  describe('parseWordList', () => {
    it('strips whitespace and \\r, filters short and non-lowercase-a-z lines', () => {
      const sample = [
        '  cat  \r',
        '\tdog\t',
        'aa\r',
        'ab',
        'a',
        '',
        '   ',
        'Cat',
        'WORD',
        'ab1',
        'a b',
        "don't",
        're-run',
        'aah\r',
        'cat',
      ].join('\n');

      const parsed = parseWordList(sample);

      expect(parsed).toBeInstanceOf(Set);
      expect([...parsed]).toEqual(['cat', 'dog', 'aah']);
    });

    it('handles standalone \\r and \\r\\n line endings', () => {
      const crlf = parseWordList('one\r\ntwo\r\nthree\r\n');
      expect([...crlf]).toEqual(['one', 'two', 'three']);

      const crOnly = parseWordList('one\rtwo\rthree\r');
      expect([...crOnly]).toEqual(['one', 'two', 'three']);
    });

    it('returns an empty Set for non-string or empty input', () => {
      expect(parseWordList('').size).toBe(0);
      expect(parseWordList(null).size).toBe(0);
      expect(parseWordList(undefined).size).toBe(0);
    });

    it('builds a working Set from public/words.txt respecting CONFIG.words.minLength', () => {
      expect(enableWordSet.size).toBeGreaterThan(150000);
      expect(enableWordSet.has('aah')).toBe(true);
      expect(enableWordSet.has('cat')).toBe(true);
      expect(enableWordSet.has('zyzzyvas')).toBe(true);

      // 2-letter words exist in raw ENABLE list but must be filtered out
      expect(rawWordsText).toMatch(/^aa\r?\n/);
      expect(enableWordSet.has('aa')).toBe(false);
      expect(enableWordSet.has('ab')).toBe(false);

      const invalidWords = [];
      for (const word of enableWordSet) {
        if (word.length < CONFIG.words.minLength || !/^[a-z]+$/.test(word)) {
          invalidWords.push(word);
        }
      }
      expect(invalidWords).toEqual([]);
    });
  });

  describe('loadWordList', () => {
    it('fetches and parses a word list with \\r\\n lines', async () => {
      const mockFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => 'aa\r\n  aah \r\ncat\r\nCat\r\nab1\r\nquill\r\n',
      }));

      const words = await loadWordList(mockFetch);

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith('./words.txt');
      expect(words).toBeInstanceOf(Set);
      expect([...words]).toEqual(['aah', 'cat', 'quill']);
    });

    it('passes custom URL to fetchFn', async () => {
      const mockFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => 'ink\r\nbound\r\n',
      }));

      const words = await loadWordList(mockFetch, '/assets/words.txt');

      expect(mockFetch).toHaveBeenCalledWith('/assets/words.txt');
      expect([...words]).toEqual(['ink', 'bound']);
    });

    it('rejects when HTTP response is not ok (!response.ok)', async () => {
      const textSpy = vi.fn(async () => '<html>cat dog</html>');
      const mockFetch404 = vi.fn(async () => ({
        ok: false,
        status: 404,
        text: textSpy,
      }));

      await expect(loadWordList(mockFetch404)).rejects.toThrow(/404/);
      expect(textSpy).not.toHaveBeenCalled();

      const mockFetchNull = vi.fn(async () => null);
      await expect(loadWordList(mockFetchNull)).rejects.toThrow();
    });

    it('rejects when fetchFn is not a function', async () => {
      await expect(loadWordList(null)).rejects.toThrow(TypeError);
    });
  });

  describe('validateWord', () => {
    it('accepts valid words including 3-letter words and words from public/words.txt', () => {
      const used = new Set(['other']);

      expect(validateWord('cat', enableWordSet, used)).toEqual({ valid: true, reason: null });
      expect(validateWord('aah', enableWordSet, used)).toEqual({ valid: true, reason: null });
      expect(validateWord('aardvark', enableWordSet, used)).toEqual({ valid: true, reason: null });
      expect(validateWord('zyzzyvas', enableWordSet)).toEqual({ valid: true, reason: null });
    });

    it('rejects short words including empty string, 1-2 letter words, and raw enable1 2-letter words', () => {
      expect(validateWord('', enableWordSet)).toEqual({ valid: false, reason: 'short' });
      expect(validateWord('a', enableWordSet)).toEqual({ valid: false, reason: 'short' });
      expect(validateWord('ab', enableWordSet)).toEqual({ valid: false, reason: 'short' });
      expect(validateWord('aa', enableWordSet)).toEqual({ valid: false, reason: 'short' });
      expect(validateWord('aa', new Set(['aa']))).toEqual({ valid: false, reason: 'short' });
    });

    it('rejects non-lowercase and non-a-z inputs as invalid', () => {
      expect(validateWord('Cat', enableWordSet)).toEqual({ valid: false, reason: 'invalid' });
      expect(validateWord('ab1', enableWordSet)).toEqual({ valid: false, reason: 'invalid' });
      expect(validateWord('a b', enableWordSet)).toEqual({ valid: false, reason: 'invalid' });
      expect(validateWord('cat!', enableWordSet)).toEqual({ valid: false, reason: 'invalid' });
      expect(validateWord(null, enableWordSet)).toEqual({ valid: false, reason: 'invalid' });
      expect(validateWord(123, enableWordSet)).toEqual({ valid: false, reason: 'invalid' });
    });

    it('rejects words not present in the ENABLE list as unknown', () => {
      expect(validateWord('qqq', enableWordSet)).toEqual({ valid: false, reason: 'unknown' });
      expect(validateWord('blorp', enableWordSet)).toEqual({ valid: false, reason: 'unknown' });
      expect(validateWord('cat', new Set())).toEqual({ valid: false, reason: 'unknown' });
      expect(validateWord('cat', null)).toEqual({ valid: false, reason: 'unknown' });
    });

    it('rejects words already in used Set and does not mutate used', () => {
      const used = new Set(['cat']);

      expect(validateWord('cat', enableWordSet, used)).toEqual({ valid: false, reason: 'repeated' });
      expect(validateWord('dog', enableWordSet, used)).toEqual({ valid: true, reason: null });
      expect(validateWord('blorp', enableWordSet, used)).toEqual({ valid: false, reason: 'unknown' });
      expect([...used]).toEqual(['cat']);
    });
  });

  describe('pure core module constraint (no DOM references)', () => {
    it('contains no DOM references in src/core/words.js and runs without DOM globals', async () => {
      expect(typeof document).toBe('undefined');
      expect(typeof window).toBe('undefined');

      const source = readFileSync(WORDS_SOURCE_PATH, 'utf8');
      const domPatterns = [
        /\bdocument\b/,
        /\bwindow\b/,
        /\bHTMLElement\b/,
        /\bHTMLCanvasElement\b/,
        /\bCanvasRenderingContext2D\b/,
        /\bElement\b/,
        /\bquerySelector\b/,
        /\bgetElementById\b/,
        /\bcreateElement\b/,
        /\baddEventListener\b/,
        /\blocalStorage\b/,
        /\bsessionStorage\b/,
      ];

      for (const pattern of domPatterns) {
        expect(source).not.toMatch(pattern);
      }

      const words = await loadWordList(async () => ({
        ok: true,
        text: async () => 'ink\r\nquill\r\n',
      }));
      expect(validateWord('ink', words)).toEqual({ valid: true, reason: null });
    });
  });
});
