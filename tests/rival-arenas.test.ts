import { describe, expect, it, vi } from 'vitest';
import { Round } from '../src/sim/round';
import { EVERY_ARENA, four, steps } from './rivals';

// Whole rounds take a while on a slow machine.
vi.setConfig({ testTimeout: 30_000 });

/** Arenas with room to spread out. In the others the shape decides how close riders come. */
const ROOMY = ['workshop-roof', 'kiln-walk', 'chimney-pots', 'lead-lines'];

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it.each(['apprentice', 'glazier', 'master'] as const)('%s spreads out at the start', (level) => {
    const ROUNDS = 20;
    let out = 0;
    let outLater = 0;
    const nearest: number[] = [];
    for (let seed = 0; seed < ROUNDS; seed++) {
      const riders = four(level, seed);
      const round = new Round(arena, 4);
      for (let i = 0; i < steps(2.5); i++) round.step(riders.map((r, id) => r.think(round, id)));
      out += round.riders.filter((r) => !r.alive).length;
      nearest.push(
        Math.min(
          ...round.riders.flatMap((a) =>
            round.riders.filter((b) => a !== b).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
          ),
        ),
      );
      // Riders from opposite sides meet a little later.
      for (let i = steps(2.5); i < steps(4); i++) {
        round.step(riders.map((r, id) => r.think(round, id)));
      }
      outLater += round.riders.filter((r) => !r.alive).length;
    }
    // A beginner slips now and then in a cramped arena. The others should not.
    expect(out / (ROUNDS * 4)).toBeLessThan(level === 'apprentice' ? 0.12 : 0.05);
    expect(outLater / (ROUNDS * 4)).toBeLessThan(level === 'apprentice' ? 0.3 : 0.15);
    expect(Math.min(...nearest)).toBeGreaterThan(50);
    // Without their caution at the start, Glazier and Master come to about 200 or less here.
    if (level !== 'apprentice' && ROOMY.includes(arena.id)) {
      expect(nearest.reduce((sum, d) => sum + d, 0) / ROUNDS).toBeGreaterThan(250);
    }
  });
});
