const FRAME_FILL_COLOR = '#1b1b1b';
const FRAME_BORDER_COLOR = '#333333';
const DIMMED_ALPHA = 0.35;
const GRID_SIZE = 12;

export const MONSTER_SPRITE_PATHS = {
  slime: './sprites/slime.png',
  ghost: './sprites/ghost.png',
  skeleton: './sprites/skeleton.png',
};

const SLIME_DEFAULT_COLOR = '#8fb996';
const SLIME_HIGHLIGHT_COLOR = '#d8e2dc';
const GHOST_DEFAULT_COLOR = '#dcd8ce';
const GHOST_WISP_COLOR = '#a8a29e';
const SKELETON_DEFAULT_COLOR = '#e7e2d8';
const SKELETON_ACCENT_COLOR = '#a8a29e';

const FALLBACK_SILHOUETTES = {
  slime: {
    color: SLIME_DEFAULT_COLOR,
    rects: [
      [4, 2, 4, 1],
      [3, 3, 6, 1],
      [4, 3, 2, 1, SLIME_HIGHLIGHT_COLOR],
      [2, 4, 8, 1],
      [2, 5, 2, 1],
      [5, 5, 2, 1],
      [8, 5, 2, 1],
      [2, 6, 8, 1],
      [1, 7, 4, 1],
      [7, 7, 4, 1],
      [0, 8, 12, 1],
      [1, 9, 10, 1],
      [3, 10, 6, 1],
    ],
  },
  ghost: {
    color: GHOST_DEFAULT_COLOR,
    rects: [
      [4, 1, 4, 1],
      [3, 2, 6, 1],
      [3, 3, 1, 1],
      [5, 3, 2, 1],
      [8, 3, 1, 1],
      [3, 4, 6, 1],
      [3, 5, 2, 1],
      [7, 5, 2, 1],
      [1, 6, 10, 1],
      [1, 7, 2, 2],
      [4, 7, 4, 2],
      [9, 7, 2, 2],
      [1, 9, 1, 1],
      [4, 9, 4, 1],
      [10, 9, 1, 1],
      [5, 10, 3, 1, GHOST_WISP_COLOR],
      [6, 11, 2, 1, GHOST_WISP_COLOR],
    ],
  },
  skeleton: {
    color: SKELETON_DEFAULT_COLOR,
    rects: [
      [4, 0, 4, 1],
      [3, 1, 6, 1],
      [3, 2, 1, 1],
      [5, 2, 2, 1],
      [8, 2, 1, 1],
      [4, 3, 4, 1],
      [1, 5, 10, 1],
      [5, 5, 2, 5],
      [1, 6, 1, 3, SKELETON_ACCENT_COLOR],
      [10, 6, 1, 3, SKELETON_ACCENT_COLOR],
      [3, 6, 6, 1, SKELETON_ACCENT_COLOR],
      [3, 8, 6, 1, SKELETON_ACCENT_COLOR],
      [1, 9, 2, 1],
      [9, 9, 2, 1],
      [3, 10, 2, 2],
      [7, 10, 2, 2],
    ],
  },
};

const UNKNOWN_SILHOUETTE = {
  color: '#a8a29e',
  rects: [
    [4, 2, 4, 2],
    [3, 4, 6, 4],
    [4, 8, 4, 2],
  ],
};

function normalizeKey(name) {
  return String(name ?? '').trim().toLowerCase();
}

function isEntryReady(entry) {
  if (!entry || !entry.ready || entry.failed || !entry.img) {
    return false;
  }
  const { img } = entry;
  if (img.complete === false) {
    return false;
  }
  if (img.naturalWidth !== undefined && !(img.naturalWidth > 0)) {
    return false;
  }
  return true;
}

