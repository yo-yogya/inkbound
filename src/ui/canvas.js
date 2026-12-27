import { CONFIG } from '../config.js';
import { getComboMultiplier } from '../core/fight.js';
import { isCracked, isBroken, countBroken } from '../core/keys.js';
import { getIntroData } from '../core/run.js';
import { drawMonsterSprite } from './sprites.js';

const DEFAULT_WIDTH = 800;
const DEFAULT_HEIGHT = 600;
const BACKGROUND_COLOR = '#141414';
const PANEL_COLOR = '#1b1b1b';
const KEYCAP_COLOR = '#242424';
const KEYCAP_CRACKED_COLOR = '#2b2419';
const KEYCAP_BROKEN_COLOR = '#171214';
const BORDER_COLOR = '#333333';
const KEY_BORDER_COLOR = '#44403c';
const TRACK_COLOR = '#262626';
const TEXT_LIGHT = '#f0ece2';
const TEXT_MUTED = '#a8a29e';
const TEXT_FAINT = '#44403c';
const ERROR_COLOR = '#ff6b6b';
const MONSTER_HP_COLOR = '#e05a47';
const PLAYER_HP_COLOR = '#52b788';
const BLOCKED_COLOR = '#6ee7b7';
const INCOMING_COLOR = '#ff6b6b';
const CRACKED_COLOR = '#f59e0b';
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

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
 * Estimate or measure text width safely for both real and minimal mock 2D contexts.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {string} text Text string to measure.
 * @param {number} fontSizePx Nominal monospace font size in pixels.
 * @returns {number} Measured or estimated width in pixels.
 */
