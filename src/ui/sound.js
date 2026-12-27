/**
 * Resolve the browser's default Web Audio API factory when available.
 *
 * @returns {(() => AudioContext) | null} Factory creating an AudioContext, or null if unsupported.
 */
function getDefaultAudioContextFactory() {
  const scope = typeof window !== 'undefined' ? window : globalThis;
  const AudioCtx = scope?.AudioContext || scope?.webkitAudioContext;
  return typeof AudioCtx === 'function' ? () => new AudioCtx() : null;
}

/**
 * Safely instantiate an AudioContext from a factory (or constructor fallback).
 *
 * @param {Function} factory AudioContext factory function.
 * @returns {AudioContext | null} Created AudioContext or null on error/unavailability.
 */
function createContextSafely(factory) {
  try {
    return factory();
  } catch (err) {
    if (err instanceof TypeError && /without ['"]?new['"]?/i.test(err.message)) {
      try {
        return new factory();
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Create a procedural Web Audio sound controller for Inkbound.
 * Falls back cleanly to no-op methods if Web Audio is unavailable or throws.
 *
 * @param {(() => AudioContext) | null} [audioContextFactory] Optional AudioContext factory for testing.
 * @returns {{
 *   unlock: () => void,
 *   playType: () => void,
 *   playJam: () => void,
 *   playCracked: () => void,
 *   playAccept: () => void,
 *   playReject: () => void,
 *   playRepair: () => void,
 *   playHit: () => void,
 *   playVictory: () => void,
 *   playDefeat: () => void,
 * }} Sound controller API.
 */
export function createSoundController(audioContextFactory) {
  const factory =
    audioContextFactory === undefined ? getDefaultAudioContextFactory() : audioContextFactory;

  let context = null;
  let unavailable = typeof factory !== 'function';

  /**
   * Lazily initialize and validate the AudioContext.
   *
   * @returns {AudioContext | null} Active AudioContext or null when unavailable.
   */
  function ensureContext() {
    if (unavailable) {
      return null;
    }
    if (context) {
      return context;
    }

    const created = createContextSafely(factory);
    if (
      !created ||
      typeof created.createOscillator !== 'function' ||
      typeof created.createGain !== 'function'
    ) {
      unavailable = true;
      return null;
    }

    context = created;
    return context;
  }

  /**
   * Attempt to resume a suspended AudioContext inside a user gesture.
   *
   * @param {AudioContext} ctx AudioContext instance.
   */
  function resumeIfSuspended(ctx) {
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        Promise.resolve(ctx.resume()).catch(() => {});
      }
    } catch {
      // Ignore audio resume errors in restricted environments.
    }
  }

  /**
   * Schedule a single synthesized oscillator envelope.
   *
   * @param {{ type?: OscillatorType, freq: number, endFreq?: number, duration: number, delay?: number, volume?: number }} spec Tone specification.
   */
  function playTone(spec) {
    const ctx = ensureContext();
    if (!ctx) {
      return;
    }

    resumeIfSuspended(ctx);

    try {
      const now =
        typeof ctx.currentTime === 'number' && Number.isFinite(ctx.currentTime)
          ? ctx.currentTime
          : 0;
      const start = now + (spec.delay ?? 0);
      const end = start + Math.max(0.01, spec.duration);
      const volume = Math.max(0.0001, spec.volume ?? 0.08);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (!osc || !gain) {
        return;
      }

      osc.type = spec.type ?? 'triangle';
      osc.frequency?.setValueAtTime?.(spec.freq, start);
      if (typeof spec.endFreq === 'number' && spec.endFreq > 0) {
        osc.frequency?.exponentialRampToValueAtTime?.(spec.endFreq, end);
      }

      gain.gain?.setValueAtTime?.(volume, start);
      gain.gain?.exponentialRampToValueAtTime?.(0.0001, end);

      osc.connect?.(gain);
      gain.connect?.(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect?.();
          gain.disconnect?.();
        } catch {
          // Ignore disconnect errors.
        }
      };

      osc.start?.(start);
      osc.stop?.(end);
    } catch {
      // Keep sound playback strictly non-fatal.
    }
  }

  /**
   * Schedule a short sequence of tones.
   *
   * @param {Array<{ type?: OscillatorType, freq: number, endFreq?: number, duration: number, delay?: number, volume?: number }>} notes Note specifications.
   */
  function playSequence(notes) {
    for (const note of notes) {
      playTone(note);
    }
  }

  return {
    /** Unlock and resume audio playback after a user gesture. */
    unlock() {
      const ctx = ensureContext();
      if (ctx) {
        resumeIfSuspended(ctx);
      }
    },

    /** Crisp typewriter key tap for letter/backspace input. */
    playType() {
      playTone({ type: 'triangle', freq: 520, endFreq: 180, duration: 0.035, volume: 0.07 });
    },

    /** Dull mechanical thud when hitting or breaking a jammed key. */
    playJam() {
      playTone({ type: 'sawtooth', freq: 130, endFreq: 65, duration: 0.09, volume: 0.13 });
    },

    /** Brittle metallic fracture chirp when a key reaches cracked threshold. */
    playCracked() {
      playSequence([
        { type: 'triangle', freq: 960, endFreq: 420, duration: 0.06, volume: 0.09 },
        { type: 'square', freq: 620, endFreq: 310, duration: 0.05, delay: 0.03, volume: 0.05 },
      ]);
    },

    /** Ascending two-note chime when a valid word is accepted. */
    playAccept() {
      playSequence([
        { type: 'triangle', freq: 440, duration: 0.055, volume: 0.09 },
        { type: 'triangle', freq: 659.25, duration: 0.08, delay: 0.05, volume: 0.09 },
      ]);
    },

    /** Low muted buzz when a submitted word is rejected. */
    playReject() {
      playSequence([
        { type: 'sawtooth', freq: 195, endFreq: 155, duration: 0.07, volume: 0.08 },
        { type: 'sawtooth', freq: 155, endFreq: 120, duration: 0.09, delay: 0.07, volume: 0.08 },
      ]);
    },

    /** Bright three-note arpeggio when a 5th combo step repairs a key. */
    playRepair() {
      playSequence([
        { type: 'sine', freq: 523.25, duration: 0.07, volume: 0.09 },
        { type: 'sine', freq: 659.25, duration: 0.07, delay: 0.055, volume: 0.09 },
        { type: 'sine', freq: 783.99, duration: 0.11, delay: 0.11, volume: 0.1 },
      ]);
    },

    /** Heavy ink-impact thud when an unblocked monster attack lands. */
    playHit() {
      playSequence([
        { type: 'sawtooth', freq: 145, endFreq: 48, duration: 0.2, volume: 0.14 },
        { type: 'sine', freq: 95, endFreq: 40, duration: 0.22, volume: 0.15 },
      ]);
    },

    /** Triumphant ascending fanfare on winning the run. */
    playVictory() {
      playSequence([
        { type: 'triangle', freq: 523.25, duration: 0.1, delay: 0, volume: 0.1 },
        { type: 'triangle', freq: 659.25, duration: 0.1, delay: 0.09, volume: 0.1 },
        { type: 'triangle', freq: 783.99, duration: 0.1, delay: 0.18, volume: 0.1 },
        { type: 'triangle', freq: 1046.5, duration: 0.24, delay: 0.27, volume: 0.12 },
      ]);
    },

    /** Somber descending cadence on losing the run. */
    playDefeat() {
      playSequence([
        { type: 'sawtooth', freq: 329.63, duration: 0.14, delay: 0, volume: 0.09 },
        { type: 'sawtooth', freq: 293.66, duration: 0.14, delay: 0.13, volume: 0.09 },
        { type: 'sawtooth', freq: 261.63, duration: 0.14, delay: 0.26, volume: 0.09 },
        { type: 'sawtooth', freq: 220, endFreq: 165, duration: 0.28, delay: 0.39, volume: 0.1 },
      ]);
    },
  };
}
