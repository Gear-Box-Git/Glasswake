import { describe, expect, it } from 'vitest';
import { Arena } from '../src/sim/arena';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';

it('gives every arena its own id', () => {
  expect(new Set(ARENAS.map((a) => a.id)).size).toBe(ARENAS.length);
});

describe.each(ARENAS)('$name', (def) => {
  const arena = new Arena(def);

  it('fits the screen, clear of the HUD', () => {
    for (const p of def.edge) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1600);
      expect(p.y).toBeGreaterThanOrEqual(76);
      expect(p.y).toBeLessThanOrEqual(812);
    }
  });

  it('starts four riders safely, with at least a second of open floor ahead', () => {
    expect(def.spawns).toHaveLength(4);
    for (const s of def.spawns) {
      const ahead = SIM.rider.length + SIM.rider.speed * 1;
      const x = s.x + Math.cos(s.heading) * ahead;
      const y = s.y + Math.sin(s.heading) * ahead;
      expect(arena.contains(s.x, s.y)).toBe(true);
      expect(arena.distanceToSegment(s.x, s.y, x, y)).toBeGreaterThan(40);
    }
  });

  it('keeps starting places apart', () => {
    for (const a of def.spawns)
      for (const b of def.spawns)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(150);
  });
});
