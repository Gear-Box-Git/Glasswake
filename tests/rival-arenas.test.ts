import { describe, expect, it, vi } from 'vitest';
import { Round } from '../src/sim/round';
import { EVERY_ARENA, four, rideRound, steps } from './rivals';

// Whole rounds take a while on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it.each(['apprentice', 'glazier', 'master'] as const)('%s spreads out at the start', (level) => {
    const ROUNDS = 20;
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
    // A beginner slips now and then in a cramped arena. The others should not.
    expect(out / (ROUNDS * 4)).toBeLessThan(level === 'apprentice' ? 0.12 : 0.05);
    expect(nearest / ROUNDS).toBeGreaterThan(100);
  });
});