function measureTextWidth(ctx, text, fontSizePx) {
  if (!text) {
    return 0;
  }
  if (typeof ctx.measureText === 'function') {
    const measured = ctx.measureText(text)?.width;
    if (typeof measured === 'number' && Number.isFinite(measured)) {
      return measured;
    }
  }
  return text.length * fontSizePx * 0.6;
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
 * Draw a filled and bordered panel rectangle.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {number} x Left coordinate.
 * @param {number} y Top coordinate.
 * @param {number} width Panel width.
 * @param {number} height Panel height.
 * @param {string} [fillColor=PANEL_COLOR] Background fill color.
 * @param {string} [borderColor=BORDER_COLOR] Border stroke color.
 * @param {number} [lineWidth=1] Border line width.
 */
function drawPanel(
  ctx,
  x,
  y,
  width,
  height,
  fillColor = PANEL_COLOR,
  borderColor = BORDER_COLOR,
  lineWidth = 1
) {
  ctx.fillStyle = fillColor;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect?.(x, y, width, height);
}

/**
 * Draw a straight line segment when path methods exist on the rendering context.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {number} x1 Start X coordinate.
 * @param {number} y1 Start Y coordinate.
 * @param {number} x2 End X coordinate.
 * @param {number} y2 End Y coordinate.
 * @param {string} color Stroke color.
 * @param {number} [lineWidth=2] Stroke thickness.
 */
function drawLine(ctx, x1, y1, x2, y2, color, lineWidth = 2) {
  if (
    typeof ctx.beginPath !== 'function' ||
    typeof ctx.moveTo !== 'function' ||
    typeof ctx.lineTo !== 'function' ||
    typeof ctx.stroke !== 'function'
  ) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/**
 * Draw a horizontal progress bar with a background track and border.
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
 * Format the broken-keys summary footer string.
 *
 * @param {Record<string, object> | null | undefined} keys Key state map.
 * @returns {{ text: string, total: number, vowels: number }} Summary label and counts.
 */
function formatBrokenSummary(keys) {
  const { total, vowels } = countBroken(keys);
  return {
    text: `Broken keys: ${total}/${CONFIG.wear.maxBrokenKeys} (vowels: ${vowels}/${CONFIG.wear.maxBrokenVowels})`,
    total,
    vowels,
  };
}

/**
 * Render the title/menu screen.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {number} width Canvas width in pixels.
 * @param {number} height Canvas height in pixels.
 * @param {object | null} [spriteBank=null] Optional monster sprite bank.
 */
function drawMenuScreen(ctx, width, height, spriteBank = null) {
  const centerX = width / 2;
  const pad = Math.round(width * 0.09);
  const cardWidth = width - pad * 2;
  const roster = CONFIG.monsters
    .map((m, idx) => `${idx + 1}. ${m.name} (${m.hp} HP)`)
    .join('  •  ');

  drawPanel(ctx, 24, 24, width - 48, height - 48, BACKGROUND_COLOR, BORDER_COLOR, 1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 52px monospace';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText('INKBOUND', centerX, Math.round(height * 0.16));

  ctx.font = '19px monospace';
  ctx.fillStyle = CRACKED_COLOR;
  ctx.fillText('Your keyboard is your health bar.', centerX, Math.round(height * 0.255));

  drawPanel(ctx, pad, Math.round(height * 0.33), cardWidth, Math.round(height * 0.39));

  ctx.font = 'bold 14px monospace';
  ctx.fillStyle = TEXT_MUTED;
  ctx.fillText('ADVERSARIES', centerX, Math.round(height * 0.375));

  const spriteSize = 36;
  const spriteGap = 36;
  const spriteCount = CONFIG.monsters.length;
  const totalSpritesWidth = spriteCount * spriteSize + Math.max(0, spriteCount - 1) * spriteGap;
  const spriteStartX = Math.round(centerX - totalSpritesWidth / 2);
  const spriteY = Math.round(height * 0.415);

  for (let i = 0; i < spriteCount; i += 1) {
    const spriteX = spriteStartX + i * (spriteSize + spriteGap);
    drawMonsterSprite(ctx, spriteBank, CONFIG.monsters[i].name, spriteX, spriteY, spriteSize);
  }

  ctx.font = '15px monospace';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(roster, centerX, Math.round(height * 0.525));

  ctx.font = '13px monospace';
  ctx.fillStyle = TEXT_MUTED;
  ctx.fillText(
    'Type 3+ letter words before an attack finishes to block and strike.',
    centerX,
    Math.round(height * 0.595)
  );
  ctx.fillText(
    'Chain last-to-first letters for combo damage — keys wear down and jam.',
    centerX,
    Math.round(height * 0.65)
  );

  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = BLOCKED_COLOR;
  ctx.fillText('Press Enter or Click to Begin', centerX, Math.round(height * 0.83));
}

/**
 * Render the pre-fight monster intro screen (tutorial for Monster 1, adapted traits for 2 & 3).
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object} state Current run state.
 * @param {number} width Canvas width in pixels.
 * @param {number} height Canvas height in pixels.
 * @param {object | null} [spriteBank=null] Optional monster sprite bank.
 */
function drawIntroScreen(ctx, state, width, height, spriteBank = null) {
  const intro = getIntroData(state);
  const monster = intro.monster ?? state.monster ?? CONFIG.monsters[0];
  const monsterName = monster?.name ?? 'Monster';
  const monsterHp = monster?.maxHp ?? monster?.hp ?? 0;
  const charMs = Math.round(monster?.charMs ?? 0);
  const centerX = width / 2;
  const pad = Math.round(width * 0.06);
  const cardWidth = width - pad * 2;
  const portraitSize = 68;

  drawMonsterSprite(
    ctx,
    spriteBank,
    monsterName,
    Math.round(centerX - portraitSize / 2),
    20,
    portraitSize
  );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 28px monospace';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(
    `Monster ${intro.monsterIndex + 1} of ${intro.totalMonsters}: ${monsterName}`,
    centerX,
    112
  );

  ctx.font = '17px monospace';
  ctx.fillStyle = MONSTER_HP_COLOR;
  ctx.fillText(`HP: ${monsterHp}  |  Speed: ${charMs} ms/char`, centerX, 142);

  if (intro.flavour) {
    ctx.font = '15px monospace';
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText(intro.flavour, centerX, 172);
  }

  drawPanel(ctx, pad, 200, cardWidth, 242);

  if (!intro.isAdapted) {
    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = CRACKED_COLOR;
    ctx.fillText('HOW TO DUEL', centerX, 232);

    ctx.font = '13px monospace';
    ctx.fillStyle = TEXT_LIGHT;
    const lines = Array.isArray(intro.tutorial) ? intro.tutorial : [];
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], centerX, 282 + i * 46);
    }
  } else {
    const armourValue = monster?.armour ? String(monster.armour).toUpperCase() : 'None';
    const targetsList = Array.isArray(monster?.targets) ? monster.targets : [];
    const targetsValue =
      targetsList.length > 0 ? targetsList.map((ch) => String(ch).toUpperCase()).join(', ') : 'None';

    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = MONSTER_HP_COLOR;
    ctx.fillText('ADAPTED TRAITS — IT LEARNED FROM YOU', centerX, 230);

    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = monster?.armour ? CRACKED_COLOR : TEXT_MUTED;
    ctx.fillText(`Armour: ${armourValue}`, centerX, 272);

    ctx.font = '13px monospace';
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText(
      monster?.armour
        ? 'Words containing this letter deal half damage (rounded up).'
        : 'No unbroken letter stood out.',
      centerX,
      295
    );

    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = TEXT_LIGHT;
    ctx.fillText(`Speed: ${charMs} ms/char`, centerX, 334);

    ctx.font = '13px monospace';
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText('Adapted to your average keypress pace.', centerX, 357);

    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = targetsList.length > 0 ? ERROR_COLOR : TEXT_MUTED;
    ctx.fillText(`Targets: ${targetsValue}`, centerX, 396);

    ctx.font = '13px monospace';
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText(
      targetsList.length > 0
        ? `Unblocked attacks add +${CONFIG.adapt.targetWear} wear to these slowest keys.`
        : 'No timed slow keys recorded yet.',
      centerX,
      419
    );
  }

  const broken = formatBrokenSummary(state.keys);
  ctx.font = '14px monospace';
  ctx.fillStyle = broken.total >= CONFIG.wear.maxBrokenKeys ? ERROR_COLOR : TEXT_MUTED;
  ctx.fillText(broken.text, centerX, 472);

  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = BLOCKED_COLOR;
  ctx.fillText('Press Enter or Click to Fight', centerX, Math.round(height * 0.89));
}

