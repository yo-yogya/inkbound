import { CONFIG } from '../config.js';

const DEFAULT_WIDTH = 800;
const DEFAULT_HEIGHT = 500;
const BACKGROUND_COLOR = '#141414';
const PANEL_COLOR = '#1b1b1b';
const BORDER_COLOR = '#333333';
const TRACK_COLOR = '#262626';
const TEXT_LIGHT = '#f0ece2';
const TEXT_MUTED = '#a8a29e';
const ERROR_COLOR = '#ff6b6b';
const MONSTER_HP_COLOR = '#e05a47';
const PLAYER_HP_COLOR = '#52b788';
const BLOCKED_COLOR = '#6ee7b7';
const INCOMING_COLOR = '#ff6b6b';

/**
 * Resolve a canvas dimension to a positive finite number or fallback.
 *
 * @param {number} value Candidate width or height.
 * @param {number} fallback Default value if candidate is invalid.
 * @returns {number} Positive finite dimension.
 */
function resolveDimension(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Clamp a ratio to the unit interval `[0, 1]`.
 *
 * @param {number} value Raw ratio value.
 * @returns {number} Clamped ratio in `[0, 1]`.
 */
function clampUnit(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

/**
 * Clear the canvas and paint the dark background.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {number} width Canvas width in pixels.
 * @param {number} height Canvas height in pixels.
 */
function clearBackground(ctx, width, height) {
  ctx.clearRect?.(0, 0, width, height);
  ctx.fillStyle = BACKGROUND_COLOR;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draw a simple horizontal progress bar with a background track and border.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {number} x Left coordinate in pixels.
 * @param {number} y Top coordinate in pixels.
 * @param {number} width Bar width in pixels.
 * @param {number} height Bar height in pixels.
 * @param {number} ratio Fill ratio in `[0, 1]`.
 * @param {string} fillColor CSS color string for the filled portion.
 */
function drawBar(ctx, x, y, width, height, ratio, fillColor) {
  const clamped = clampUnit(ratio);
  ctx.fillStyle = TRACK_COLOR;
  ctx.fillRect(x, y, width, height);

  const fillWidth = width * clamped;
  if (fillWidth > 0) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, y, fillWidth, height);
  }

  ctx.strokeStyle = BORDER_COLOR;
  ctx.lineWidth = 1;
  ctx.strokeRect?.(x, y, width, height);
}

/**
 * Render the centered phase outcome, pause timer, or active attack countdown.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object} state Current fight state.
 * @param {number} pad Horizontal padding in pixels.
 * @param {number} contentWidth Inner content width in pixels.
 * @param {number} width Canvas width in pixels.
 * @param {number} height Canvas height in pixels.
 */
function drawPhaseStatus(ctx, state, pad, contentWidth, width, height) {
  const panelTop = Math.round(height * 0.25);
  const panelHeight = Math.round(height * 0.28);
  const centerX = width / 2;
  const centerY = panelTop + panelHeight / 2;

  ctx.fillStyle = PANEL_COLOR;
  ctx.fillRect(pad, panelTop, contentWidth, panelHeight);
  ctx.strokeStyle = BORDER_COLOR;
  ctx.lineWidth = 1;
  ctx.strokeRect?.(pad, panelTop, contentWidth, panelHeight);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (state.phase === 'won') {
    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = BLOCKED_COLOR;
    ctx.fillText('YOU WIN', centerX, centerY);
    return;
  }

  if (state.phase === 'lost') {
    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = ERROR_COLOR;
    ctx.fillText('YOU LOST', centerX, centerY);
    return;
  }

  if (state.pauseMs > 0) {
    ctx.font = 'bold 24px monospace';
    ctx.fillStyle = TEXT_LIGHT;
    ctx.fillText(`Pause: ${(state.pauseMs / 1000).toFixed(1)}s`, centerX, centerY - 18);

    ctx.font = '16px monospace';
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText('Enter is paused — typing allowed', centerX, centerY + 18);
    return;
  }

  const remainingMs = state.attack?.remainingMs ?? 0;
  const totalMs = state.attack?.totalMs ?? 0;

  if (remainingMs > 0) {
    const blocked = Boolean(state.attack?.blocked);
    const statusText = blocked ? 'BLOCKED' : 'INCOMING ATTACK';
    const statusColor = blocked ? BLOCKED_COLOR : INCOMING_COLOR;
    const ratio = totalMs > 0 ? remainingMs / totalMs : 0;

    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = statusColor;
    ctx.fillText(statusText, centerX, panelTop + 30);

    ctx.font = '18px monospace';
    ctx.fillStyle = TEXT_LIGHT;
    ctx.fillText(
      `Attack: ${(remainingMs / 1000).toFixed(1)}s / ${(totalMs / 1000).toFixed(1)}s`,
      centerX,
      panelTop + 66
    );

    const barInset = Math.round(contentWidth * 0.08);
    drawBar(
      ctx,
      pad + barInset,
      panelTop + 92,
      contentWidth - barInset * 2,
      18,
      ratio,
      statusColor
    );
  }
}

/**
 * Render a centered status or error message on the canvas.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {string} message Status or error text to display.
 * @param {number} [width=800] Canvas width in pixels.
 * @param {number} [height=500] Canvas height in pixels.
 * @param {boolean} [isError=false] When true, renders the message in error coral/red.
 */
export function renderStatus(ctx, message, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT, isError = false) {
  if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.fillText !== 'function') {
    return;
  }

  const w = resolveDimension(width, DEFAULT_WIDTH);
  const h = resolveDimension(height, DEFAULT_HEIGHT);

  clearBackground(ctx, w, h);

  ctx.font = '20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isError ? ERROR_COLOR : TEXT_LIGHT;
  ctx.fillText(String(message ?? ''), w / 2, h / 2);
}

