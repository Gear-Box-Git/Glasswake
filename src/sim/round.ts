import { Arena, type ArenaDef, type RiderCount } from './arena';
import { SIM } from './config';
import { clamp, segmentDistance, wrapAngle } from './geometry';
import { type CrashCause, type GameEvent, NO_INPUT, type RiderInput } from './types';
import { WallField, type WallSegment } from './walls';

export interface Rider {
  readonly id: number;
  alive: boolean;
  /** The rear axle, where the wall comes out. The front axle is `SIM.rider.length` ahead. */
  x: number;
  y: number;
  heading: number;
  /** The same values one step ago, so drawing can blend between steps. */
  prevX: number;
  prevY: number;
  prevHeading: number;
  speed: number;
  /** Where the bars are now, -1 to 1. Follows the input smoothly. */
  steer: number;
  /** Distance ridden so far. */
  travelled: number;
  /** Break meter, 0 to 1. Break needs a full meter. */
  charge: number;
  /** Distance left in the current gap, or 0 when laying wall. */
  pinchLeft: number;
  pinchCooldown: number;
  /** Strength of the glow the rider is in, 0 to 1 each. */
  ownGlow: number;
  rivalGlow: number;
}

interface Pen {
  x: number;
  y: number;
  s: number;
}

const frontX = (r: Rider) => r.x + Math.cos(r.heading) * SIM.rider.length;
const frontY = (r: Rider) => r.y + Math.sin(r.heading) * SIM.rider.length;

/** One round: riders, walls and rules. Knows nothing about drawing, sound, input devices or menus. */
export class Round {
  readonly arena: Arena;
  readonly riders: Rider[];
  readonly walls = new WallField();
  time = 0;
  over = false;
  /** The survivor once the round is over, or null when the last riders went out together. */
  winner: number | null = null;

  private readonly pens: Pen[];
  private readonly held: { pinch: boolean; brk: boolean }[];

  /** `spawnOrder[i]` is the starting place of rider `i`. */
  constructor(arena: ArenaDef, riderCount: number, spawnOrder?: readonly number[]) {
    if (riderCount < 2 || riderCount > 4) throw new Error(`A round needs 2 to 4 riders`);
    const spawns = arena.spawns[riderCount as RiderCount];
    this.arena = new Arena(arena);
    this.riders = Array.from({ length: riderCount }, (_, id) => {
      const { x, y, heading } = spawns[spawnOrder?.[id] ?? id]!;
      return {
        id,
        alive: true,
        x,
        y,
        heading,
        prevX: x,
        prevY: y,
        prevHeading: heading,
        speed: SIM.rider.speed,
        steer: 0,
        travelled: 0,
        charge: 0,
        pinchLeft: 0,
        pinchCooldown: 0,
        ownGlow: 0,
        rivalGlow: 0,
      };
    });
    this.pens = this.riders.map((r) => ({ x: r.x, y: r.y, s: 0 }));
    // Start as if everything was held, so a button still down from a menu does nothing.
    this.held = this.riders.map(() => ({ pinch: true, brk: true }));
  }

  /** How much faster than normal everyone is riding, because the round has gone on for a while. */
  get surge(): number {
    const { start, perSecond, max } = SIM.surge;
    return Math.min(max, 1 + Math.max(0, this.time - start) * perSecond);
  }