/**
 * Render the victory or defeat end-of-run summary screen.
 * Intentionally omits live input and word rejection UI.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object} state Final won or lost state.
 * @param {number} width Canvas width in pixels.
 * @param {number} height Canvas height in pixels.
 * @param {object | null} [spriteBank=null] Optional monster sprite bank.
 */
function drawOutcomeScreen(ctx, state, width, height, spriteBank = null) {
  const pad = Math.round(width * 0.08);
  const contentWidth = width - pad * 2;
  const centerX = width / 2;
  const portraitSize = 56;
  const headerX = pad + 68;
  const headerWidth = contentWidth - 68;

  const monsterName = state.monster?.name ?? 'Monster';
  const monsterIndex = typeof state.monsterIndex === 'number' ? state.monsterIndex : 0;
  const totalMonsters =
    typeof state.totalMonsters === 'number' ? state.totalMonsters : CONFIG.monsters.length;
  const monsterHp = state.monster?.hp ?? 0;
  const monsterMaxHp = state.monster?.maxHp ?? monsterHp;
  const monsterRatio = monsterMaxHp > 0 ? monsterHp / monsterMaxHp : 0;

  const playerHp = state.hp ?? 0;
  const playerMaxHp = CONFIG.fight.playerMaxHp;
  const playerRatio = playerMaxHp > 0 ? playerHp / playerMaxHp : 0;
  const isWin = state.phase === 'won';

  drawMonsterSprite(ctx, spriteBank, monsterName, pad, 20, portraitSize, { dimmed: isWin });

  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`${monsterName} (${monsterIndex + 1}/${totalMonsters})`, headerX, 36);

  ctx.font = '17px monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Monster HP: ${monsterHp} / ${monsterMaxHp}`, width - pad, 36);

  drawBar(ctx, headerX, 56, headerWidth, 18, monsterRatio, MONSTER_HP_COLOR);

  drawPanel(
    ctx,
    pad,
    120,
    contentWidth,
    220,
    PANEL_COLOR,
    isWin ? BLOCKED_COLOR : ERROR_COLOR,
    1
  );

  ctx.textAlign = 'center';
  ctx.font = 'bold 40px monospace';
  ctx.fillStyle = isWin ? BLOCKED_COLOR : ERROR_COLOR;
  ctx.fillText(isWin ? 'YOU WIN' : 'YOU LOST', centerX, 184);

  ctx.font = '19px monospace';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(
    isWin ? 'All 3 monsters defeated!' : `Defeated by ${monsterName}`,
    centerX,
    236
  );

  const broken = formatBrokenSummary(state.keys);
  ctx.font = '15px monospace';
  ctx.fillStyle = TEXT_MUTED;
  ctx.fillText(broken.text, centerX, 294);

  ctx.font = '17px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Player HP: ${playerHp} / ${playerMaxHp}`, pad, 384);

  drawBar(ctx, pad, 404, contentWidth, 18, playerRatio, PLAYER_HP_COLOR);

  ctx.textAlign = 'center';
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = isWin ? BLOCKED_COLOR : TEXT_LIGHT;
  ctx.fillText('Press Enter or Click to Play Again', centerX, Math.round(height * 0.85));
}

