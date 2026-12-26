import { describe, expect, it, vi } from 'vitest';
import { RIVAL_LEVELS } from '../src/ai/levels';
import { Rival } from '../src/ai/rival';
import { ARENAS } from '../src/sim/arenas';
import { RIVALS, SIM } from '../src/sim/config';
import { Round } from '../src/sim/round';
import type { GameEvent } from '../src/sim/types';
import { addWall, ofType, press } from './helpers';
import { four, rideRound, steps } from './rivals';

// Whole rounds take a while on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

it('lists at least three levels for the menu', () => {
  expect(RIVAL_LEVELS.length).toBeGreaterThanOrEqual(3);
  expect(new Set(RIVAL_LEVELS.map((l) => l.name)).size).toBe(RIVAL_LEVELS.length);
});

it('rides the same round from the same seed', () => {
  const ride = () => {
    const events: GameEvent[] = [];
    const round = rideRound(ARENAS[0]!, four('master', 3), 0, (_, e) => events.push(...e));
    return { events, time: round.time };
  };
  expect(ride()).toEqual(ride());
});

describe('sees others only after its reaction time', () => {
  const { reaction } = RIVALS.master;
  /** When something happens, and the steps before anyone could have noticed it. */
  const AT = 1.5;
  const unaware = steps(AT + reaction);

  /** How one rival steers while `happen` runs before each step. The other rider is far away. */
  const watch = (seed: number, happen: (round: Round, step: number) => void, swerve = 0) => {
    const round = new Round(ARENAS[0]!, 2);
    // Riding at each other, so what the other one does matters.
    Object.assign(round.riders[1]!, { x: 1250, y: 330, heading: Math.PI });
    const rival = new Rival(seed, RIVALS.master);
    const steers: number[] = [];
    for (let i = 0; i < unaware + steps(0.6) && round.riders[0]!.alive; i++) {
      happen(round, i);
      const input = rival.think(round, 0);
      steers.push(input.steer);
      round.step([input, press({ steer: i < steps(AT) ? 0 : swerve })]);
    }
    return steers;
  };

  /** Nothing changes before the reaction time, for any seed, and something does after it. */
  const expectLate = (one: (seed: number) => number[], two: (seed: number) => number[]) => {
    let noticed = 0;
    for (let seed = 0; seed < 25; seed++) {
      const a = one(seed);
      const b = two(seed);
      expect(a.slice(0, unaware)).toEqual(b.slice(0, unaware));
      if (a.some((steer, i) => steer !== b[i])) noticed++;
    }
    expect(noticed).toBeGreaterThan(5);
  };

  it('when they turn', () => {
    const nothing = () => {};
    expectLate(
      (seed) => watch(seed, nothing, -1),
      (seed) => watch(seed, nothing, 1),
    );
  });

  it('when they lay wall', () => {
    const lay = (round: Round, step: number) => {
      if (step !== steps(AT)) return;
      const { x, y, travelled } = round.riders[1]!;
      // A wall from the other rider across the way, as new as their wheel.
      round.walls.add({
        owner: 1,
        ax: 640,
        ay: 200,
        bx: 640,
        by: 420,
        s0: travelled,
        s1: travelled + 1,
      });
      expect(Math.hypot(x - 640, y - 300)).toBeGreaterThan(100);
    };
    expectLate(
      (seed) => watch(seed, () => {}),
      (seed) => watch(seed, lay),
    );
  });

  it('when they shatter a wall', () => {
    const wall = (round: Round, step: number) => {
      if (step === 0) addWall(round, 1, 760, 90, 760, 800);
    };
    const smash = (round: Round, step: number) => {
      wall(round, step);
      if (step === steps(AT)) round.walls.cutLane(860, 300, Math.PI, 270, 100);
    };
    expectLate(
      (seed) => watch(seed, wall),
      (seed) => watch(seed, smash),
    );
  });
});

it('takes more floor from the rider it hunts than a rival that never hunts would', () => {
  const lasts = (aggression: number) => {
    let time = 0;
    for (let seed = 0; seed < 30; seed++) {
      const prey = new Rival(seed, RIVALS.apprentice);
      const hunter = new Rival(seed + 500, { ...RIVALS.master, aggression });
      time += rideRound(ARENAS[0]!, [prey, hunter], seed).time;
    }
    return time / 30;
  };
  expect(lasts(RIVALS.master.aggression)).toBeLessThan(lasts(0));
});

it('rides its own glow more when it likes to', () => {
  const inGlow = (level: keyof typeof RIVALS) => {
    let glowing = 0;
    let count = 0;
    for (let seed = 0; seed < 15; seed++)
      rideRound(
        ARENAS[0]!,
        [0, 1].map((i) => new Rival(seed * 10 + i, RIVALS[level])),
        seed,
        (round) => {
          for (const r of round.riders) {
            if (r.ownGlow > 0.3) glowing++;
            count++;
          }
        },
      );
    return glowing / count;
  };
  expect(inGlow('glazier')).toBeGreaterThan(inGlow('apprentice') * 1.5);
});

it('uses gaps and Break, and hardly ever presses Break for nothing', () => {
  const events: GameEvent[] = [];
  for (let seed = 0; seed < 6; seed++)
    for (const level of ['glazier', 'master'] as const)
      rideRound(ARENAS[0]!, four(level, seed), seed, (_, e) => events.push(...e));
  const breaks = ofType(events, 'break').length;
  expect(ofType(events, 'pinchStart').length).toBeGreaterThan(20);
  expect(breaks).toBeGreaterThan(5);
  expect(ofType(events, 'breakRefused').length).toBeLessThan(breaks / 4);
});

it('lets four rivals think well within a simulation step', () => {
  let taken = 0;
  let count = 0;
  for (let seed = 0; seed < 4; seed++) {
    const riders = four('master', seed);
    const start = performance.now();
    const round = rideRound(ARENAS[0]!, riders, seed);
    taken += performance.now() - start;
    count += round.time / SIM.dt;
  }
  expect(taken / count).toBeLessThan(1);
});
