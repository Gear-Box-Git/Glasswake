import { describe, expect, it } from 'vitest';
import { hasGlyph } from '../src/render/lettering';
import { Arena, type RiderCount, type Spawn } from '../src/sim/arena';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';
import { segmentDistance, type Vec } from '../src/sim/geometry';
import { Rng } from '../src/sim/rng';
import { Round } from '../src/sim/round';
import { field, ofType, press, run } from './helpers';

const COUNTS: readonly RiderCount[] = [2, 3, 4];

it('gives every arena its own id and name', () => {
  expect(new Set(ARENAS.map((a) => a.id)).size).toBe(ARENAS.length);
  expect(new Set(ARENAS.map((a) => a.name)).size).toBe(ARENAS.length);
});

const sides = (poly: readonly Vec[]) => poly.map((a, i) => [a, poly[(i + 1) % poly.length]!]);

const gapBetween = (p: readonly Vec[], q: readonly Vec[]) =>
  Math.min(
    ...sides(p).flatMap(([a, b]) =>
      sides(q).map(([c, d]) => segmentDistance(a!.x, a!.y, b!.x, b!.y, c!.x, c!.y, d!.x, d!.y)),
    ),
  );

/** The narrowest lane a cycle can turn round in, found by riding: the front wheel swings wide. */
const U_TURN = (() => {
  const touch = SIM.rider.radius + SIM.edgeHalfWidth;
  const round = new Round(field, 2);
  const me = round.riders[0]!;
  const from = me.y - touch;
  let to = me.y;
  while (Math.cos(me.heading) > -0.999) {
    round.step([press({ steer: 1 })]);
    to = Math.max(to, me.y, me.y + Math.sin(me.heading) * SIM.rider.length);
  }
  return to + touch - from;
})();

/** Arenas whose four starts are two pairs, balanced by measuring instead of by mirroring. */
const PAIRED = ['kiln-walk', 'offcut'];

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

  it('describes itself in letters the game can draw', () => {
    expect(def.blurb).not.toBe('');
    for (const c of def.name.toUpperCase() + def.blurb) expect(hasGlyph(c), c).toBe(true);
  });

  it('leaves room to turn round beside every block', () => {
    def.blocks.forEach((b, i) => {
      for (const other of [def.edge, ...def.blocks.slice(i + 1)])
        expect(gapBetween(b, other)).toBeGreaterThan(U_TURN);
    });
  });

  it('answers distance the same as checking every side', () => {
    const rng = new Rng(1);
    for (let i = 0; i < 2000; i++) {
      const x = rng.range(-50, 1650);
      const y = rng.range(-50, 950);
      expect(arena.distance(x, y)).toBeCloseTo(arena.distanceToSegment(x, y, x, y), 9);
    }
  });

  describe.each(COUNTS)('with %i riders', (riders) => {
    const starts = def.spawns[riders];

    it('has a starting place for each, apart from the others', () => {
      expect(starts).toHaveLength(riders);
      for (const a of starts) {
        expect(arena.contains(a.x, a.y)).toBe(true);
        for (const b of starts)
          if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(115);
      }
    });

    it('gives time to look around before anyone has to steer', () => {
      const round = new Round(def, riders);
      expect(ofType(run(round, 1.5), 'crash')).toEqual([]);
    });

    it('keeps riders who go straight on apart for 3 seconds', () => {
      const touch = SIM.rider.radius * 2;
      const nose = (s: Spawn, t: number) => {
        const d = SIM.rider.length + SIM.rider.speed * t;
        return { x: s.x + Math.cos(s.heading) * d, y: s.y + Math.sin(s.heading) * d };
      };
      for (let t = 0; t <= 3; t += SIM.dt)
        for (const a of starts)
          for (const b of starts) {
            if (a === b) continue;
            // From b's start to its front wheel is its wall and then its cycle.
            const [p, q] = [nose(a, t), nose(b, t)];
            const gap = segmentDistance(p.x, p.y, p.x, p.y, b.x, b.y, q.x, q.y);
            expect(gap).toBeGreaterThan(touch);
          }
    });

    // An odd number cannot be matched up this way. `npm run balance` measures those.
    it.skipIf(riders === 3)('gives every start a twin on the other side', () => {
      const turned = (s: Spawn) => ({
        x: 1600 - s.x,
        y: 890 - s.y,
        dx: -Math.cos(s.heading),
        dy: -Math.sin(s.heading),
      });
      for (const s of starts) {
        const t = turned(s);
        const twin = starts.some(
          (o) =>
            Math.hypot(o.x - t.x, o.y - t.y) < 1e-6 &&
            Math.hypot(Math.cos(o.heading) - t.dx, Math.sin(o.heading) - t.dy) < 1e-6,
        );
        expect(twin).toBe(true);
      }
      for (const poly of [def.edge, ...def.blocks])
        for (const p of poly) {
          const matched = [def.edge, ...def.blocks]
            .flat()
            .some((o) => Math.hypot(o.x - (1600 - p.x), o.y - (890 - p.y)) < 1e-6);
          expect(matched).toBe(true);
        }
    });

    it.runIf(riders === 4 && !PAIRED.includes(def.id))('mirrors all four starts', () => {
      const flat = def.edge.concat(...def.blocks);
      const has = (list: readonly Vec[], x: number, y: number) =>
        list.some((o) => Math.hypot(o.x - x, o.y - y) < 1e-6);
      for (const p of flat) expect(has(flat, 1600 - p.x, p.y)).toBe(true);
      for (const s of starts) {
        const twin = starts.find((o) => has([o], 1600 - s.x, s.y));
        expect(twin).toBeDefined();
        expect(Math.cos(twin!.heading)).toBeCloseTo(-Math.cos(s.heading), 9);
        expect(Math.sin(twin!.heading)).toBeCloseTo(Math.sin(s.heading), 9);
      }
    });
  });
});