/**
 * Draw a compact labeled trait badge and return its rendered width.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {number} x Left coordinate.
 * @param {number} y Top coordinate.
 * @param {string} label Badge label text.
 * @param {string} fillColor Badge background color.
 * @param {string} accentColor Border and text color.
 * @returns {number} Rendered badge width in pixels.
 */
function drawBadge(ctx, x, y, label, fillColor, accentColor) {
  const width = Math.max(108, Math.ceil(measureTextWidth(ctx, label, 13)) + 20);
  drawPanel(ctx, x, y, width, 22, fillColor, accentColor, 1);
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentColor;
  ctx.fillText(label, x + 10, y + 11);
  return width;
}

/**
 * Draw the monster attack panel (pause notice or letter-by-letter attack line).
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object} state Current fight state.
 * @param {number} pad Horizontal margin in pixels.
 * @param {number} contentWidth Inner panel width in pixels.
 * @param {number} width Canvas width in pixels.
 */
function drawAttackPanel(ctx, state, pad, contentWidth, width) {
  const panelTop = 94;
  const panelHeight = 122;
  const centerX = width / 2;

  drawPanel(ctx, pad, panelTop, contentWidth, panelHeight);

  if (state.pauseMs > 0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 24px monospace';
    ctx.fillStyle = TEXT_LIGHT;
    ctx.fillText(`Pause: ${(state.pauseMs / 1000).toFixed(1)}s`, centerX, panelTop + 44);

    ctx.font = '15px monospace';
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText('Enter is paused — typing allowed', centerX, panelTop + 82);
    return;
  }

  const remainingMs = state.attack?.remainingMs ?? 0;
  const totalMs = state.attack?.totalMs ?? 0;
  if (remainingMs <= 0) {
    return;
  }

  const blocked = Boolean(state.attack?.blocked);
  const statusText = blocked ? 'BLOCKED' : 'INCOMING ATTACK';
  const statusColor = blocked ? BLOCKED_COLOR : INCOMING_COLOR;
  const ratio = totalMs > 0 ? remainingMs / totalMs : 0;

  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = statusColor;
  ctx.fillText(statusText, pad + 24, panelTop + 24);

  ctx.font = '16px monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(
    `Attack: ${(remainingMs / 1000).toFixed(1)}s / ${(totalMs / 1000).toFixed(1)}s`,
    width - pad - 24,
    panelTop + 24
  );

  drawBar(ctx, pad + 24, panelTop + 44, contentWidth - 48, 14, ratio, statusColor);

  const fullText = typeof state.attack?.text === 'string' ? state.attack.text : '';
  if (fullText.length === 0) {
    return;
  }

  const rawShown = typeof state.attack?.shown === 'number' ? state.attack.shown : 0;
  const shown = Math.max(0, Math.min(fullText.length, Math.floor(rawShown)));
  const revealed = fullText.slice(0, shown);
  const unrevealedCount = fullText.length - shown;

  ctx.font = '16px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const fullW = measureTextWidth(ctx, fullText, 16);
  const revealedW = measureTextWidth(ctx, revealed, 16);
  const lineX = Math.max(pad + 24, Math.round((width - fullW) / 2));
  const lineY = panelTop + 88;

  if (revealed.length > 0) {
    ctx.fillStyle = blocked ? BLOCKED_COLOR : TEXT_LIGHT;
    ctx.fillText(revealed, lineX, lineY);
  }

  if (unrevealedCount > 0) {
    ctx.fillStyle = TEXT_FAINT;
    ctx.fillText('·'.repeat(unrevealedCount), lineX + revealedW, lineY);

    ctx.fillStyle = blocked ? BLOCKED_COLOR : CRACKED_COLOR;
    ctx.fillRect(Math.round(lineX + revealedW), lineY - 10, 2, 20);
  }
}

