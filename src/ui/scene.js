import { CONFIG } from '../config.js';
import { drawMonsterSprite } from './sprites.js';
import { label, glow, rect, star, tile, rule, gold, ice, paper, ink } from './paint.js';

const TYPE = {
  I: ['11111','01110','00100','00100','00100','00100','00100','01110','11111'],
  N: ['1100011','1110011','1110011','1111011','1101111','1100111','1100111','1100011','1100011'],
  K: ['1100111','1100110','1101100','1111000','1111000','1101100','1100110','1100110','1100111'],
  B: ['1111110','0110011','0110011','0110011','0111110','0110011','0110011','0110011','1111110'],
  O: ['0111110','1100011','1100011','1100011','1100011','1100011','1100011','1100011','0111110'],
  U: ['1100011','1100011','1100011','1100011','1100011','1100011','1100011','1100011','0111110'],
  D: ['1111100','0110110','0110011','0110011','0110011','0110011','0110011','0110110','1111100'],
};
const shades = ['#fffbd9','#fff5bf','#ffedac','#ffe49a','#ffda80','#ffcb69','#ffbe51','#ffb339','#ffa632'];

function logo(ctx, t) {
  rule(ctx, 22, 106);
  for (const layer of ['outline', 'shadow', 'face']) {
    let x = 158;
    for (const char of 'INKBOUND') {
      const glyph = TYPE[char];
      const scale = char === 'I' || char === 'D' ? 9 : 8;
      glyph.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] === '0') continue;
          const px = x + i * scale;
          const py = 43 - (scale - 8) * 4 + j * scale;
          if (layer === 'outline') rect(ctx, px - 4, py - 4, scale + 8, scale + 16, '#0b061a');
          if (layer === 'shadow') rect(ctx, px, py + 7, scale, scale, '#8a3524');
          if (layer !== 'face') continue;
          rect(ctx, px, py, scale, scale, shades[j]);
          if (glyph[j - 1]?.[i] !== '1') rect(ctx, px, py, scale, 3, '#fffde9');
          if (glyph[j + 1]?.[i] !== '1') rect(ctx, px, py + scale - 2, scale, 2, '#dd711e');
          if (row[i - 1] !== '1') rect(ctx, px, py, 2, scale, '#fff5b7');
        }
      });
      x += glyph[0].length * scale + 8;
    }
  }
  for (const [x, y, offset] of [[160,40,0],[457,44,4],[645,114,8],[324,112,12]]) {
    const r = Math.max(0, Math.sin(t / 510 + offset) ** 7);
    if (r > 0.05) {
      glow(ctx, x, y, 25 * r, '#fff9b88a');
      star(ctx, x, y, Math.ceil(10 * r), '#ffffff');
    }
  }
  tile(ctx, 198, 134, 404, 32, '#101010e6', 8);
  label(ctx, 'Your keyboard is your health bar.', 400, 151, 19, paper);
}

function embers(ctx, t, fighting) {
  for (let i = 0; i < 38; i++) {
    const p = (i * 0.618 + t / (3200 + i * 76)) % 1;
    const x = Math.round((i * 317 % 770) + 14 + 7 * Math.sin(p * 6 + i));
    const y = Math.round((fighting ? 178 : 450) * (1 - p));
    const color = i % 3 ? ice : gold;
    ctx.globalAlpha = Math.sin(p * Math.PI) ** 2 * 0.8;
    if (i % 6 === 0) star(ctx, x, y, 4, color);
    else rect(ctx, x, y, 2, 2, color);
  }
  ctx.globalAlpha = 1;
}

