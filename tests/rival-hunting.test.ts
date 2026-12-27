import { describe, expect, it } from 'vitest';
import { EVERY_ARENA, four, rideRound } from './rivals';

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it('rarely has two rivals hunting the same rider', { timeout: 60_000 }, () => {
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