/**
 * Draw a single typewriter keycap with wear fill bar, cracked fracture, or broken jam X.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {string} letter Lowercase letter `'a'`..`'z'`.
 * @param {object | undefined} key Key state entry from `state.keys`.
 * @param {number} x Keycap left coordinate.
 * @param {number} y Keycap top coordinate.
 * @param {number} keyW Keycap width.
 * @param {number} keyH Keycap height.
 */
function drawKeycap(ctx, letter, key, x, y, keyW, keyH) {
  const broken = isBroken(key);
  const cracked = !broken && isCracked(key);
  const defaultDurability = CONFIG.wear.vowels.includes(letter)
    ? CONFIG.wear.vowelDurability
    : CONFIG.wear.consonantDurability;
  const durability = key?.durability > 0 ? key.durability : defaultDurability;
  const wear = typeof key?.wear === 'number' && Number.isFinite(key.wear) ? key.wear : 0;
  const wearRatio = clampUnit(wear / durability);

  let capFill = KEYCAP_COLOR;
  let capBorder = KEY_BORDER_COLOR;
  let borderWidth = 1;
  let letterColor = TEXT_LIGHT;
  let barColor = '#78716c';

  if (broken) {
    capFill = KEYCAP_BROKEN_COLOR;
    capBorder = ERROR_COLOR;
    borderWidth = 2;
    letterColor = '#57534e';
    barColor = ERROR_COLOR;
  } else if (cracked) {
    capFill = KEYCAP_CRACKED_COLOR;
    capBorder = CRACKED_COLOR;
    borderWidth = 2;
    letterColor = '#fbbf24';
    barColor = CRACKED_COLOR;
  }

  drawPanel(ctx, x, y, keyW, keyH, capFill, capBorder, borderWidth);

  ctx.font = 'bold 17px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = letterColor;
  ctx.fillText(letter.toUpperCase(), x + keyW / 2, y + 19);

  // Wear fill bar along bottom of keycap
  drawBar(ctx, x + 6, y + keyH - 11, keyW - 12, 5, wearRatio, barColor);

  if (cracked) {
    drawLine(ctx, x + 7, y + 5, x + 17, y + 13, CRACKED_COLOR, 1.5);
    drawLine(ctx, x + 17, y + 13, x + 13, y + 22, CRACKED_COLOR, 1.5);
  } else if (broken) {
    drawLine(ctx, x + 9, y + 7, x + keyW - 9, y + keyH - 14, ERROR_COLOR, 2);
    drawLine(ctx, x + keyW - 9, y + 7, x + 9, y + keyH - 14, ERROR_COLOR, 2);
  }
}

/**
 * Draw the 3-row QWERTY keyboard wear monitor and broken-keys summary footer.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {Record<string, object> | undefined} keys Key state map.
 * @param {number} width Canvas width in pixels.
 * @param {number} startY Top Y coordinate for Row 0.
 */
