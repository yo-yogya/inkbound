import { CONFIG } from '../config.js';
import { getIntroData } from '../core/run.js';
import { SEALS } from '../core/journal.js';
import { countBroken } from '../core/keys.js';
import { background, titleScene, foe, aura, victory } from './scene.js';
import { duel } from './duel.js';
import {
  rect, label, tile, frame, rule, icon, primary, region, gold, brass, face, ink, ice, soft, paper, mint, red,
} from './paint.js';

function link(ctx, view, key, name, glyph, x, y) {
  const hover = region(view, key, x - 92, y - 17, 184, 34);
  icon(ctx, glyph, x - 63, y, hover ? ice : gold);
  label(ctx, name, x - 44, y + 1, 16, hover ? ice : paper, 'left');
}

function menu(ctx, view) {
  titleScene(ctx, view);
  primary(ctx, view, 'BEGIN DUEL', 485);
  tile(ctx, 223, 548, 354, 38, '#110d21ed', 7);
  link(ctx, view, 'guide', 'How to play', 'book', 318, 567);
  link(ctx, view, 'records', 'Records', 'trophy', 516, 567);
  rect(ctx, 399, 559, 2, 16, brass);
  if (view.records.best) {
    tile(ctx, 15, 15, 140, 32, ink);
    icon(ctx, 'trophy', 32, 30);
    label(ctx, `Best  ${view.records.best}`, 50, 32, 14, gold, 'left');
  }
}

function intro(ctx, state, view) {
  const { monster, monsterIndex, flavour, tutorial, isAdapted, totalMonsters } = getIntroData(state);
  const last = state.journal.lastStrike;
  const subtitle = last?.defeated ? `${last.defeated} defeated  +${last.points} pts    /    ` : '';
  label(ctx, `${subtitle}DUEL  ${monsterIndex + 1} OF ${totalMonsters}`, 400, 67, 16, gold);
  foe(ctx, state, view, 146, 131);
  label(ctx, monster.name, 400, 239, 40, paper, 'center', face);
  label(ctx, `${monster.maxHp} HP   ·   ${Math.round(monster.charMs)} ms per letter`, 400, 276, 16, aura[monsterIndex]);
  label(ctx, flavour, 400, 304, 14, soft, 'center', undefined, false);
  rule(ctx, 327, 270);
  label(ctx, isAdapted ? 'WHAT IT LEARNED' : 'HOW TO DUEL', 400, 353, 17, gold);
  if (isAdapted) {
    const { total } = countBroken(state.keys);
    const targets = monster.targets.join(', ').toUpperCase();
    const lines = [
      [`Armour: ${monster.armour?.toUpperCase() ?? 'None'}`, 'Words using it deal half damage.', gold],
      [`Targets: ${targets || 'None'}`, `Each hit adds ${CONFIG.adapt.targetWear} wear to these keys.`, '#ff9898'],
      [`Speed: ${Math.round(monster.charMs)} ms/char`, 'Based on your typing speed.', ice],
      [`Broken keys: ${total}`, 'HP restored. Key wear carries over.', mint],
    ];
    lines.forEach(([name, text, color], i) => {
      label(ctx, name, 155, 382 + i * 25, 15, color, 'left');
      label(ctx, text, 347, 382 + i * 25, 15, paper, 'left', undefined, false);
    });
  } else {
    tutorial.forEach((text, i) => label(ctx, text, 400, 382 + i * 25, 15, paper, 'center', undefined, false));
  }
  primary(ctx, view, 'FIGHT');
}

function sealList(ctx, ids, top) {
  SEALS.forEach(({ id, name, goal }, i) => {
    const y = top + i * 33;
    const unlocked = ids.includes(id);
    const color = unlocked ? gold : soft;
    icon(ctx, id, 170, y, color);
    label(ctx, name, 193, y, 16, color, 'left');
    label(ctx, unlocked ? 'Earned' : goal, 636, y, 15, unlocked ? mint : soft, 'right');
  });
}

function stats(ctx, values, y) {
  values.forEach(([name, value], i) => {
    const x = 400 + (i - (values.length - 1) / 2) * 168;
    label(ctx, name, x, y, 14, soft);
    label(ctx, String(value), x, y + 29, 25, paper);
  });
}

function result(ctx, state, view) {
  const won = state.phase === 'won';
  const { monster, journal } = state;
  if (won && view.records.motion) victory(ctx, view.time);
  foe(ctx, state, view, 102, 107, won);
  label(ctx, won ? 'YOU WIN' : 'YOU LOST', 400, 185, 39, won ? gold : '#ff9292', 'center', face);
  label(ctx, won ? `All ${state.totalMonsters} monsters defeated!` : `Defeated by ${monster.name}`,
    400, 220, 16, paper);
  label(ctx, `Player HP: ${state.hp} / ${CONFIG.fight.playerMaxHp}    Monster HP: ${monster.hp} / ${monster.maxHp}`,
    400, 246, 14, soft);
  rule(ctx, 268, 252);
  stats(ctx, [[view.newBest ? 'NEW BEST' : 'SCORE', journal.score], ['WORDS', journal.words],
    ['BEST CHAIN', journal.bestChain]], 293);
  const longest = journal.longest || '—';
  label(ctx, `Longest: ${longest}    Blocks: ${journal.blocks}    Repairs: ${journal.repairs}`, 400, 355, 15, ice);
  sealList(ctx, journal.seals, 391);
  primary(ctx, view, 'PLAY AGAIN');
  const hover = region(view, 'menu', 310, 566, 180, 34);
  label(ctx, 'Esc  Main menu', 400, 585, 15, hover ? ice : paper);
}

