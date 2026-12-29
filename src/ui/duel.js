import { CONFIG } from '../config.js';
import { isBroken, isCracked, countBroken } from '../core/keys.js';
import { getComboMultiplier, predictStrike } from '../core/fight.js';
import { validateWord } from '../core/words.js';
import { foe } from './scene.js';
import {
  rect, label, line, tile, region, icon, star,
  gold, soft, red, mint, paper, ice, face,
} from './paint.js';

const { fight, combo, feedback, wear } = CONFIG;
const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function health(ctx, x, title, hp, max, iconKey, color, trailing) {
  icon(ctx, iconKey, x + 10, 63, color);
  label(ctx, title, x + 29, 64, 20, paper, 'left', face);
  label(ctx, `${hp} / ${max}`, x + 222, 64, 15, paper, 'right');
  tile(ctx, x - 2, 80, 226, 18, '#777895', 3);
  rect(ctx, x, 82, 222, 14, '#170e27');
  const fill = Math.round(218 * hp / max);
  if (trailing > hp) rect(ctx, x + 2, 84, Math.round(218 * trailing / max), 10, paper);
  rect(ctx, x + 2, 84, fill, 10, color);
  rect(ctx, x + 2, 84, fill, 3, '#ffffff69');
  for (let n = 1; n < 10; n++) rect(ctx, x + Math.round(22 * n), 84, 2, 10, '#100c2477');
}

function stage(ctx, state, view) {
  const { monster, monsterIndex, totalMonsters, journal } = state;
  label(ctx, `DUEL  ${monsterIndex + 1} / ${totalMonsters}`, 400, 17, 14, gold);
  const impact = view.impact;
  const previous = (side, hp) => impact?.kind === side
    ? hp + (impact.hp - hp) * impact.life : hp;
  health(ctx, 54, 'You', state.hp, fight.playerMaxHp, 'heart',
    state.hp <= fight.unblockedDamage ? red : mint, previous('hit', state.hp));
  health(ctx, 524, monster.name, monster.hp, monster.maxHp, 'sword', red, previous('strike', monster.hp));
  label(ctx, 'SCORE', 54, 119, 14, soft, 'left');
  label(ctx, String(journal.score).padStart(5, '0'), 110, 119, 18, gold, 'left');
  const words = journal.words === 1 ? '1 word' : `${journal.words} words`;
  const blocks = journal.blocks === 1 ? '1 block' : `${journal.blocks} blocks`;
  label(ctx, `${words}   ${blocks}`, 54, 141, 14, soft, 'left');
  if (monster.armour) {
    label(ctx, `Armour: ${monster.armour.toUpperCase()}`, 524, 119, 15, gold, 'left');
    if (monster.targets.length) {
      label(ctx, `Targets: ${monster.targets.join(', ').toUpperCase()}`, 524, 141, 15, '#ffa3a0', 'left');
    }
  } else {
    label(ctx, `Attack  −${fight.unblockedDamage} HP`, 524, 119, 15, '#ffa3a0', 'left');
  }
  foe(ctx, state, view, 96, 134);
  if (impact?.kind === 'hit') {
    ctx.globalAlpha = impact.life * 0.35;
    rect(ctx, 0, 0, 800, 164, red);
    ctx.globalAlpha = 1;
  }
}

function attackLine(ctx, state, view) {
  const { pauseMs, attack } = state;
  const preparing = pauseMs > 0;
  const ms = preparing ? pauseMs : attack.remainingMs;
  const ratio = ms / (preparing ? fight.attackPauseMs : attack.totalMs || 1);
  const urgent = !preparing && !attack.blocked && ms <= feedback.warningMs;
  const color = preparing ? ice : attack.blocked ? mint : urgent ? '#ffffff' : red;
  const caption = preparing ? 'GET READY' : attack.blocked ? 'BLOCKED' : urgent ? 'BLOCK NOW!' : 'INCOMING ATTACK';
  rect(ctx, 0, 167, 800, 433, '#0b0d21');
  rect(ctx, 0, 166, 800, 2, '#484964');
  if (urgent) {
    rect(ctx, 0, 168, 800, 73, '#393939');
    rect(ctx, 0, 168, 800, 3, '#ffffff');
  }
  icon(ctx, attack.blocked ? 'shield' : preparing ? 'quill' : 'sword', 52, 188, color);
  label(ctx, caption, 71, 189, 16, color, 'left');
  label(ctx, `${(Math.ceil(ms / 100) / 10).toFixed(1)}s`, 756, 189, 17, color, 'right');
  rect(ctx, 235, 184, 453, 9, '#31344b');
  const w = Math.round(453 * ratio);
  rect(ctx, 235, 184, w, 9, color);
  if (w > 0) rect(ctx, 232 + w, 182, 3, 13, paper);

  if (preparing) {
    const previous = view.notice?.kind === 'hit' ? view.notice.text : null;
    label(ctx, previous ?? 'Type now. Submit when the attack begins.', 400, 222, 17, previous ? red : paper);
  } else {
    const revealed = attack.text.slice(0, attack.shown);
    const size = 19;
    ctx.font = `bold ${size}px Consolas, "Courier New", monospace`;
    const left = Math.round(400 - ctx.measureText(attack.text).width / 2);
    label(ctx, revealed, left, 222, size, paper, 'left');
    const x = Math.round(left + ctx.measureText(revealed).width);
    rect(ctx, x + 2, 212, 3, 19, color);
  }
}