function drawKeyboard(ctx, keys, width, startY) {
  const keyW = 58;
  const keyH = 48;
  const keyGap = 8;
  const rowGap = 8;

  for (let rowIdx = 0; rowIdx < KEYBOARD_ROWS.length; rowIdx += 1) {
    const row = KEYBOARD_ROWS[rowIdx];
    const rowWidth = row.length * keyW + (row.length - 1) * keyGap;
    const startX = Math.round((width - rowWidth) / 2);
    const y = startY + rowIdx * (keyH + rowGap);

    for (let colIdx = 0; colIdx < row.length; colIdx += 1) {
      const letter = row[colIdx];
      const x = startX + colIdx * (keyW + keyGap);
      drawKeycap(ctx, letter, keys?.[letter], x, y, keyW, keyH);
    }
  }

  const broken = formatBrokenSummary(keys);
  ctx.font = '14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = broken.total >= CONFIG.wear.maxBrokenKeys ? ERROR_COLOR : TEXT_MUTED;
  ctx.fillText(broken.text, width / 2, startY + 190);
}

/**
 * Render the active fight screen (monster header, attack line, player & combo row,
 * input box, and 3-row QWERTY wear display).
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object} state Active fight state.
 * @param {number} width Canvas width in pixels.
 * @param {number} height Canvas height in pixels.
 * @param {object | null} [spriteBank=null] Optional monster sprite bank.
 */
function drawFightScreen(ctx, state, width, height, spriteBank = null) {
  const pad = Math.round(width * 0.06);
  const contentWidth = width - pad * 2;
  const portraitSize = 56;
  const headerX = pad + 68;
  const headerWidth = contentWidth - 68;

  const monsterName = state.monster?.name ?? 'Monster';
  const monsterIndex = typeof state.monsterIndex === 'number' ? state.monsterIndex : 0;
  const totalMonsters =
    typeof state.totalMonsters === 'number' ? state.totalMonsters : CONFIG.monsters.length;
  const monsterHp = state.monster?.hp ?? 0;
  const monsterMaxHp = state.monster?.maxHp ?? monsterHp;
  const monsterRatio = monsterMaxHp > 0 ? monsterHp / monsterMaxHp : 0;

  // Active monster adaptation badges and portrait border cues
  const armourLetter = state.monster?.armour ? String(state.monster.armour).toUpperCase() : null;
  const targets = Array.isArray(state.monster?.targets) ? state.monster.targets : [];
  const attackActive = !(state.pauseMs > 0) && (state.attack?.remainingMs ?? 0) > 0;
  let portraitBorder = BORDER_COLOR;
  if (attackActive) {
    portraitBorder = state.attack?.blocked ? BLOCKED_COLOR : INCOMING_COLOR;
  } else if (armourLetter || targets.length > 0) {
    portraitBorder = CRACKED_COLOR;
  }

  drawMonsterSprite(ctx, spriteBank, monsterName, pad, 18, portraitSize, {
    borderColor: portraitBorder,
  });

  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`${monsterName} (${monsterIndex + 1}/${totalMonsters})`, headerX, 28);

  ctx.font = '16px monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Monster HP: ${monsterHp} / ${monsterMaxHp}`, width - pad, 28);

  drawBar(ctx, headerX, 44, headerWidth, 16, monsterRatio, MONSTER_HP_COLOR);

  let badgeX = headerX;

  if (armourLetter) {
    badgeX += drawBadge(ctx, badgeX, 65, `Armour: ${armourLetter}`, '#281f14', CRACKED_COLOR) + 12;
  }

  if (targets.length > 0) {
    const targetsText = `Targets: ${targets.map((ch) => String(ch).toUpperCase()).join(', ')}`;
    drawBadge(ctx, badgeX, 65, targetsText, '#2a1718', ERROR_COLOR);
  }

  // Attack countdown / pause status
  drawAttackPanel(ctx, state, pad, contentWidth, width);

  // Player HP and combo row
  const playerHp = state.hp ?? 0;
  const playerMaxHp = CONFIG.fight.playerMaxHp;
  const playerRatio = playerMaxHp > 0 ? playerHp / playerMaxHp : 0;
  const hpBarWidth = Math.round(contentWidth * 0.46);

  ctx.font = '16px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Player HP: ${playerHp} / ${playerMaxHp}`, pad, 240);

  drawBar(ctx, pad, 256, hpBarWidth, 16, playerRatio, PLAYER_HP_COLOR);

  const comboX = pad + hpBarWidth + 24;
  const chain = typeof state.chain === 'number' ? state.chain : 0;
  const multiplier = getComboMultiplier(chain);

  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = chain > 0 ? CRACKED_COLOR : TEXT_LIGHT;
  ctx.fillText(`Chain: ${chain} (${multiplier.toFixed(2)}x)`, comboX, 240);

  let nextLabel = 'ANY';
  let isWaiver = false;
  if (typeof state.lastLetter === 'string' && state.lastLetter.length > 0) {
    const requiredKey = state.keys?.[state.lastLetter];
    if (isBroken(requiredKey)) {
      nextLabel = 'ANY (waiver)';
      isWaiver = true;
    } else {
      nextLabel = state.lastLetter.toUpperCase();
    }
  }

  ctx.font = '15px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = isWaiver ? BLOCKED_COLOR : TEXT_MUTED;
  ctx.fillText(`Next: ${nextLabel}`, comboX, 266);

  const repairEvery = CONFIG.combo.repairEvery;
  const repairedNow = chain > 0 && chain % repairEvery === 0;
  const repairText = repairedNow
    ? 'REPAIRED!'
    : `Repair in ${repairEvery - (chain % repairEvery)}`;

  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = repairedNow ? BLOCKED_COLOR : TEXT_MUTED;
  ctx.fillText(repairText, width - pad, 266);

  // Input box
  const inputBoxY = 294;
  const inputBoxH = 40;
  drawPanel(
    ctx,
    pad,
    inputBoxY,
    contentWidth,
    inputBoxH,
    PANEL_COLOR,
    state.rejection ? ERROR_COLOR : BORDER_COLOR,
    1
  );

  const inputValue = typeof state.input === 'string' ? state.input : '';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_LIGHT;
  ctx.fillText(`Input: ${inputValue}_`, pad + 16, inputBoxY + inputBoxH / 2);

  if (state.rejection) {
    ctx.font = '15px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = ERROR_COLOR;
    ctx.fillText(`Rejected: ${state.rejection}`, pad, 350);
  }

  // 3-row QWERTY wear monitor
  drawKeyboard(ctx, state.keys, width, Math.max(372, height - 228));
}

