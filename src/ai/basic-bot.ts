import { SIM } from '../sim/config';
import { pointSegmentDistance } from '../sim/geometry';
import { Rng } from '../sim/rng';
import type { Rider, Round } from '../sim/round';
import type { RiderInput } from '../sim/types';
import type { Controller } from './controller';

const STEERS = [0, -0.5, 0.5, -1, 1];
const LOOK_AHEAD = 2;
const TICK = 0.05;
const THINK_EVERY = 8;

/**
 * A plain rival that keeps the core playable: it imagines riding each of a few curves and takes the
 * one that stays clear longest. It does not hunt, plan ahead or leave gaps on purpose.
 */
export class BasicBot implements Controller {
  private readonly rng: Rng;
  private wait = 0;
  private input: RiderInput = { steer: 0, pinch: false, brk: false };

  constructor(seed: number) {
    this.rng = new Rng(seed);
  }

  think(round: Round, riderId: number): RiderInput {
    if (this.wait-- > 0) return this.input;
    this.wait = THINK_EVERY;
    const me = round.riders[riderId]!;
    let best = -Infinity;
    let steer = 0;
    let longest = 0;
    for (const s of STEERS) {
      const { time, room } = this.imagine(round, me, s);
      longest = Math.max(longest, time);
      const score = time + room * 0.3 - Math.abs(s) * 0.05 + this.rng.range(0, 0.15);
      if (score > best) {
        best = score;
        steer = s;
      }
    }
    // Trapped with a full meter: smash through. Release first, since only a fresh press counts.
    const brk = !this.input.brk && me.charge === 1 && longest < 0.8;
    this.input = { steer, pinch: false, brk };
    return this.input;
  }

  /** Whether another rider, going straight on, will be close to a point by then. */
  private near(o: Rider, time: number, x: number, y: number): boolean {
    const ahead = SIM.rider.length + o.speed * time;
    const ox = o.x + Math.cos(o.heading) * ahead;
    const oy = o.y + Math.sin(o.heading) * ahead;
    return pointSegmentDistance(x, y, o.x, o.y, ox, oy) < 30;
  }

  /** How long a curve stays clear, and how much space there is where it ends. */
  private imagine(round: Round, me: Rider, steer: number): { time: number; room: number } {
    const clear = SIM.rider.radius + SIM.wall.halfWidth + 4;
    let { x, y, heading } = me;
    let time = TICK;
    let room = 0;
    for (; time < LOOK_AHEAD; time += TICK) {
      // Curve first, then hold the new direction.
      if (time < 0.9) heading += steer * SIM.rider.turnRate * TICK;
      x += Math.cos(heading) * me.speed * TICK;
      y += Math.sin(heading) * me.speed * TICK;
      const fx = x + Math.cos(heading) * SIM.rider.length;
      const fy = y + Math.sin(heading) * SIM.rider.length;
      const wall = round.walls.distance(
        fx,
        fy,
        80,
        (s) => s.owner !== me.id || s.s1 < me.travelled - SIM.wall.ownGrace,
      );
      room = Math.min(80, wall, round.arena.distance(fx, fy));
      if (room < clear) break;
      for (const o of round.riders)
        if (o !== me && o.alive && this.near(o, time, fx, fy)) return { time, room: 0 };
    }
    return { time, room: room / 80 };
  }
}
