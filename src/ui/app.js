import { loadWordList } from '../core/words.js';
import { advanceFight } from '../core/fight.js';
import { createRunState } from '../core/run.js';
import { handleKeyInput } from '../core/input.js';
import { isBroken } from '../core/keys.js';
import { CONFIG } from '../config.js';
import { attachKeyboard } from './keyboard.js';
import { renderFight, renderStatus } from './canvas.js';
import { createMusic, createSoundController } from './sound.js';
import { createSpriteBank, MONSTER_SPRITE_PATHS } from './sprites.js';
import { createFeedback, snapshot } from './feedback.js';
import { localStore, readRecords, updateRecords, saveRecords } from './records.js';

export function startGame(canvas, options = {}) {
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) throw new TypeError('Expected a canvas element with a 2d rendering context');
  const {
    fetchFn = globalThis.fetch,
    wordsUrl = './words.txt',
    target = globalThis.window,
    randomFn = Math.random,
    requestFrame = target?.requestAnimationFrame?.bind(target),
    cancelFrame = target?.cancelAnimationFrame?.bind(target),
    nowFn = () => performance.now(),
    sound = createSoundController(),
    music = createMusic(),
    store = localStore(),
    motion = target?.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false,
    announce = () => {},
  } = options ?? {};

  const records = readRecords(store, motion);
  const effects = createFeedback();
  const regions = [];
  const listeners = [];
  const audio = () => records.muted ? null : sound;
  const view = { records, regions, overlay: null, hover: null, newBest: false };
  let interacted = false;
  function syncMusic() {
    music.sync(interacted && !records.muted && !records.musicOff && !target?.document?.hidden,
      Boolean(view.overlay));
  }
  let state = null, words, stopped = false, frameId = null;
  let lastTime = 0, lastPaint = 0, phaseStart = 0, pending, key;
  const bank = options?.sprites === undefined ? createSpriteBank({
    paths: { ...MONSTER_SPRITE_PATHS, study: './study.png', typewriter: './typewriter.png', foes: './foes.png' },
    onLoad: draw,
  }) : options.sprites;

  function draw() {
    if (stopped || !state) return;
    const fighting = state.phase === 'fight';
    const t = fighting ? state.fightMs : nowFn();
    renderFight(ctx, state, canvas.width, canvas.height, bank, {
      ...view, words, time: records.motion ? t : 0,
      entryMs: records.motion && !fighting ? t - phaseStart : Infinity,
      ...effects.sample(state.fightMs, records.motion),
    });
  }

  function cancel() {
    if (frameId !== null) cancelFrame?.(frameId);
    frameId = null;
  }

  function schedule() {
    if (stopped || view.overlay || (!records.motion && state.phase !== 'fight')) {
      cancel();
    } else if (requestFrame && frameId === null) {
      frameId = requestFrame(tick);
    }
  }

  function phaseChanged() {
    effects.clear();
    phaseStart = nowFn();
    view.hover = null;
    if (state.phase === 'fight') {
      lastTime = phaseStart;
      announce(`Fight ${state.monster.name}. Type a word, then press Enter during the attack.`);
    } else if (state.phase === 'won' || state.phase === 'lost') {
      view.newBest = updateRecords(records, state);
      saveRecords(store, records);
      if (state.phase === 'won') audio()?.playVictory?.();
      else audio()?.playDefeat?.();
      announce(`You ${state.phase}. Score ${state.journal.score}. Press Enter to play again.`);
    } else {
      announce(`${state.monster.name}, ${state.monster.hp} HP. Press Enter to fight.`);
    }
  }

  function advance(now) {
    const dt = Math.max(0, now - lastTime);
    lastTime = now;
    const boundary = dt >= state.pauseMs + state.attack.remainingMs;
    const before = boundary ? snapshot(state) : null;
    const attack = state.attack;
    const remaining = attack.remainingMs;
    advanceFight(state, dt, randomFn);
    if (before && state.hp < before.hp) {
      effects.emit(state, before, null, null, audio());
      announce(`Hit. ${state.hp} HP remaining.`);
    }
    if (state.phase !== 'fight') phaseChanged();
    else if (attack !== state.attack && state.attack.text) announce('Incoming attack. Submit now.');
    else if (attack === state.attack && !attack.blocked &&
      remaining > CONFIG.feedback.warningMs && attack.remainingMs <= CONFIG.feedback.warningMs) {
      audio()?.playAlert?.();
    }
  }

  function tick() {
    frameId = null;
    if (stopped || view.overlay) return;
    const now = nowFn();
    const fighting = state.phase === 'fight';
    if (fighting) advance(now);
    if (fighting || now - lastPaint >= CONFIG.feedback.idleFrameMs) {
      draw();
      lastPaint = now;
    }
    schedule();
  }

  function toggleOverlay(name) {
    if (name && state.phase === 'fight') {
      advance(nowFn());
      if (state.phase !== 'fight') {
        draw();
        schedule();
        return;
      }
    }
    view.overlay = name;
    syncMusic();
    view.hover = null;
    lastTime = nowFn();
    announce(name ? 'Press Escape or Enter to return.' : 'Resumed.');
    draw();
    schedule();
  }

  function pause() {
    if (!stopped && state?.phase === 'fight' && !view.overlay) toggleOverlay('guide');
  }

  function control(action) {
    interacted = true;
    if (action === 'sound') records.muted = !records.muted;
    if (action === 'music') records.musicOff = !records.musicOff;
    audio()?.unlock?.();
    audio()?.playUI?.(action);
    syncMusic();
    if (action === 'menu') {
      state = createRunState();
      phaseStart = nowFn();
      view.hover = null;
      view.newBest = false;
      announce('Main menu. Press Enter to begin.');
      draw();
      schedule();
      return;
    }
    if (['sound', 'motion', 'music'].includes(action)) {
      if (action === 'motion') records.motion = !records.motion;
      saveRecords(store, records);
      draw();
      schedule();
    } else toggleOverlay(action === 'close' ? null : action);
  }

  function beforeInput(event) {
    if (stopped || !event?.key || event.ctrlKey || event.metaKey || event.altKey) return null;
    key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const fight = state.phase === 'fight';
    let action;
    if (key === '0') action = 'sound';
    else if (key === '8') action = 'music';
    else if (key === '9') action = 'motion';
    else if (view.overlay && ['Escape', 'Enter', '?'].includes(key)) action = 'close';
    else if (!view.overlay && key === 'Escape' && ['won', 'lost'].includes(state.phase)) action = 'menu';
    else if (!view.overlay && (key === 'Escape' || key === '?' || (!fight && key === 'h'))) action = 'guide';
    else if (!view.overlay && !fight && key === 'r') action = 'records';
    if (action || view.overlay) {
      if (action || key === 'Backspace') event.preventDefault?.();
      if (action && !event.repeat) control(action);
      return null;
    }
    if (fight) {
      advance(nowFn());
      if (state.phase !== 'fight') {
        draw();
        schedule();
        return null;
      }
    }
    pending = fight && key === 'Enter' ? snapshot(state) : null;
    return state;
  }

  function afterInput(outcome) {
    if (stopped) return;
    interacted = true;
    audio()?.unlock?.();
    if (outcome.action === 'phase') {
      syncMusic();
      audio()?.playUI?.('advance');
    }
    if (outcome.action !== 'phase') effects.emit(state, pending, key, outcome, audio());
    if (outcome.action === 'phase' || state.phase !== 'fight') phaseChanged();
    else if (outcome.result?.accepted) {
      const next = isBroken(state.keys[state.lastLetter]) ? 'any' : state.lastLetter.toUpperCase();
      announce(`Blocked. ${outcome.result.damage} damage. Next letter ${next}.`);
    } else if (state.rejection) announce(`Rejected. ${state.rejection}.`);
    else if (outcome.action === 'jammed') announce(`${key} jammed.`);
    draw();
    schedule();
  }

  function hit(event) {
    const box = canvas.getBoundingClientRect?.();
    if (!box?.width || !box.height) return null;
    const x = (event.clientX - box.left) * 800 / box.width;
    const y = (event.clientY - box.top) * 600 / box.height;
    return regions.findLast(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  }

  function hover(event) {
    const item = event.type === 'pointerleave' ? null : hit(event);
    if (canvas.style) canvas.style.cursor = item || (!view.overlay && state.phase !== 'fight') ? 'pointer' : 'default';
    canvas.title = item?.hint ?? '';
    if (view.hover !== item?.action) {
      if (item && event.pointerType !== 'touch' && (view.overlay || state.phase !== 'fight' || item.hint)) {
        audio()?.playUI?.('hover');
      }
      view.hover = item?.action;
      draw();
    }
  }

  function click(event) {
    if (stopped || !state) return;
    const action = hit(event)?.action;
    if (['sound', 'music', 'motion', 'guide', 'records', 'close', 'menu'].includes(action)) {
      control(action);
      return;
    }
    if (view.overlay || (!action && state.phase === 'fight')) return;
    const eventKey = state.phase === 'fight' ? action : 'Enter';
    if (!beforeInput({ key: eventKey })) return;
    const outcome = handleKeyInput(state, eventKey, words, state.fightMs);
    if (outcome.handled) afterInput(outcome);
  }

  function listen(element, type, handler) {
    if (!element?.addEventListener) return;
    element.addEventListener(type, handler);
    listeners.push(() => element.removeEventListener?.(type, handler));
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    cancel();
    listeners.forEach(detach => detach());
    bank?.dispose?.();
    music.stop();
  }

  renderStatus(ctx, 'Loading word list...', canvas.width, canvas.height);
  const ready = (async () => {
    try {
      words = await loadWordList(fetchFn, wordsUrl);
    } catch (err) {
      if (!stopped) renderStatus(ctx, err?.message ?? String(err), canvas.width, canvas.height, true);
      throw err;
    }
    if (stopped) return;
    state = createRunState();
    phaseStart = nowFn();
    listeners.push(attachKeyboard(target, beforeInput, words, afterInput, () => state.fightMs));
    listen(canvas, 'click', click);
    listen(canvas, 'pointermove', hover);
    listen(canvas, 'pointerleave', hover);
    listen(target, 'blur', pause);
    listen(target?.document, 'visibilitychange', () => {
      if (target.document.hidden) pause();
      syncMusic();
    });
    draw();
    schedule();
  })();

  return { stop, getState: () => state, ready };
}
