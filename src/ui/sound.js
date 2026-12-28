function getDefaultAudioContextFactory() {
  const scope = typeof window !== 'undefined' ? window : globalThis;
  const AudioCtx = scope?.AudioContext || scope?.webkitAudioContext;
  return typeof AudioCtx === 'function' ? () => new AudioCtx() : null;
}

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

export function createSoundController(audioContextFactory) {
  const factory =
    audioContextFactory === undefined ? getDefaultAudioContextFactory() : audioContextFactory;

  let context = null;
  let unavailable = typeof factory !== 'function';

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

  function resumeIfSuspended(ctx) {
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        Promise.resolve(ctx.resume()).catch(() => {});
      }
    } catch {
    }
  }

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
        }
      };

      osc.start?.(start);
      osc.stop?.(end);
    } catch {
    }
  }

  function playSequence(notes) {
    for (const note of notes) {
      playTone(note);
    }
  }

  return {
    unlock() {
      const ctx = ensureContext();
      if (ctx) {
        resumeIfSuspended(ctx);
      }
    },

    playType() {
      playTone({ type: 'triangle', freq: 520, endFreq: 180, duration: 0.035, volume: 0.07 });
    },

    playJam() {
      playTone({ type: 'sawtooth', freq: 130, endFreq: 65, duration: 0.09, volume: 0.13 });
    },

    playCracked() {
      playSequence([
        { type: 'triangle', freq: 960, endFreq: 420, duration: 0.06, volume: 0.09 },
        { type: 'square', freq: 620, endFreq: 310, duration: 0.05, delay: 0.03, volume: 0.05 },
      ]);
    },

    playAccept() {
      playSequence([
        { type: 'triangle', freq: 440, duration: 0.055, volume: 0.09 },
        { type: 'triangle', freq: 659.25, duration: 0.08, delay: 0.05, volume: 0.09 },
      ]);
    },

    playReject() {
      playSequence([
        { type: 'sawtooth', freq: 195, endFreq: 155, duration: 0.07, volume: 0.08 },
        { type: 'sawtooth', freq: 155, endFreq: 120, duration: 0.09, delay: 0.07, volume: 0.08 },
      ]);
    },

    playRepair() {
      playSequence([
        { type: 'sine', freq: 523.25, duration: 0.07, volume: 0.09 },
        { type: 'sine', freq: 659.25, duration: 0.07, delay: 0.055, volume: 0.09 },
        { type: 'sine', freq: 783.99, duration: 0.11, delay: 0.11, volume: 0.1 },
      ]);
    },

    playHit() {
      playSequence([
        { type: 'sawtooth', freq: 145, endFreq: 48, duration: 0.2, volume: 0.14 },
        { type: 'sine', freq: 95, endFreq: 40, duration: 0.22, volume: 0.15 },
      ]);
    },

    playVictory() {
      playSequence([
        { type: 'triangle', freq: 523.25, duration: 0.1, delay: 0, volume: 0.1 },
        { type: 'triangle', freq: 659.25, duration: 0.1, delay: 0.09, volume: 0.1 },
        { type: 'triangle', freq: 783.99, duration: 0.1, delay: 0.18, volume: 0.1 },
        { type: 'triangle', freq: 1046.5, duration: 0.24, delay: 0.27, volume: 0.12 },
      ]);
    },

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
