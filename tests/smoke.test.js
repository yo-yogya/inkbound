import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import viteConfig from '../vite.config.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('Project smoke checks', () => {
  describe('CONFIG matches SPEC.md starting values', () => {
    it('defines word rules', () => {
      expect(CONFIG.words).toEqual({
        minLength: 3,
      });
    });

    it('defines fight rules', () => {
      expect(CONFIG.fight).toEqual({
        playerMaxHp: 100,
        unblockedDamage: 15,
        attackPauseMs: 1500,
        attackLineMinLength: 30,
        attackLineMaxLength: 50,
      });
    });

    it('defines the three monsters (Slime, Ghost, Skeleton) with starting HP and speed', () => {
      expect(CONFIG.monsters.map((monster) => monster.name)).toEqual([
        'Slime',
        'Ghost',
        'Skeleton',
      ]);
      expect(CONFIG.monsters).toEqual([
        { name: 'Slime', hp: 60, charMs: 120 },
        { name: 'Ghost', hp: 90, charMs: 105 },
        { name: 'Skeleton', hp: 130, charMs: 90 },
      ]);
    });

    it('defines combo rules', () => {
      expect(CONFIG.combo).toEqual({
        baseMultiplier: 1,
        stepBonus: 0.25,
        maxMultiplier: 3,
        repairEvery: 5,
      });
    });

    it('defines key wear and durability limits', () => {
      expect(CONFIG.wear).toEqual({
        vowels: ['a', 'e', 'i', 'o', 'u'],
        vowelDurability: 18,
        consonantDurability: 12,
        wearPerLetter: 1,
        crackedRatio: 0.7,
        brokenRatio: 1,
        maxBrokenKeys: 5,
        maxBrokenVowels: 1,
        limitOffset: 1,
      });
    });

    it('defines adaptation tuning parameters', () => {
      expect(CONFIG.adapt).toEqual({
        gapIgnoreMs: 2000,
        speedBaselineMs: 300,
        speedMinFactor: 0.8,
        speedMaxFactor: 1.2,
        armourDamageDivisor: 2,
        targetCount: 2,
        targetWear: 2,
      });
    });
  });

  describe('Vite configuration', () => {
    it("sets base to './' for itch.io HTML5 packaging", () => {
      expect(viteConfig.base).toBe('./');
    });
  });

  describe('Required project directories', () => {
    it.each(['src/core', 'src/adapt', 'src/ui', 'public'])('%s exists as a directory', (dir) => {
      const stats = statSync(resolve(ROOT_DIR, dir));
      expect(stats.isDirectory()).toBe(true);
    });
  });

  describe('index.html', () => {
    it('defines an accessible 800x600 game canvas and inline favicon link', () => {
      const html = readFileSync(resolve(ROOT_DIR, 'index.html'), 'utf8');

      expect(html).toContain('<link rel="icon" href="data:," />');

      const canvasMatch = html.match(/<canvas\b([^>]*)>/i);
      expect(canvasMatch).not.toBeNull();

      const canvasAttrs = canvasMatch[1];
      expect(canvasAttrs).toMatch(/\bid="game"/);
      expect(canvasAttrs).toMatch(/\bwidth="800"/);
      expect(canvasAttrs).toMatch(/\bheight="600"/);
      expect(canvasAttrs).toMatch(/\btabindex="0"/);
      expect(canvasAttrs).toMatch(/\brole="application"/);

      const ariaLabelMatch = canvasAttrs.match(/\baria-label="([^"]*)"/);
      expect(ariaLabelMatch).not.toBeNull();
      expect(ariaLabelMatch[1].trim().length).toBeGreaterThan(0);
      expect(ariaLabelMatch[1]).toContain('Inkbound');
    });
  });
});
