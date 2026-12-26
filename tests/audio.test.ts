import { beforeAll, describe, expect, it } from 'vitest';
import { type Bank, LOOPS, makeSound, SOUND_NAMES, type SoundName } from '../src/audio/bank';
import { SoundEngine } from '../src/audio/engine';
import { CEILING, safetyCurve } from '../src/audio/mixer';
import {
  COUNT_STEPS,
  MENU_LENGTH,
  menuNotes,
  RIDE_LENGTH,
  RIDE_SECTIONS,
  RIDE_STEP,
  rideLevel,
  rideNotes,
  TOP_LEVEL,
} from '../src/audio/score';
import { changeVolumes, DEFAULT_VOLUMES } from '../src/audio/sound';
import { SIM } from '../src/sim/config';
import { Match } from '../src/sim/match';
import { Round } from '../src/sim/round';
import { FakeAudio } from './fake-audio';
import { field } from './helpers';

const bank = {} as Bank;
beforeAll(() => {
  for (const name of SOUND_NAMES) bank[name] = makeSound(name);
});

describe('made sounds', () => {
  it('are loud enough to hear, never clip and hold no bad numbers', () => {
    for (const name of SOUND_NAMES) {
      let peak = 0;
      for (const v of bank[name]) peak = Math.max(peak, Number.isFinite(v) ? Math.abs(v) : 99);
      expect(peak, name).toBeGreaterThan(0.2);
      expect(peak, name).toBeLessThanOrEqual(0.91);
    }
  });

  it('start and end without a click', () => {
    for (const name of SOUND_NAMES) {
      const data = bank[name];
      const jump = (a: number, b: number) => Math.abs(data[a]! - data[b]!);
      if (LOOPS.includes(name)) {
        let steepest = 0;
        for (let i = 1; i < data.length; i++) steepest = Math.max(steepest, jump(i, i - 1));
        expect(jump(0, data.length - 1), name).toBeLessThanOrEqual(steepest);
      } else {
        expect(Math.abs(data[0]!), name).toBeLessThan(0.02);
        expect(Math.abs(data.at(-1)!), name).toBeLessThan(0.001);
      }
    }
  });

  it('come out the same every time', () => {
    expect(makeSound('crash1')).toEqual(bank.crash1);
  });
});

describe('music', () => {
  it('fits the count-in to the countdown exactly', () => {
    expect(COUNT_STEPS * RIDE_STEP).toBeCloseTo(SIM.match.countdown, 6);
  });

  it('fills out with every level', () => {
    const notes = (level: number) => {
      let count = 0;
      for (let s = 0; s < RIDE_LENGTH; s++) count += rideNotes(s, level).length;
      return count;
    };
    for (let level = 1; level <= TOP_LEVEL; level++)
      expect(notes(level)).toBeGreaterThan(notes(level - 1));
  });

  it('builds as riders go out, and as a round drags on', () => {
    const round = new Round(field, 4);
    expect(rideLevel(round)).toBe(0);
    round.riders[0]!.alive = false;
    expect(rideLevel(round)).toBe(1);
    round.riders[1]!.alive = false;
    expect(rideLevel(round)).toBe(2);
    round.time = SIM.surge.start + 1;
    expect(rideLevel(round)).toBe(TOP_LEVEL);
  });

  it('holds no long tune note a half step above a note of the chord', () => {
    for (const { chords, tune } of RIDE_SECTIONS)
      for (const [step, midi, length] of tune) {
        if (length < 8) continue;
        const { bass, notes } = chords[Math.floor(step / 32)]!;
        for (const n of [bass, ...notes]) expect((midi - n) % 12, `step ${step}`).not.toBe(1);
      }
  });

  it('never stacks up more notes than the mix has room for', () => {
    const loudest = (length: number, notes: (step: number) => { gain: number }[]) => {
      let top = 0;
      for (let s = 0; s < length; s++)
        top = Math.max(
          top,
          notes(s).reduce((sum, n) => sum + n.gain, 0),
        );
      return top;
    };
    expect(loudest(RIDE_LENGTH, (s) => rideNotes(s, TOP_LEVEL))).toBeLessThan(2.6);
    expect(loudest(MENU_LENGTH, menuNotes)).toBeLessThan(2.6);
  });
});