  /** Advance by exactly `SIM.dt`. Returns what happened, in order. */
  step(inputs: readonly RiderInput[]): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.over) return events;
    this.time += SIM.dt;
    const living = this.riders.filter((r) => r.alive);
    for (const r of living) this.ride(r, inputs[r.id] ?? NO_INPUT, events);
    for (const r of living) this.senseGlow(r, events);
    for (const r of living) this.useButtons(r, inputs[r.id] ?? NO_INPUT, events);

    // Judge everyone before removing anyone, so nobody wins by being checked second.
    const crashes = living.map((r) => ({ r, cause: this.crashCause(r, living) }));
    for (const { r, cause } of crashes) {
      if (!cause) continue;
      r.alive = false;
      this.finishWall(r);
      events.push({ type: 'crash', rider: r.id, x: frontX(r), y: frontY(r), cause });
    }
    const left = this.riders.filter((r) => r.alive);
    if (left.length <= 1) {
      this.over = true;
      this.winner = left[0]?.id ?? null;
      events.push({ type: 'roundOver', winner: this.winner });
    }
    return events;
  }

  private ride(r: Rider, input: RiderInput, events: GameEvent[]): void {
    const { dt } = SIM;
    const { rider, glow } = SIM;
    r.prevX = r.x;
    r.prevY = r.y;
    r.prevHeading = r.heading;

    const target =
      rider.speed * this.surge * (1 + r.ownGlow * glow.ownBoost - r.rivalGlow * glow.rivalDrag);
    r.speed += (target - r.speed) * (1 - Math.exp(-dt / rider.speedResponse));

    const wanted = clamp(Number.isFinite(input.steer) ? input.steer : 0, -1, 1);
    r.steer += clamp(wanted - r.steer, -rider.steerRate * dt, rider.steerRate * dt);
    const turn = r.steer * rider.turnRate * dt;
    const dist = r.speed * dt;
    r.x += Math.cos(r.heading + turn / 2) * dist;
    r.y += Math.sin(r.heading + turn / 2) * dist;
    r.heading = wrapAngle(r.heading + turn);
    r.travelled += dist;

    if (r.pinchLeft > 0) {
      r.pinchLeft = Math.max(0, r.pinchLeft - dist);
      if (r.pinchLeft === 0) {
        this.pens[r.id] = { x: r.x, y: r.y, s: r.travelled };
        r.pinchCooldown = SIM.pinch.cooldown;
        events.push({ type: 'pinchEnd', rider: r.id, x: r.x, y: r.y });
      }
    } else {
      r.pinchCooldown = Math.max(0, r.pinchCooldown - dt);
      this.extendWall(r, false);
    }
  }

  /** Lay wall from where it last ended up to the rear wheel. Short bits wait unless `force` is set. */
  private extendWall(r: Rider, force: boolean): void {
    const pen = this.pens[r.id]!;
    const length = r.travelled - pen.s;
    if (r.pinchLeft > 0 || length <= 0 || (!force && length < SIM.wall.spacing)) return;
    this.walls.add({
      owner: r.id,
      ax: pen.x,
      ay: pen.y,
      bx: r.x,
      by: r.y,
      s0: pen.s,
      s1: r.travelled,
    });
    this.pens[r.id] = { x: r.x, y: r.y, s: r.travelled };
  }

  /** End the current stretch of wall. One too short to read is cleared away. */
  private finishWall(r: Rider): void {
    this.extendWall(r, true);
    this.walls.clearNewestScrap(r.id);
  }

  private senseGlow(r: Rider, events: GameEvent[]): void {
    const { radius, core, ownGrace } = SIM.glow;
    // Measured from the middle of the cycle, which is what the player sees sitting in the light.
    const x = (r.x + frontX(r)) / 2;
    const y = (r.y + frontY(r)) / 2;
    const strength = (accept: (s: WallSegment) => boolean) => {
      const d = this.walls.distance(x, y, radius, accept);
      return d === Infinity ? 0 : clamp((radius - d) / (radius * (1 - core)), 0, 1);
    };
    r.ownGlow = strength((s) => s.owner === r.id && s.s1 < r.travelled - ownGrace);
    r.rivalGlow = strength((s) => s.owner !== r.id);

    const before = r.charge;
    const gain = (Math.max(r.ownGlow, r.rivalGlow) * SIM.dt) / SIM.break.fillTime;
    r.charge = Math.min(1, before + gain);
    if (r.charge === 1 && before < 1) events.push({ type: 'breakReady', rider: r.id });
  }

  private useButtons(r: Rider, input: RiderInput, events: GameEvent[]): void {
    const held = this.held[r.id]!;
    if (input.pinch && !held.pinch) {
      if (r.pinchLeft === 0 && r.pinchCooldown === 0) {
        this.finishWall(r);
        r.pinchLeft = SIM.pinch.gap;
        events.push({ type: 'pinchStart', rider: r.id, x: r.x, y: r.y });
      } else events.push({ type: 'pinchRefused', rider: r.id });
    }
    if (input.brk && !held.brk) this.tryBreak(r, events);
    held.pinch = input.pinch;
    held.brk = input.brk;
  }

  private tryBreak(r: Rider, events: GameEvent[]): void {
    if (r.charge < 1) {
      events.push({ type: 'breakRefused', rider: r.id, reason: 'charge' });
      return;
    }
    const { reach, runOn, halfWidth } = SIM.break;
    const x = frontX(r);
    const y = frontY(r);
    // Only spend the meter on a wall that is really in the way.
    const blocked = this.walls.touching(
      x,
      y,
      x + Math.cos(r.heading) * reach,
      y + Math.sin(r.heading) * reach,
      SIM.rider.radius + SIM.wall.halfWidth,
      (s) => this.canHit(r, s),
    );
    if (!blocked) {
      events.push({ type: 'breakRefused', rider: r.id, reason: 'noWall' });
      return;
    }
    const pieces = this.walls.cutLane(x, y, r.heading, reach + runOn, halfWidth);
    r.charge = 0;
    events.push({ type: 'break', rider: r.id, x, y, heading: r.heading, pieces });
  }

  /** Whether a wall can crash a rider. The bit still coming off their own wheel cannot. */
  canHit(r: Rider, s: WallSegment): boolean {
    return s.owner !== r.id || s.s1 < r.travelled - SIM.wall.ownGrace;
  }

  private crashCause(r: Rider, living: readonly Rider[]): CrashCause | null {
    const { radius } = SIM.rider;
    const fx = frontX(r);
    const fy = frontY(r);
    if (this.arena.distanceToSegment(r.x, r.y, fx, fy) < radius + SIM.edgeHalfWidth)
      return { kind: 'edge' };

    const wall = this.walls.touching(r.x, r.y, fx, fy, radius + SIM.wall.halfWidth, (s) =>
      this.canHit(r, s),
    );
    if (wall) return { kind: 'wall', owner: wall.owner };

    for (const o of living) {
      if (o === r) continue;
      const ox = frontX(o);
      const oy = frontY(o);
      const touch = radius * 2;
      if (segmentDistance(r.x, r.y, fx, fy, o.x, o.y, ox, oy) >= touch) continue;
      // Whoever runs their front wheel into the other is out. If neither did, both are.
      const mine = segmentDistance(fx, fy, fx, fy, o.x, o.y, ox, oy) < touch;
      const theirs = segmentDistance(ox, oy, ox, oy, r.x, r.y, fx, fy) < touch;
      if (mine || !theirs) return { kind: 'cycle', other: o.id };
    }
    return null;
  }
}