/**
 * Render the minimal Phase 1 fight screen: monster name and HP bar,
 * player HP bar, phase or attack countdown, typed input, and rejection notice.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object} state Current fight state.
 * @param {number} [width=800] Canvas width in pixels.
 * @param {number} [height=500] Canvas height in pixels.
 */
export function renderFight(ctx, state, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT) {
  if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.fillText !== 'function') {
    return;
  }

  if (!state) {
    renderStatus(ctx, 'No active fight', width, height, true);
    return;
  }

  const w = resolveDimension(width, DEFAULT_WIDTH);
  const h = resolveDimension(height, DEFAULT_HEIGHT);
  const pad = Math.round(w * 0.08);
  const contentWidth = w - pad * 2;

  clearBackground(ctx, w, h);

  // Monster header and HP bar
  const monsterName = state.monster?.name ?? 'Monster';
  const monsterHp = state.monster?.hp ?? 0;
  const monsterMaxHp = state.monster?.maxHp ?? monsterHp;
  const monsterRatio = monsterMaxHp > 0 ? monsterHp / monsterMaxHp : 0;

  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(String(monsterName), pad, Math.round(h * 0.1));

  ctx.font = '18px monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Monster HP: ${monsterHp} / ${monsterMaxHp}`, w - pad, Math.round(h * 0.1));

  drawBar(ctx, pad, Math.round(h * 0.145), contentWidth, 20, monsterRatio, MONSTER_HP_COLOR);

  // Center countdown / phase status
  drawPhaseStatus(ctx, state, pad, contentWidth, w, h);

  // Player HP and bar
  const playerHp = state.hp ?? 0;
  const playerMaxHp = CONFIG.fight.playerMaxHp;
  const playerRatio = playerMaxHp > 0 ? playerHp / playerMaxHp : 0;

  ctx.font = '18px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Player HP: ${playerHp} / ${playerMaxHp}`, pad, Math.round(h * 0.62));

  drawBar(ctx, pad, Math.round(h * 0.665), contentWidth, 20, playerRatio, PLAYER_HP_COLOR);

  // Current input prompt
  const inputBoxY = Math.round(h * 0.76);
  const inputBoxH = 44;
  ctx.fillStyle = PANEL_COLOR;
  ctx.fillRect(pad, inputBoxY, contentWidth, inputBoxH);
  ctx.strokeStyle = BORDER_COLOR;
  ctx.lineWidth = 1;
  ctx.strokeRect?.(pad, inputBoxY, contentWidth, inputBoxH);

  const inputValue = typeof state.input === 'string' ? state.input : '';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Input: ${inputValue}_`, pad + 16, inputBoxY + inputBoxH / 2);

  // Optional word rejection reason
  if (state.rejection) {
    ctx.font = '17px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = ERROR_COLOR;
    ctx.fillText(`Rejected: ${state.rejection}`, pad, Math.round(h * 0.91));
  }
}
