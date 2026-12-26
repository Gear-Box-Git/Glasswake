import { describe, expect, it, vi } from 'vitest';
import { RIVAL_LEVELS } from '../src/ai/levels';
import { Rival } from '../src/ai/rival';
import { ARENAS } from '../src/sim/arenas';
import { RIVALS, SIM } from '../src/sim/config';
import { Round } from '../src/sim/round';
import type { GameEvent } from '../src/sim/types';
import { ofType, press } from './helpers';
import { EVERY_ARENA, rideRound, steps } from './rivals';

// Whole rounds take a while on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

const four = (level: keyof typeof RIVALS, seed: number) =>
  [0, 1, 2, 3].map((i) => new Rival(seed * 10 + i, RIVALS[level]));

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

it('does not know what another rider did until its reaction time has passed', () => {
  const { reaction } = RIVALS.master;
  const watch = (swerve: number) => {
    const round = new Round(ARENAS[0]!, 2);
    // Riding at each other, so a swerve matters.
    Object.assign(round.riders[1]!, { x: 1250, y: 330, heading: Math.PI });
    const rival = new Rival(5, RIVALS.master);
    const steers: number[] = [];
    for (let i = 0; i < steps(1.5 + reaction * 3); i++) {
      const input = rival.think(round, 0);
      steers.push(input.steer);
      round.step([input, press({ steer: i < steps(1.5) ? 0 : swerve })]);
    }
    return steers;
  };
  const left = watch(-1);
  const right = watch(1);
  const unaware = steps(1.5 + reaction);
  expect(left.slice(0, unaware)).toEqual(right.slice(0, unaware));
  expect(left).not.toEqual(right);
});

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it.each(['glazier', 'master'] as const)('%s spreads out and stays up at the start', (level) => {
    for (let seed = 0; seed < 10; seed++) {
      const riders = four(level, seed);
      const round = new Round(arena, 4);
      for (let i = 0; i < steps(2.5); i++) round.step(riders.map((r, id) => r.think(round, id)));
      expect(round.riders.filter((r) => r.alive)).toHaveLength(4);
    }
  });

  it('rarely has two rivals hunting the same rider', () => {
    let hunting = 0;
    let shared = 0;
    for (let seed = 0; seed < 8; seed++) {
      const riders = four('master', seed);
      rideRound(arena, riders, seed, (round) => {
        const targets = riders.flatMap((r, i) =>
          round.riders[i]!.alive && r.target !== null ? [r.target] : [],
        );
        if (targets.length > 0) hunting++;
        if (new Set(targets).size < targets.length) shared++;
      });
    }
    expect(hunting).toBeGreaterThan(0);
    expect(shared / hunting).toBeLessThan(0.05);
  });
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