const rejections = {
  unknown: 'Not in the dictionary. Edit and retry.',
  repeated: 'Already used in this fight.',
  short: `Use at least ${CONFIG.words.minLength} letters.`,
  invalid: 'Letters only.',
};

function carriage(ctx, state, view) {
  const { input, rejection, pauseMs, attack } = state;
  const repeated = state.used.has(input);
  const valid = !repeated && input.length >= CONFIG.words.minLength &&
    validateWord(input, view.words, state.used).valid;
  const strike = valid ? predictStrike(state, input) : null;
  const jam = view.notice?.kind === 'jammed';
  const error = jam || rejection;
  const offset = view.impact?.kind === 'reject' ? Math.round(4 * Math.sin(view.impact.life * 17)) : 0;
  const x = 57 + offset;
  rect(ctx, 23, 268, 754, 13, '#b57743');
  rect(ctx, 23, 269, 754, 3, gold);
  for (const end of [24, 752]) {
    tile(ctx, end, 256, 24, 37, '#44455e');
    rect(ctx, end + 6, 256, 5, 37, gold);
    rect(ctx, end + 11, 256, 4, 37, '#b47a41');
  }
  tile(ctx, x - 3, 244, 692, 59, error ? red : '#ac673f');
  tile(ctx, x, 247, 686, 52, error ? '#ffd8bb' : '#ffe8b7');
  rect(ctx, x + 4, 247, 678, 3, '#fff7d7');
  const text = input.length > 30 ? '…' + input.slice(-29) : input;
  if (input) {
    label(ctx, text, x + 18, 275, 25, '#28192e', 'left');
    if (view.time % 960 < 600) rect(ctx, x + 20 + ctx.measureText(text).width, 261, 3, 25, '#824226');
  } else {
    label(ctx, attack.blocked ? 'Strike again…' : 'Type a word…', x + 18, 275, 21, '#805c42', 'left');
  }
  if (strike) {
    const link = strike.chain > 1 ? ' · LINK' : state.chain > 1 ? ' · RESET' : '';
    const suffix = (strike.armoured ? ' · ARMOUR' : '') + link;
    label(ctx, `${strike.damage} DMG${suffix}`, x + 668, 275, 15, strike.armoured ? '#992e27' : '#165446', 'right');
  }

  const tip = jam ? view.notice.text : rejections[rejection] ?? (repeated ? rejections.repeated : null);
  const message = view.notice && view.notice.kind !== 'hit' ? view.notice : null;
  const hint = pauseMs > 0 ? 'Enter unlocks when the attack starts'
    : strike ? 'Press Enter to strike' : attack.blocked ? 'Safe! Keep typing for extra damage'
      : 'Enter a fresh word to block the attack';
  label(ctx, tip ?? message?.text ?? hint, 400, 320, 15,
    tip ? red : message?.color ?? soft);
}

function comboLine(ctx, state, view) {
  const { chain, lastLetter } = state;
  const waiver = isBroken(state.keys[lastLetter]);
  const next = lastLetter && !waiver ? lastLetter.toUpperCase() : 'ANY';
  const steps = chain % combo.repairEvery;
  const repaired = view.notice?.repaired;
  rect(ctx, 38, 338, 724, 1, '#363954');
  icon(ctx, 'chain', 51, 360, gold);
  label(ctx, `Chain: ${chain} (${getComboMultiplier(chain).toFixed(2)}x)`, 70, 362, 16, gold, 'left');
  label(ctx, waiver ? 'Any letter links' : `Next: ${next}`, 400, 362, 17, ice);
  label(ctx, repaired ? 'REPAIRED!' : `Repair in ${combo.repairEvery - steps}`,
    669, 362, 15, repaired ? mint : paper, 'right');
  for (let i = 0; i < combo.repairEvery; i++) {
    tile(ctx, 683 + i * 16, 355, 12, 12, repaired || steps > i ? mint : '#474964', 3);
  }
}

function keyDisc(ctx, x, y, w, h, color) {
  rect(ctx, x + 18, y, w - 36, h, color);
  rect(ctx, x + 11, y + 3, w - 22, h - 6, color);
  rect(ctx, x + 6, y + 7, w - 12, h - 14, color);
  rect(ctx, x + 3, y + 12, w - 6, h - 24, color);
  rect(ctx, x, y + 18, w, h - 36, color);
}