describe('volumes', () => {
  it('keeps sliders between 0 and 1 and ignores damaged values', () => {
    const odd = { effects: 7, music: Number.NaN };
    expect(changeVolumes(DEFAULT_VOLUMES, odd)).toEqual({ ...DEFAULT_VOLUMES, effects: 1 });
    expect(changeVolumes(DEFAULT_VOLUMES, { muted: true })).toEqual({
      ...DEFAULT_VOLUMES,
      muted: true,
    });
  });
});

describe('safety curve', () => {
  it('leaves normal levels alone and never passes the ceiling', () => {
    const curve = safetyCurve();
    const middle = (curve.length - 1) / 2;
    const at = (x: number) => curve[Math.round(middle + (x / 4) * middle)]!;
    expect(at(0.5)).toBeCloseTo(0.5, 5);
    expect(Math.max(...curve)).toBeLessThanOrEqual(CEILING);
    expect(Math.min(...curve)).toBeGreaterThanOrEqual(-CEILING);
  });
});

describe('engine', () => {
  const start = (riders = 4) => {
    const audio = new FakeAudio();
    const engine = new SoundEngine(audio.context, bank);
    const match = new Match({ arena: field, riders, seed: 1 });
    const scene = { match: match as Match | null, humans: [0], paused: false };
    /** Run the game and its sound together, a frame at a time. */
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        audio.advance(1 / 60);
        if (scene.match && !scene.paused)
          for (let s = 0; s < 2; s++) engine.handle(scene.match.step([]));
        engine.update(scene);
      }
    };
    /** Every sound going right now, with how loud it is by the time it leaves the game. */
    const sounds = () =>
      [...audio.sources].map((source) => {
        const data = source.buffer!.getChannelData(0);
        const same = (n: SoundName) => bank[n].length === data.length && bank[n][999] === data[999];
        const name = SOUND_NAMES.find(same)!;
        return { name, rate: source.playbackRate.value, loud: source.loudness() };
      });
    const heard = () => sounds().map((s) => s.name);
    const loudness = (name: SoundName) =>
      Math.max(0, ...sounds().flatMap((s) => (s.name === name ? [s.loud] : [])));
    return { engine, match, scene, run, sounds, heard, loudness };
  };
  const RIDE_LOOPS = ['hum', 'sing', 'grind'] as const;

  it('gives each living rider a ride sound, and takes it away when they crash', () => {
    const { match, run, heard } = start();
    run(SIM.match.countdown + 0.5);
    for (const name of RIDE_LOOPS) expect(heard().filter((n) => n === name)).toHaveLength(4);
    match.round.riders[2]!.x = -50;
    run(0.5);
    for (const name of RIDE_LOOPS) expect(heard().filter((n) => n === name)).toHaveLength(3);
  });

  it('falls silent when paused, and starts again afterwards', () => {
    const { scene, run, heard } = start();
    run(SIM.match.countdown + 3);
    scene.paused = true;
    run(3);
    expect(heard()).toEqual([]);
    scene.paused = false;
    run(0.5);
    expect(heard()).toContain('hum');
    expect(heard()).toContain('pad');
  });

  it('leaves nothing of a match behind, and brings the menu music back', () => {
    const { match, run, heard } = start(2);
    for (let round = 0; round < 3; round++) {
      while (match.phase !== 'riding') run(0.1);
      match.round.riders[1]!.x = -50;
      run(0.1);
    }
    expect(match.phase).toBe('matchOver');
    run(2);
    expect(heard()).toEqual(['matchWin']);
    run(4);
    expect(heard()).toContain('pad');
    for (const name of RIDE_LOOPS) expect(heard()).not.toContain(name);
  });

  it('counts three times before each round', () => {
    const { engine, run } = start();
    let counts = 0;
    const play = engine.player.play.bind(engine.player);
    engine.player.play = (name, options) => {
      if (name === 'count') counts++;
      return play(name, options);
    };
    run(SIM.match.countdown + 1);
    expect(counts).toBe(3);
  });

  it('plays refused presses for people only', () => {
    const { engine, run, heard } = start();
    run(SIM.match.countdown + 0.5);
    engine.handle([{ type: 'pinchRefused', rider: 1 }]);
    expect(heard()).not.toContain('refused');
    engine.handle([{ type: 'pinchRefused', rider: 0 }]);
    expect(heard()).toContain('refused');
  });

  it('silences the ride but not menu blips while paused', () => {
    const { engine, match, scene, run, loudness } = start();
    run(SIM.match.countdown + 1);
    match.round.riders[2]!.x = -50;
    run(0.1);
    expect(loudness('crash3')).toBeGreaterThan(0.1);
    scene.paused = true;
    run(0.1);
    expect(loudness('crash3')).toBe(0);
    engine.menu('move');
    expect(loudness('menuMove')).toBeGreaterThan(0.1);
  });

  it('carries the music on from the chord it was paused in', () => {
    const { scene, run, sounds } = start();
    const chord = () =>
      sounds()
        .filter((s) => s.name === 'pad')
        .map((s) => s.rate)
        .sort();
    run(SIM.match.countdown + 1);
    const first = chord();
    run(3.5);
    const second = chord();
    expect(second).not.toEqual(first);
    scene.paused = true;
    run(2);
    scene.paused = false;
    run(0.3);
    expect(chord()).toEqual(second);
  });

  it('follows speed and glow', () => {
    const { match, run, sounds, loudness } = start();
    run(SIM.match.countdown + 0.5);
    const [rider] = match.round.riders;
    const hum = () => Math.max(...sounds().flatMap((s) => (s.name === 'hum' ? [s.rate] : [])));
    const slow = hum();
    expect(loudness('hum')).toBeGreaterThan(0.03);
    expect(loudness('sing')).toBe(0);
    expect(loudness('grind')).toBe(0);
    // Glow is worked out afresh every step, so hold it in place.
    Object.defineProperty(rider, 'ownGlow', { get: () => 1, set: () => {} });
    Object.defineProperty(rider, 'rivalGlow', { get: () => 0.5, set: () => {} });
    run(0.5);
    expect(loudness('sing')).toBeGreaterThan(0.015);
    expect(loudness('grind')).toBeGreaterThan(0.015);
    expect(hum()).toBeGreaterThan(slow);
  });

  it('obeys each volume and mute', () => {
    const { engine, run, loudness } = start();
    run(SIM.match.countdown + 0.5);
    const hum = loudness('hum');
    const pad = loudness('pad');
    expect(pad).toBeGreaterThan(0);
    engine.setVolumes({ music: 0 });
    expect(loudness('pad')).toBe(0);
    expect(loudness('hum')).toBe(hum);
    engine.setVolumes({ music: DEFAULT_VOLUMES.music, effects: 0 });
    expect(loudness('pad')).toBe(pad);
    expect(loudness('hum')).toBe(0);
    engine.setVolumes({ effects: 1, muted: true });
    expect(loudness('pad') + loudness('hum')).toBe(0);
    engine.setVolumes({ muted: false });
    expect(loudness('hum')).toBeGreaterThan(hum);
  });

  it('cuts the closing tune short for a rematch, and counts it in from three', () => {
    const { match, scene, run, heard } = start(2);
    match.scores[0] = 2;
    run(SIM.match.countdown + 0.2);
    match.round.riders[1]!.x = -50;
    run(0.5);
    expect(heard()).toContain('matchWin');
    scene.match = new Match({ arena: field, riders: 2, seed: 2 });
    run(0.4);
    expect(heard()).not.toContain('matchWin');
    expect(heard()).toContain('count');
    // Leave during the first count. The next match must still count it.
    scene.match = null;
    run(1);
    scene.match = new Match({ arena: field, riders: 2, seed: 3 });
    run(0.1);
    expect(heard()).toContain('count');
  });

  it('is not turned down by a rival doing the same thing', () => {
    const { engine, run, loudness } = start();
    run(SIM.match.countdown + 0.5);
    engine.handle([{ type: 'breakReady', rider: 0 }]);
    const alone = loudness('breakReady');
    run(2);
    engine.handle([1, 2, 0].map((rider) => ({ type: 'breakReady', rider })));
    expect(loudness('breakReady')).toBe(alone);
  });

  it('does not pile up notes after a stall', () => {
    const audio = new FakeAudio();
    const engine = new SoundEngine(audio.context, bank);
    const scene = { match: null, humans: [], paused: false };
    engine.update(scene);
    audio.advance(60);
    engine.update(scene);
    expect(engine.player.playing.size).toBeLessThan(15);
  });
});