function overlay(ctx, state, view) {
  const { records } = view;
  const paused = state.phase === 'fight';
  const book = view.overlay === 'records';
  label(ctx, book ? 'Run records' : paused ? 'Duel paused' : 'How to play', 400, 101, 38, paper, 'center', face);
  rule(ctx, 136, 248);
  if (book) {
    stats(ctx, [['HIGH SCORE', records.best], ['BEST CHAIN', records.chain], ['WINS', records.wins]], 170);
    label(ctx, 'COLLECTIBLE SEALS', 400, 250, 16, gold);
    sealList(ctx, records.seals, 284);
    label(ctx, `Earn ${CONFIG.score.perHp} points per HP dealt. Beat foes quickly`, 400, 400, 15, soft);
    label(ctx, 'and keep your HP for a bigger bonus.', 400, 423, 15, soft);
  } else {
    const tips = [
      ['Strike', 'Type any word of 3+ letters, then press Enter.', 'Use each word once per fight. Mistakes are free.'],
      ['Block', 'Strike before the timer runs out. Keep typing', 'after a block to land more hits on the same line.'],
      ['Chain', 'Link the last letter to the next first letter.', 'Try cat → tree → egg. Every 5 links repair a key.'],
      ['Wear', 'Used keys crack, then jam. If your next letter', 'is jammed, any word can continue the chain.'],
    ];
    tips.forEach(([name, first, second], i) => {
      const y = 172 + i * 63;
      label(ctx, name, 127, y, 18, gold, 'left');
      label(ctx, first, 215, y, 15, paper, 'left', undefined, false);
      label(ctx, second, 215, y + 22, 15, soft, 'left', undefined, false);
    });
    const settings = [[0, 'Sound', !records.muted], [8, 'Music', !records.musicOff], [9, 'Motion', records.motion]];
    for (const [i, [key, setting, on]] of settings.entries()) {
      const x = 123 + 188 * i;
      const hover = region(view, setting.toLowerCase(), x, 418, 178, 36);
      tile(ctx, x, 418, 178, 36, hover ? '#414141' : '#242945');
      label(ctx, `[${key}] ${setting}  ${on ? 'On' : 'Off'}`, x + 89, 437, 15, on ? mint : soft);
    }
  }
  primary(ctx, view, paused ? 'RESUME' : 'BACK', 486, 'close');
}

function toolbar(ctx, state, view) {
  const fight = state.phase === 'fight';
  const items = view.overlay ? [['close', 'close', 'Close (Esc)']]
    : [['sound', view.records.muted ? 'muted' : 'sound', 'Sound (0)']];
  if (fight && !view.overlay) items.unshift(['guide', 'pause', 'Pause (Esc)']);
  items.forEach(([action, glyph, hint], i) => {
    const x = 748 - i * 44;
    const hover = region(view, action, x, 11, 38, 36, hint);
    tile(ctx, x, 11, 38, 36, hover ? gold : brass);
    tile(ctx, x + 2, 13, 34, 32, hover ? '#333251' : ink);
    icon(ctx, glyph, x + 19, 29, hover ? paper : gold);
  });
}

export function renderStatus(ctx, message, width, height, isError = false) {
  if (!ctx?.fillRect || !ctx.fillText) return;
  const w = width > 0 ? width : 800, h = height > 0 ? height : 600;
  ctx.clearRect?.(0, 0, w, h);
  rect(ctx, 0, 0, w, h, ink);
  label(ctx, String(message ?? ''), w / 2, h / 2, 20, isError ? red : '#f0ece2');
}

export function renderFight(ctx, state, width = 800, height = 600, bank = null, options = {}) {
  if (!ctx?.fillRect || !ctx.fillText) return;
  if (!state) return renderStatus(ctx, 'No active fight', width, height, true);
  const view = { time: 0, records: {}, bank, ...options };
  if (view.regions) view.regions.length = 0;
  ctx.clearRect?.(0, 0, width, height);
  ctx.save?.();
  ctx.scale?.(width / 800, height / 600);
  rect(ctx, 0, 0, 800, 600, ink);
  background(ctx, view, state.phase === 'fight' && !view.overlay);
  if (!view.overlay && state.phase === 'menu') menu(ctx, view);
  else if (!view.overlay && state.phase === 'fight') duel(ctx, state, view);
  else {
    rect(ctx, 0, 0, 800, 600, '#07070799');
    frame(ctx, 72, 34, 656, 532);
    if (view.overlay) overlay(ctx, state, view);
    else if (state.phase === 'intro') intro(ctx, state, view);
    else result(ctx, state, view);
  }
  toolbar(ctx, state, view);
  ctx.restore?.();
}

export { renderFight as renderGame };
