import { describe, it, expect, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import {
  MONSTER_SPRITE_PATHS,
  createSpriteBank,
  drawMonsterSprite,
} from '../src/ui/sprites.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPRITES_DIR = resolve(ROOT_DIR, 'public/sprites');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function createMockImagesFactory() {
  const images = [];
  const createImage = vi.fn(() => {
    const img = {
      src: '',
      onload: null,
      onerror: null,
      complete: true,
      naturalWidth: 16,
      naturalHeight: 16,
    };
    images.push(img);
    return img;
  });

  function findBySrcSuffix(suffix) {
    return images.find((img) => img.src.endsWith(suffix));
  }

  return { createImage, images, findBySrcSuffix };
}

function createLoadedMockBank() {
  const { createImage, findBySrcSuffix } = createMockImagesFactory();
  const bank = createSpriteBank({ createImage });
  const slimeImg = findBySrcSuffix('slime.png');
  const ghostImg = findBySrcSuffix('ghost.png');
  const skeletonImg = findBySrcSuffix('skeleton.png');

  slimeImg.onload();
  ghostImg.onload();
  skeletonImg.onload();

  return { bank, slimeImg, ghostImg, skeletonImg };
}

function createMockSpriteContext({ withDrawImage = true, throwOnDrawImage = false } = {}) {
  const fillRectCalls = [];
  const strokeRectCalls = [];
  const drawImageCalls = [];

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    imageSmoothingEnabled: true,
    globalAlpha: 1,
    fillRect: vi.fn((x, y, width, height) => {
      fillRectCalls.push({
        x,
        y,
        width,
        height,
        fillStyle: ctx.fillStyle,
        globalAlpha: ctx.globalAlpha,
      });
    }),
    strokeRect: vi.fn((x, y, width, height) => {
      strokeRectCalls.push({
        x,
        y,
        width,
        height,
        strokeStyle: ctx.strokeStyle,
        lineWidth: ctx.lineWidth,
      });
    }),
    getCalls: () => ({
      fillRectCalls,
      strokeRectCalls,
      drawImageCalls,
    }),
  };

  if (withDrawImage) {
    ctx.drawImage = vi.fn((img, x, y, width, height) => {
      drawImageCalls.push({
        img,
        x,
        y,
        width,
        height,
        imageSmoothingEnabled: ctx.imageSmoothingEnabled,
        globalAlpha: ctx.globalAlpha,
      });
      if (throwOnDrawImage) {
        throw new Error('drawImage failed');
      }
    });
  }

  return ctx;
}

