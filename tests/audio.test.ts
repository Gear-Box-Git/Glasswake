import { beforeAll, describe, expect, it } from 'vitest';
import { type Bank, LOOPS, makeSound, SOUND_NAMES } from '../src/audio/bank';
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
    /** Names of the sounds going right now. */
    const heard = () =>
      [...engine.player.playing].map((s) => {
        const data = s.buffer!.getChannelData(0);
        return SOUND_NAMES.find(
          (n) => bank[n].length === data.length && bank[n][999] === data[999],
        );
      });
    return { engine, match, scene, run, heard };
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