function keycap(ctx, view, state, letter, x, y, w) {
  const key = state.keys[letter];
  const broken = isBroken(key);
  const cracked = !broken && isCracked(key);
  const next = state.lastLetter === letter && !broken;
  const target = state.monster.targets.includes(letter);
  const armour = state.monster.armour === letter;
  const hovering = region(view, letter, x, y, w, 55);
  const pressed = view.pressed?.[letter] > 0;
  const repaired = view.notice?.repaired === letter;
  const lit = !broken && !cracked && (next || pressed || repaired);
  const fill = broken ? '#411829' : cracked ? '#502719' : lit ? '#eeeeee'
    : hovering ? '#9b512d' : '#71351f';
  const rim = broken ? red : cracked ? '#f59e0b' : next ? ice : pressed || repaired ? mint
    : hovering ? paper : '#c27743';
  const center = x + w / 2;
  keyDisc(ctx, x, y + 3, w, 53, '#170f19');
  keyDisc(ctx, x + 3, y + 6, w - 6, 48, '#542513');
  y += broken ? 5 : pressed && view.records.motion ? 4 : 0;
  keyDisc(ctx, x + 2, y, w - 4, 49, rim);
  keyDisc(ctx, x + 5, y + 2, w - 10, 43, fill);
  if (!broken) {
    rect(ctx, center - 10, y + 2, 20, 2, '#ffe59e5e');
    rect(ctx, x + 12, y + 8, 6, 3, '#fff3b865');
    rect(ctx, x + 20, y + 46, w - 40, 3, next || repaired ? paper : '#ffe4a1');
  }

  if (!key) {
    icon(ctx, letter === 'Backspace' ? 'back' : 'enter', center, y + 23, lit ? '#171717' : paper);
    return;
  }
  const showWear = !broken && (key.wear > 0 || hovering || repaired);
  label(ctx, letter.toUpperCase(), center, y + 22, 22,
    broken ? '#ffafaf' : cracked ? '#fbbf24' : lit ? '#171717' : paper);
  if (broken) {
    tile(ctx, x + w - 21, y + 3, 18, 18, '#411829', 3);
    line(ctx, x + w - 18, y + 6, x + w - 6, y + 18, red);
    line(ctx, x + w - 6, y + 6, x + w - 18, y + 18, red);
  } else {
    if (showWear) {
      rect(ctx, center - 19, y + 33, 38, 6, '#1b1020');
      rect(ctx, center - 18, y + 34, Math.round(36 * (1 - key.wear / key.durability)), 4,
        cracked ? gold : next ? ice : repaired ? mint : '#ffd695');
    }
    if (cracked) {
      line(ctx, x + 13, y + 5, x + 19, y + 14, '#f59e0b');
      line(ctx, x + 19, y + 14, x + 13, y + 20, '#f59e0b');
    }
    if (target) {
      tile(ctx, x + w - 19, y + 2, 16, 16, '#37162a', 3);
      star(ctx, x + w - 11, y + 10, 6, '#ffffff');
    }
    if (armour) icon(ctx, 'shield', x + 13, y + 27, lit ? '#111111' : '#ffffff', 1);
    if (next) rect(ctx, x + 20, y - 2, w - 40, 5, '#ffffff');
    if (repaired) star(ctx, x + 14, y + 14, 7, '#171717');
  }
}

function keyboard(ctx, state, view) {
  const { total, vowels } = countBroken(state.keys);
  tile(ctx, 22, 377, 756, 190, '#955235', 12);
  tile(ctx, 25, 379, 750, 185, '#44241e', 10);
  tile(ctx, 30, 382, 740, 179, '#31191b', 8);
  for (const x of [34, 766]) {
    for (const y of [391, 553]) {
      tile(ctx, x - 4, y - 4, 8, 8, '#d18a4e', 2);
      rect(ctx, x - 3, y - 1, 6, 2, '#582b20');
    }
  }
  for (const [index, row] of rows.entries()) {
    const y = 384 + index * 61;
    const start = 400 - row.length * 36 + 4;
    for (let j = 0; j < row.length; j++) {
      keycap(ctx, view, state, row[j], start + j * 72, y, 64);
    }
  }
  keycap(ctx, view, state, 'Backspace', 44, 506, 100);
  keycap(ctx, view, state, 'Enter', 656, 506, 100);
  const hovered = state.keys[view.hover];
  const summary = `Broken keys: ${total}/${wear.maxBrokenKeys} (vowels: ${vowels}/${wear.maxBrokenVowels})`;
  const detail = hovered ? `${view.hover.toUpperCase()}   ${hovered.durability - hovered.wear}/${hovered.durability} uses left` : summary;
  label(ctx, detail, 44, 581, 14, total ? '#ffa39c' : soft, 'left');
  label(ctx, 'ESC  Pause     ENTER  Strike', 756, 581, 14, soft, 'right');
}

export function duel(ctx, state, view) {
  stage(ctx, state, view);
  attackLine(ctx, state, view);
  carriage(ctx, state, view);
  comboLine(ctx, state, view);
  keyboard(ctx, state, view);
}