describe('Monster sprites (public/sprites and src/ui/sprites.js)', () => {
  describe('Sprite assets and MONSTER_SPRITE_PATHS', () => {
    it('verifies slime.png, ghost.png, skeleton.png, and LICENSE.txt exist and LICENSE.txt credits CC0 / Kenney', () => {
      for (const fileName of ['slime.png', 'ghost.png', 'skeleton.png', 'LICENSE.txt']) {
        expect(existsSync(resolve(SPRITES_DIR, fileName))).toBe(true);
      }

      const licenseText = readFileSync(resolve(SPRITES_DIR, 'LICENSE.txt'), 'utf8');
      expect(licenseText).toMatch(/CC0/i);
      expect(licenseText).toMatch(/Kenney/i);
    });

    it.each(['slime.png', 'ghost.png', 'skeleton.png'])(
      '%s starts with the PNG magic signature and has 16x16 IHDR dimensions',
      (fileName) => {
        const bytes = readFileSync(resolve(SPRITES_DIR, fileName));

        expect(bytes.length).toBeGreaterThanOrEqual(24);
        expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
        expect(bytes.readUInt32BE(8)).toBe(13);
        expect(bytes.toString('ascii', 12, 16)).toBe('IHDR');
        expect(bytes.readUInt32BE(16)).toBe(16);
        expect(bytes.readUInt32BE(20)).toBe(16);
      }
    );

    it("maps slime, ghost, and skeleton in MONSTER_SPRITE_PATHS to './sprites/*.png'", () => {
      expect(MONSTER_SPRITE_PATHS).toEqual({
        slime: './sprites/slime.png',
        ghost: './sprites/ghost.png',
        skeleton: './sprites/skeleton.png',
      });

      for (const monster of CONFIG.monsters) {
        const key = monster.name.toLowerCase();
        expect(MONSTER_SPRITE_PATHS[key]).toBe(`./sprites/${key}.png`);
      }
    });
  });

  describe('createSpriteBank', () => {
    it('safely degrades when Image is unavailable in Node or createImage is null', () => {
      expect(typeof globalThis.Image).toBe('undefined');

      for (const bank of [createSpriteBank(), createSpriteBank({ createImage: null })]) {
        expect(bank.getSprite('slime')).toBeNull();
        expect(bank.getSprite('ghost')).toBeNull();
        expect(bank.getSprite('skeleton')).toBeNull();
        expect(bank.isLoaded('slime')).toBe(false);
        expect(bank.isLoaded('ghost')).toBe(false);
        expect(bank.isLoaded('skeleton')).toBe(false);
        expect(() => bank.dispose()).not.toThrow();
      }
    });

    it('sets img.src URLs, becomes ready only after onload, and invokes onLoad with key and image', () => {
      const { createImage, images, findBySrcSuffix } = createMockImagesFactory();
      const onLoad = vi.fn();
      const bank = createSpriteBank({ createImage, onLoad });

      expect(createImage).toHaveBeenCalledTimes(3);
      expect(images.map((img) => img.src)).toEqual([
        './sprites/slime.png',
        './sprites/ghost.png',
        './sprites/skeleton.png',
      ]);

      // Nothing is ready before onload fires
      expect(bank.isLoaded('slime')).toBe(false);
      expect(bank.isLoaded('ghost')).toBe(false);
      expect(bank.isLoaded('skeleton')).toBe(false);
      expect(bank.getSprite('slime')).toBeNull();
      expect(onLoad).not.toHaveBeenCalled();

      const slimeImg = findBySrcSuffix('slime.png');
      slimeImg.onload();

      expect(onLoad).toHaveBeenCalledTimes(1);
      expect(onLoad).toHaveBeenCalledWith('slime', slimeImg);
      expect(bank.isLoaded('slime')).toBe(true);
      expect(bank.getSprite('slime')).toBe(slimeImg);
      expect(bank.isLoaded('ghost')).toBe(false);
      expect(bank.getSprite('ghost')).toBeNull();
    });

    it('ignores incomplete images and images with naturalWidth === 0', () => {
      const { createImage, findBySrcSuffix } = createMockImagesFactory();
      const onLoad = vi.fn();
      const bank = createSpriteBank({ createImage, onLoad });

      const slimeImg = findBySrcSuffix('slime.png');
      const ghostImg = findBySrcSuffix('ghost.png');

      slimeImg.complete = false;
      slimeImg.onload();
      expect(bank.isLoaded('slime')).toBe(false);
      expect(bank.getSprite('slime')).toBeNull();

      ghostImg.complete = true;
      ghostImg.naturalWidth = 0;
      ghostImg.onload();
      expect(bank.isLoaded('ghost')).toBe(false);
      expect(bank.getSprite('ghost')).toBeNull();

      expect(onLoad).not.toHaveBeenCalled();
    });

    it('handles onerror cleanly and marks failed images as unloaded', () => {
      const { createImage, findBySrcSuffix } = createMockImagesFactory();
      const onLoad = vi.fn();
      const bank = createSpriteBank({ createImage, onLoad });

      const slimeImg = findBySrcSuffix('slime.png');
      const ghostImg = findBySrcSuffix('ghost.png');

      expect(() => ghostImg.onerror()).not.toThrow();
      expect(bank.isLoaded('ghost')).toBe(false);
      expect(bank.getSprite('ghost')).toBeNull();

      slimeImg.onload();
      expect(bank.isLoaded('slime')).toBe(true);
      slimeImg.onerror();
      expect(bank.isLoaded('slime')).toBe(false);
      expect(bank.getSprite('slime')).toBeNull();
      expect(onLoad).toHaveBeenCalledTimes(1);
    });

    it('performs case-insensitive and trimmed lookups', () => {
      const { bank, slimeImg, ghostImg, skeletonImg } = createLoadedMockBank();

      expect(bank.isLoaded('Slime')).toBe(true);
      expect(bank.getSprite('Slime')).toBe(slimeImg);

      expect(bank.isLoaded('  GHOST  ')).toBe(true);
      expect(bank.getSprite('  GHOST  ')).toBe(ghostImg);

      expect(bank.isLoaded('Skeleton')).toBe(true);
      expect(bank.getSprite('Skeleton')).toBe(skeletonImg);

      expect(bank.isLoaded('')).toBe(false);
      expect(bank.getSprite('')).toBeNull();
      expect(bank.getSprite(null)).toBeNull();
      expect(bank.getSprite('dragon')).toBeNull();
    });

    it('dispose() detaches onload/onerror handlers and suppresses late onload callbacks', () => {
      const { createImage, images, findBySrcSuffix } = createMockImagesFactory();
      const onLoad = vi.fn();
      const bank = createSpriteBank({ createImage, onLoad });

      const ghostImg = findBySrcSuffix('ghost.png');
      const lateOnload = ghostImg.onload;
      expect(typeof lateOnload).toBe('function');

      bank.dispose();

      for (const img of images) {
        expect(img.onload).toBeNull();
        expect(img.onerror).toBeNull();
      }

      lateOnload();

      expect(onLoad).not.toHaveBeenCalled();
      expect(bank.isLoaded('ghost')).toBe(false);
      expect(bank.getSprite('ghost')).toBeNull();
    });
  });

  describe('drawMonsterSprite', () => {
    it('draws loaded sprite via drawImage with imageSmoothingEnabled = false and restores smoothing and globalAlpha', () => {
      const { bank, slimeImg } = createLoadedMockBank();
      const ctx = createMockSpriteContext({ withDrawImage: true });
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.75;

      drawMonsterSprite(ctx, bank, 'Slime', 10, 20, 56);

      const { fillRectCalls, strokeRectCalls, drawImageCalls } = ctx.getCalls();
      expect(fillRectCalls).toEqual([
        { x: 10, y: 20, width: 56, height: 56, fillStyle: '#1b1b1b', globalAlpha: 0.75 },
      ]);
      expect(strokeRectCalls).toEqual([
        { x: 10, y: 20, width: 56, height: 56, strokeStyle: '#333333', lineWidth: 1 },
      ]);
      expect(drawImageCalls).toEqual([
        {
          img: slimeImg,
          x: 16,
          y: 26,
          width: 44,
          height: 44,
          imageSmoothingEnabled: false,
          globalAlpha: 1,
        },
      ]);
      expect(ctx.imageSmoothingEnabled).toBe(true);
      expect(ctx.globalAlpha).toBe(0.75);
    });

    it('applies globalAlpha = 0.35 when dimmed: true and restores original globalAlpha and smoothing', () => {
      const { bank, ghostImg } = createLoadedMockBank();
      const ctx = createMockSpriteContext({ withDrawImage: true });
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.9;

      drawMonsterSprite(ctx, bank, 'Ghost', 64, 20, 56, {
        dimmed: true,
        borderColor: '#6ee7b7',
      });

      const { strokeRectCalls, drawImageCalls } = ctx.getCalls();
      expect(strokeRectCalls[0].strokeStyle).toBe('#6ee7b7');
      expect(drawImageCalls).toEqual([
        {
          img: ghostImg,
          x: 70,
          y: 26,
          width: 44,
          height: 44,
          imageSmoothingEnabled: false,
          globalAlpha: 0.35,
        },
      ]);
      expect(ctx.imageSmoothingEnabled).toBe(true);
      expect(ctx.globalAlpha).toBe(0.9);
    });

    it('restores imageSmoothingEnabled and globalAlpha even if ctx.drawImage throws', () => {
      const { bank } = createLoadedMockBank();
      const ctx = createMockSpriteContext({ withDrawImage: true, throwOnDrawImage: true });
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.8;

      expect(() =>
        drawMonsterSprite(ctx, bank, 'Skeleton', 0, 0, 48, { dimmed: true })
      ).toThrow('drawImage failed');

      expect(ctx.drawImage).toHaveBeenCalledTimes(1);
      expect(ctx.imageSmoothingEnabled).toBe(true);
      expect(ctx.globalAlpha).toBe(0.8);
    });

    it.each(['Slime', 'Ghost', 'Skeleton', 'Dragon', ''])(
      'draws a framed fallback silhouette via fillRect for %j when sprite is missing',
      (monsterName) => {
        const ctx = createMockSpriteContext({ withDrawImage: true });

        expect(() => drawMonsterSprite(ctx, null, monsterName, 12, 24, 56)).not.toThrow();

        expect(ctx.drawImage).not.toHaveBeenCalled();
        const { fillRectCalls, strokeRectCalls } = ctx.getCalls();
        expect(strokeRectCalls).toHaveLength(1);
        expect(fillRectCalls[0]).toMatchObject({ x: 12, y: 24, width: 56, height: 56 });
        expect(fillRectCalls.length).toBeGreaterThan(2);

        // Silhouette rects sit within the padded inner portrait bounds (18..62 x 30..74)
        for (const rect of fillRectCalls.slice(1)) {
          expect(rect.x).toBeGreaterThanOrEqual(18);
          expect(rect.y).toBeGreaterThanOrEqual(30);
          expect(rect.x + rect.width).toBeLessThanOrEqual(62);
          expect(rect.y + rect.height).toBeLessThanOrEqual(74);
        }
      }
    );

    it('falls back to framed fillRect silhouette when ctx.drawImage is absent and restores globalAlpha when dimmed', () => {
      const { bank } = createLoadedMockBank();
      const ctx = createMockSpriteContext({ withDrawImage: false });
      ctx.globalAlpha = 0.85;

      expect(() =>
        drawMonsterSprite(ctx, bank, 'Skeleton', 20, 30, 56, { dimmed: true })
      ).not.toThrow();

      const { fillRectCalls, strokeRectCalls } = ctx.getCalls();
      expect(strokeRectCalls).toHaveLength(1);
      expect(fillRectCalls[0].globalAlpha).toBe(0.85);
      expect(fillRectCalls.length).toBeGreaterThan(2);
      for (const rect of fillRectCalls.slice(1)) {
        expect(rect.globalAlpha).toBe(0.35);
      }
      expect(ctx.globalAlpha).toBe(0.85);
    });

    it('handles invalid context or non-positive sizes without throwing', () => {
      const { bank } = createLoadedMockBank();
      const ctx = createMockSpriteContext({ withDrawImage: true });

      expect(() => drawMonsterSprite(null, bank, 'Slime', 0, 0, 56)).not.toThrow();
      expect(() => drawMonsterSprite({}, bank, 'Slime', 0, 0, 56)).not.toThrow();
      expect(() => drawMonsterSprite(ctx, bank, 'Slime', 0, 0, 0)).not.toThrow();
      expect(() => drawMonsterSprite(ctx, bank, 'Slime', 0, 0, -16)).not.toThrow();
      expect(() => drawMonsterSprite(ctx, bank, 'Slime', 0, 0, Number.NaN)).not.toThrow();
      expect(ctx.fillRect).not.toHaveBeenCalled();
    });
  });
});