export function background(ctx, view, fighting) {
  const study = view.bank?.getSprite?.('study');
  const t = view.time;
  if (fighting) {
    if (study) ctx.drawImage(study, 0, -116, 800, 600);
    rect(ctx, 0, 0, 800, 168, '#070923bb');
  } else if (study) {
    ctx.drawImage(study, 0, 0, 800, 600);
    for (const [x, y] of [[58, 376], [88, 404], [75, 420], [750, 372]]) {
      const flicker = 4 * Math.sin(x + t / 120) + 3 * Math.sin(y + t / 83);
      glow(ctx, x, y, 48 + flicker, '#ff9e264b');
      rect(ctx, x - 1, y - 9 - Math.round(flicker), 3, 13, '#ffef8d');
    }
  }
  embers(ctx, t, fighting);
}

const poses = [
  { idle: [35, 33, 362], attack: [29, 418, 362], hurt: [28, 882, 362] },
  { idle: [438, 24, 370], attack: [419, 435, 370], hurt: [411, 861, 370] },
  { idle: [827, 0, 406], attack: [819, 407, 418], hurt: [847, 843, 406] },
];

function drawPose(ctx, atlas, index, pose, x, y, size) {
  const [sx, sy, side] = poses[index][pose];
  ctx.drawImage(atlas, sx, sy, side, side, x - size / 2, y - size / 2, size, size);
}

export function titleScene(ctx, view) {
  logo(ctx, view.time);
  const machine = view.bank?.getSprite?.('typewriter');
  const y = machine ? 208 : 246;
  if (machine) {
    ctx.save?.();
    ctx.shadowColor = '#000000cf';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(machine, 218, 168, 364, 310);
    ctx.restore?.();
    if (view.hover !== 'advance') return;
  } else {
    tile(ctx, 312, y - 24, 176, 50, paper);
  }
  const atlas = view.bank?.getSprite?.('foes');
  for (const [i, m] of CONFIG.monsters.entries()) {
    const x = 400 + (i - 1) * (machine ? 44 : 50);
    const img = !atlas && view.bank?.getSprite?.(m.name);
    const age = (view.entryMs ?? Infinity) - 90 * i;
    const lift = Math.max(0, 1 - age / 130);
    if (age < 0) continue;
    if (atlas) {
      drawPose(ctx, atlas, i, 'idle', x, y - Math.round(lift * 5), 36 + Math.round(lift * 6));
    } else if (img) {
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.filter = 'brightness(0.24) sepia(1)';
      ctx.drawImage(img, x - 12, y - 12, 24, 24);
      ctx.filter = 'none';
      ctx.imageSmoothingEnabled = prev;
    } else {
      drawMonsterSprite(ctx, null, m.name, x - 16, y - 16, 32);
    }
    if (i < CONFIG.monsters.length - 1) rect(ctx, x + (machine ? 18 : 21), y - 1, 8, 2, '#88543a');
  }
}

export const aura = ['#ff9f9f', '#bfb4ff', '#99ef75'];

function orbit(ctx, x, y, radius, color, t) {
  for (let i = 0; i < 36; i++) {
    const angle = i * Math.PI / 18 + t / 4900;
    const px = Math.round(x + radius * Math.cos(angle));
    const py = Math.round(y + radius * Math.sin(angle));
    if (i % 9 === 0) star(ctx, px, py, 4, color);
    else rect(ctx, px, py, 2, 2, color + '70');
  }
}

function burst(ctx, cy, progress, index) {
  const p = Math.max(0, progress - 0.15) / 0.85;
  const tint = aura[index];
  for (let i = 0; i < 36; i++) {
    const a = i * 2.4;
    const v = 45 + (i * 31) % 110;
    const x = Math.round(400 + Math.cos(a) * v * p);
    const drift = index === 1 ? -40 * p : 32 * p * p;
    const y = Math.round(cy + Math.sin(a) * 0.48 * v * p + drift);
    ctx.globalAlpha = 1 - p;
    if (index === 0 && i % 3) {
      tile(ctx, x - 4, y - 4, 8, 8, tint, 2);
      rect(ctx, x - 2, y - 3, 3, 2, paper);
    } else {
      star(ctx, x, y, i % 4 ? 3 : 6, i % 3 ? tint : index === 1 ? ice : paper);
    }
  }
  ctx.globalAlpha = 1;
}

