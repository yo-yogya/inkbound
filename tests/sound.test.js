import { describe, it, expect, vi } from 'vitest';
import { createMusic, createSoundController } from '../src/ui/sound.js';

const ALL_SOUND_METHODS = [
  'unlock',
  'playUI',
  'playType',
  'playJam',
  'playCracked',
  'playAccept',
  'playReject',
  'playRepair',
  'playAlert',
  'playHit',
  'playVictory',
  'playDefeat',
];

function createMockAudioContext(initialState = 'suspended') {
  const oscillators = [];
  const gains = [];
  const destination = { type: 'destination' };

  const ctx = {
    state: initialState,
    currentTime: 2.5,
    destination,
    resume: vi.fn(async () => {
      ctx.state = 'running';
    }),
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'sine',
        onended: null,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }),
    createGain: vi.fn(() => {
      const gain = {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }),
    getRecorded: () => ({ oscillators, gains }),
  };

  return ctx;
}

describe('Phase 2 sound controller (src/ui/sound.js)', () => {
  describe('when AudioContext is unavailable', () => {
    it('executes all sound methods as safe no-ops when omitted in Node', () => {
      expect(typeof window).toBe('undefined');
      expect(typeof globalThis.AudioContext).toBe('undefined');

      const sound = createSoundController();
      expect(Object.keys(sound)).toEqual(ALL_SOUND_METHODS);

      for (const method of ALL_SOUND_METHODS) {
        expect(() => sound[method]()).not.toThrow();
      }
    });

    it('executes all sound methods as safe no-ops when factory is null or non-function', () => {
      for (const badFactory of [null, false, 123, {}]) {
        const sound = createSoundController(badFactory);
        for (const method of ALL_SOUND_METHODS) {
          expect(() => sound[method]()).not.toThrow();
        }
      }
    });

    it('executes all sound methods as safe no-ops when factory throws an error', () => {
      const throwingFactory = vi.fn(() => {
        throw new Error('AudioContext blocked by autoplay policy');
      });

      const sound = createSoundController(throwingFactory);
      expect(throwingFactory).not.toHaveBeenCalled();

      for (const method of ALL_SOUND_METHODS) {
        expect(() => sound[method]()).not.toThrow();
      }

      expect(throwingFactory).toHaveBeenCalledTimes(1);
    });

    it('executes all sound methods as safe no-ops when factory returns an incomplete context', () => {
      const incompleteFactory = vi.fn(() => ({ state: 'running' }));
      const sound = createSoundController(incompleteFactory);

      for (const method of ALL_SOUND_METHODS) {
        expect(() => sound[method]()).not.toThrow();
      }

      expect(incompleteFactory).toHaveBeenCalledTimes(1);
    });
  });

  describe('with a mock AudioContext factory', () => {
    it('lazily initializes the context and calls resume() in unlock() when suspended', async () => {
      const mockCtx = createMockAudioContext('suspended');
      const factory = vi.fn(() => mockCtx);

      const sound = createSoundController(factory);

      expect(factory).not.toHaveBeenCalled();
      expect(mockCtx.resume).not.toHaveBeenCalled();

      sound.unlock();
      expect(factory).toHaveBeenCalledTimes(1);
      expect(mockCtx.resume).toHaveBeenCalledTimes(1);

      await Promise.resolve();
      expect(mockCtx.state).toBe('running');

      sound.unlock();
      expect(factory).toHaveBeenCalledTimes(1);
      expect(mockCtx.resume).toHaveBeenCalledTimes(1);
    });

    it('handles rejected or throwing resume() gracefully during unlock()', async () => {
      const mockCtx = createMockAudioContext('suspended');
      mockCtx.resume = vi.fn(() => Promise.reject(new Error('NotAllowedError')));

      const sound = createSoundController(() => mockCtx);
      expect(() => sound.unlock()).not.toThrow();
      expect(mockCtx.resume).toHaveBeenCalledTimes(1);

      await Promise.resolve();

      mockCtx.resume = vi.fn(() => {
        throw new Error('Sync resume failure');
      });
      expect(() => sound.unlock()).not.toThrow();
      expect(() => sound.playType()).not.toThrow();
    });

    it('schedules oscillator and gain notes cleanly for every sound method', () => {
      const mockCtx = createMockAudioContext('suspended');
      const factory = vi.fn(() => mockCtx);
      const sound = createSoundController(factory);

      const expectedNoteCounts = [
        ['playUI', 1],
        ['playType', 1],
        ['playJam', 1],
        ['playCracked', 2],
        ['playAccept', 2],
        ['playReject', 2],
        ['playRepair', 3],
        ['playAlert', 2],
        ['playHit', 2],
        ['playVictory', 4],
        ['playDefeat', 4],
      ];

      let totalNotes = 0;

      for (const [method, expectedCount] of expectedNoteCounts) {
        const beforeOsc = mockCtx.createOscillator.mock.calls.length;
        const beforeGain = mockCtx.createGain.mock.calls.length;

        expect(() => sound[method]()).not.toThrow();

        const addedOsc = mockCtx.createOscillator.mock.calls.length - beforeOsc;
        const addedGain = mockCtx.createGain.mock.calls.length - beforeGain;

        expect(addedOsc).toBe(expectedCount);
        expect(addedGain).toBe(expectedCount);
        totalNotes += expectedCount;
      }

      expect(factory).toHaveBeenCalledTimes(1);
      expect(mockCtx.resume).toHaveBeenCalledTimes(1);

      const { oscillators, gains } = mockCtx.getRecorded();
      expect(oscillators).toHaveLength(totalNotes);
      expect(gains).toHaveLength(totalNotes);

      for (let i = 0; i < totalNotes; i += 1) {
        const osc = oscillators[i];
        const gain = gains[i];

        expect(osc.frequency.setValueAtTime).toHaveBeenCalledTimes(1);
        expect(gain.gain.setValueAtTime).toHaveBeenCalledTimes(1);
        expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledTimes(1);

        expect(osc.connect).toHaveBeenCalledWith(gain);
        expect(gain.connect).toHaveBeenCalledWith(mockCtx.destination);
        expect(osc.start).toHaveBeenCalledTimes(1);
        expect(osc.stop).toHaveBeenCalledTimes(1);

        const startAt = osc.start.mock.calls[0][0];
        const stopAt = osc.stop.mock.calls[0][0];
        expect(startAt).toBeGreaterThanOrEqual(mockCtx.currentTime);
        expect(stopAt).toBeGreaterThan(startAt);

        expect(typeof osc.onended).toBe('function');
        osc.onended();
        expect(osc.disconnect).toHaveBeenCalledTimes(1);
        expect(gain.disconnect).toHaveBeenCalledTimes(1);
      }
    });

    it('supports constructor-style AudioContext classes that require new', async () => {
      const createdInstances = [];

      class MockAudioContextClass {
        constructor() {
          const mock = createMockAudioContext('suspended');
          Object.assign(this, mock);
          this.resume = vi.fn(async () => {
            this.state = 'running';
          });
          createdInstances.push(this);
        }
      }

      const sound = createSoundController(MockAudioContextClass);
      expect(() => sound.unlock()).not.toThrow();
      await Promise.resolve();
      expect(() => sound.playAccept()).not.toThrow();

      expect(createdInstances).toHaveLength(1);
      expect(createdInstances[0].resume).toHaveBeenCalledTimes(1);
      expect(createdInstances[0].createOscillator).toHaveBeenCalledTimes(2);
      expect(createdInstances[0].createGain).toHaveBeenCalledTimes(2);
    });
  });
});
describe('Background music', () => {
  it('starts on demand, ducks and resumes the same looping track', () => {
    const track = {
      paused: true, currentTime: 12,
      play: vi.fn(async () => { track.paused = false; }),
      pause: vi.fn(() => { track.paused = true; }),
      removeAttribute: vi.fn(), load: vi.fn(),
    };
    const factory = vi.fn(() => track);
    const music = createMusic(factory);
    music.sync(false);
    expect(factory).not.toHaveBeenCalled();
    music.sync(true);
    expect(factory).toHaveBeenCalledWith('./music.mp3');
    expect(track.loop).toBe(true);
    const level = track.volume;
    music.sync(true, true);
    expect(track.volume).toBeLessThan(level);
    expect(track.play).toHaveBeenCalledTimes(1);
    music.sync(false);
    expect(track.paused).toBe(true);
    music.sync(true);
    expect(track.volume).toBe(level);
    expect(track.currentTime).toBe(12);
    expect(factory).toHaveBeenCalledTimes(1);
    music.stop();
    expect(track.removeAttribute).toHaveBeenCalledWith('src');
    expect(track.paused).toBe(true);
  });

  it('can retry after the browser blocks playback', async () => {
    const track = { paused: true, play: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValueOnce() };
    const music = createMusic(() => track);
    music.sync(true);
    await Promise.resolve();
    music.sync(true);
    expect(track.play).toHaveBeenCalledTimes(2);
  });
});
