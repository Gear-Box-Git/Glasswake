import { describe, expect, it } from 'vitest';
import { BasicBot } from '../src/ai/basic-bot';
import type { Controller } from '../src/ai/controller';
import { RIVAL_LEVELS } from '../src/ai/levels';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';
import { segmentDistance } from '../src/sim/geometry';
import { Match } from '../src/sim/match';
import { Rng } from '../src/sim/rng';
import type { Rider, Round } from '../src/sim/round';

/** Matches for each arena and number of riders. CI's soak job asks for many more. */
const MATCHES = Number(process.env.SOAK_MATCHES ?? 1);
const KINDS: ((seed: number) => Controller)[] = [
  ...RIVAL_LEVELS.map((l) => l.createController),
  (seed) => new BasicBot(seed),
];

const LONGEST_ROUND = 180;

/** Whether a living rider's front wheel went right through a wall during the last step. */
function wentThroughWall(round: Round, r: Rider): boolean {
  const { length } = SIM.rider;
  const [ax, ay] = [
    r.prevX + Math.cos(r.prevHeading) * length,
    r.prevY + Math.sin(r.prevHeading) * length,
  ];
  const [bx, by] = [r.x + Math.cos(r.heading) * length, r.y + Math.sin(r.heading) * length];
  // Looks through every wall, since the grid that crashes rely on is part of what is being checked.
  for (const s of round.walls.segments) {
    if (!s.alive || Math.abs(s.ax - bx) > 30 || Math.abs(s.ay - by) > 30) continue;
    if (round.canHit(r, s) && segmentDistance(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by) === 0)
      return true;
  }
  return false;
}

describe.each(ARENAS)('many seeded matches on $name', (arena) => {
  it.each([2, 3, 4])(
    '%i riders: rounds end and nobody rides through a wall',
    (riders) => {
      for (let seed = 1; seed <= MATCHES; seed++) {
        const match = new Match({ arena, riders, seed });
        const rng = new Rng(seed);
        // Seats move on with each seed, so over four or more every kind of rider takes every seat.
        const bots = Array.from({ length: riders }, (_, i) =>
          KINDS[(seed + i) % KINDS.length]!(seed * 10 + i),
        );
        while (match.phase !== 'matchOver') {
          const { round } = match;
          // Pinch at random too, so gaps and scraps turn up often.
          const ride = (b: Controller, i: number) => {
            const input = b.think(round, i);
            return { ...input, pinch: input.pinch || rng.next() < 0.02 };
          };
          match.step(match.phase === 'riding' ? bots.map(ride) : []);
          const where = `seed ${seed}, round ${match.roundNumber}, ${round.time.toFixed(2)} s`;
          if (round.time > LONGEST_ROUND) throw new Error(`Round never ended: ${where}`);
          for (const r of round.riders) {
            if (!r.alive) continue;
            if (!round.arena.contains(r.x, r.y)) throw new Error(`Rider ${r.id} got out: ${where}`);
            if (wentThroughWall(round, r))
              throw new Error(`Rider ${r.id} through a wall: ${where}`);
          }
          if (round.over)
            for (const r of round.riders)
              for (const run of round.walls.runs(r.id)) {
                const scrap = run.at(-1)!.s1 - run[0]!.s0;
                // The survivor may have only just started a new stretch.
                if (!r.alive && scrap < SIM.break.minScrap)
                  throw new Error(`Scrap of ${scrap.toFixed(1)} left: ${where}`);
              }
        }
        expect(Math.max(...match.scores)).toBe(match.target);
      }
    },
    600_000,
  );
});