export function victory(ctx, time) {
  for (let i = 0; i < 55; i++) {
    const p = (i * 0.739 + time / (2500 + i * 37)) % 1;
    const x = Math.round((i % 2 ? 645 : 16) + i * 67 % 130 + Math.sin(i + 7 * p) * 16);
    const y = Math.round(p * 610);
    rect(ctx, x, y, 3 + Math.round(2 * Math.sin(20 * p)), 7, [gold, ice, '#ff8554'][i % 3]);
  }
}

export function foe(ctx, state, view, cy, size, dimmed = false) {
  const elapsed = view.entryMs / CONFIG.feedback.defeatMs;
  const clearing = elapsed < 1 && state.journal.lastStrike?.defeated;
  const outgoing = clearing && elapsed < 0.45;
  const defeatedIndex = state.phase === 'intro' ? state.monsterIndex - 1 : state.monsterIndex;
  const i = outgoing ? defeatedIndex : state.monsterIndex;
  const attacking = state.phase === 'fight' && !state.pauseMs && !state.attack.blocked &&
    state.attack.remainingMs <= CONFIG.feedback.warningMs;
  const t = view.time;
  const bob = [Math.abs(Math.sin(t / 415)) * -6, Math.sin(t / 490) * 6, Math.sin(t / 310) * 2][i];
  const recoil = outgoing ? 1 - elapsed * 2 : view.impact?.kind === 'strike' ? view.impact.life : 0;
  const lunge = view.impact?.kind === 'hit' ? view.impact.life : 0;
  const x = 400 + Math.round(7 * recoil * Math.sin(21 * recoil));
  const y = cy + Math.round(bob - recoil * 8 + 10 * lunge);
  const color = attacking ? '#ff483c' : aura[i];
  glow(ctx, x, y, size * 0.71, color + (attacking ? '99' : '61'));
  orbit(ctx, 400, cy, Math.round(size * 0.5), color, t);
  const atlas = view.bank?.getSprite?.('foes');
  if (atlas) {
    const hurt = outgoing || dimmed || recoil > 0;
    const pose = hurt ? 'hurt' : attacking || lunge ? 'attack' : 'idle';
    ctx.globalAlpha = outgoing ? Math.max(0, 1 - elapsed * 2) : dimmed ? 0.35 : 1;
    drawPose(ctx, atlas, i, pose, x, y, size);
    ctx.globalAlpha = 1;
  } else {
    drawMonsterSprite(ctx, view.bank, CONFIG.monsters[i].name, x - size / 2, y - size / 2, size,
      { dimmed, borderColor: color });
  }
  if (recoil > 0) {
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4;
      const r = (1 - recoil) * (58 + (j * 11) % 39);
      const px = x + Math.round(Math.cos(a) * r);
      const py = y + Math.round(Math.sin(a) * r * 0.71 + (1 - recoil) ** 2 * 26);
      ctx.globalAlpha = Math.min(1, recoil * 2);
      star(ctx, px, py, j % 2 ? 3 : 5, j % 3 ? aura[i] : paper);
    }
    ctx.globalAlpha = 1;
    if (recoil > 0.55) {
      for (let j = -9; j <= 9; j++) {
        rect(ctx, x + j * 6, y - j * 4, 7, 10 - Math.abs(j), paper);
      }
    }
  }
  if (clearing) burst(ctx, cy, elapsed, defeatedIndex);
  if (view.float) {
    const { text, life, hit } = view.float;
    const dx = hit ? 302 : 498;
    const dy = Math.round(110 - 32 * (1 - life));
    label(ctx, text, dx + 2, dy + 2, 24, ink);
    label(ctx, text, dx, dy, 24, hit ? '#ff8a87' : gold);
  }
}