/**
 * Render a centered status or error message on the canvas.
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {string} message Status or error text to display.
 * @param {number} [width=800] Canvas width in pixels.
 * @param {number} [height=600] Canvas height in pixels.
 * @param {boolean} [isError=false] When true, renders the message in error coral/red.
 */
export function renderStatus(
  ctx,
  message,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  isError = false
) {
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
 * Render the current Inkbound screen across all 5 phases (`menu`, `intro`, `fight`, `won`, `lost`).
 *
 * @param {CanvasRenderingContext2D} ctx 2D canvas rendering context.
 * @param {object | null | undefined} state Current game state.
 * @param {number} [width=800] Canvas width in pixels.
 * @param {number} [height=600] Canvas height in pixels.
 * @param {object | null} [spriteBank=null] Optional monster sprite bank.
 */
export function renderFight(
  ctx,
  state,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  spriteBank = null
) {
  if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.fillText !== 'function') {
    return;
  }

  if (!state) {
    renderStatus(ctx, 'No active fight', width, height, true);
    return;
  }

  const w = resolveDimension(width, DEFAULT_WIDTH);
  const h = resolveDimension(height, DEFAULT_HEIGHT);

  clearBackground(ctx, w, h);

  if (state.phase === 'menu') {
    drawMenuScreen(ctx, w, h, spriteBank);
    return;
  }

  if (state.phase === 'intro') {
    drawIntroScreen(ctx, state, w, h, spriteBank);
    return;
  }

  if (state.phase === 'won' || state.phase === 'lost') {
    drawOutcomeScreen(ctx, state, w, h, spriteBank);
    return;
  }

  drawFightScreen(ctx, state, w, h, spriteBank);
}

/**
 * Alias for `renderFight` reflecting multi-phase run rendering.
 */
export { renderFight as renderGame };
