import { describe, expect, it, vi } from 'vitest';
import { Round } from '../src/sim/round';
import { EVERY_ARENA, four, rideRound, steps } from './rivals';

// Whole rounds take a while on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it.each(['apprentice', 'glazier', 'master'] as const)('%s spreads out at the start', (level) => {
    const ROUNDS = 12;
    let out = 0;
    let nearest = 0;
    for (let seed = 0; seed < ROUNDS; seed++) {
      const riders = four(level, seed);
      const round = new Round(arena, 4);
      for (let i = 0; i < steps(2.5); i++) round.step(riders.map((r, id) => r.think(round, id)));
      out += round.riders.filter((r) => !r.alive).length;
      nearest += Math.min(
        ...round.riders.flatMap((a) =>
          round.riders.filter((b) => a !== b).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
        ),
      );
    }
    // A slip now and then is human. Four riders bunching up is not.
    expect(out / (ROUNDS * 4)).toBeLessThan(0.07);
    expect(nearest / ROUNDS).toBeGreaterThan(120);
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