function drawFallbackSilhouette(ctx, monsterName, innerX, innerY, innerSize) {
  const key = normalizeKey(monsterName);
  const spec = FALLBACK_SILHOUETTES[key] ?? UNKNOWN_SILHOUETTE;

  for (const [gx, gy, gw, gh, rectColor = spec.color] of spec.rects) {
    const px = Math.round(innerX + (gx * innerSize) / GRID_SIZE);
    const py = Math.round(innerY + (gy * innerSize) / GRID_SIZE);
    const px2 = Math.round(innerX + ((gx + gw) * innerSize) / GRID_SIZE);
    const py2 = Math.round(innerY + ((gy + gh) * innerSize) / GRID_SIZE);
    ctx.fillStyle = rectColor;
    ctx.fillRect(px, py, Math.max(1, px2 - px), Math.max(1, py2 - py));
  }
}

export function createSpriteBank(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const {
    paths = MONSTER_SPRITE_PATHS,
    createImage = typeof Image === 'function' ? () => new Image() : null,
    onLoad = null,
  } = opts;

  const entries = new Map();
  let disposed = false;

  if (typeof createImage === 'function' && paths && typeof paths === 'object') {
    for (const [rawKey, url] of Object.entries(paths)) {
      const key = normalizeKey(rawKey);
      if (!key || typeof url !== 'string' || url.length === 0) {
        continue;
      }

      const img = createImage();
      if (!img || typeof img !== 'object') {
        continue;
      }

      const entry = { img, ready: false, failed: false };
      entries.set(key, entry);

      img.onload = () => {
        if (disposed) {
          return;
        }
        entry.ready = true;
        entry.failed = false;
        if (typeof onLoad === 'function' && isEntryReady(entry)) {
          onLoad(rawKey, img);
        }
      };

      img.onerror = () => {
        entry.failed = true;
        entry.ready = false;
      };

      img.src = url;
    }
  }

  function getSprite(name) {
    const key = normalizeKey(name);
    if (!key) {
      return null;
    }
    const entry = entries.get(key);
    return isEntryReady(entry) ? entry.img : null;
  }

  function isLoaded(name) {
    return getSprite(name) !== null;
  }

  function dispose() {
    disposed = true;
    for (const entry of entries.values()) {
      if (entry.img && typeof entry.img === 'object') {
        entry.img.onload = null;
        entry.img.onerror = null;
      }
    }
  }

  return {
    getSprite,
    isLoaded,
    dispose,
  };
}

export function drawMonsterSprite(ctx, spriteBank, monsterName, x, y, size, options = {}) {
  if (
    !ctx ||
    typeof ctx.fillRect !== 'function' ||
    typeof size !== 'number' ||
    !Number.isFinite(size) ||
    size <= 0
  ) {
    return;
  }

  const opts = options && typeof options === 'object' ? options : {};
  const borderColor = opts.borderColor ?? FRAME_BORDER_COLOR;
  const dimmed = Boolean(opts.dimmed);

  ctx.fillStyle = FRAME_FILL_COLOR;
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.strokeRect?.(x, y, size, size);

  const pad = Math.max(4, Math.round(size * 0.1));
  const inner = Math.max(1, size - pad * 2);
  const innerX = x + pad;
  const innerY = y + pad;
  const img = spriteBank?.getSprite?.(monsterName) ?? null;

  if (img && typeof ctx.drawImage === 'function') {
    const prevSmoothing = ctx.imageSmoothingEnabled;
    const prevAlpha = ctx.globalAlpha;
    try {
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = dimmed ? DIMMED_ALPHA : 1;
      ctx.drawImage(img, innerX, innerY, inner, inner);
    } finally {
      ctx.imageSmoothingEnabled = prevSmoothing;
      ctx.globalAlpha = prevAlpha;
    }
    return;
  }

  const prevAlpha = ctx.globalAlpha;
  try {
    ctx.globalAlpha = dimmed ? DIMMED_ALPHA : 1;
    drawFallbackSilhouette(ctx, monsterName, innerX, innerY, inner);
  } finally {
    ctx.globalAlpha = prevAlpha;
  }
}
