import { RIVAL, type RivalSkill, SIM } from '../sim/config';
import {
  clamp,
  clipToLane,
  pointSegmentDistance,
  segmentDistance,
  wrapAngle,
} from '../sim/geometry';
import { Rng } from '../sim/rng';
import type { Rider, Round } from '../sim/round';
import { NO_INPUT, type RiderInput } from '../sim/types';
import type { WallSegment } from '../sim/walls';
import type { Controller } from './controller';
import { type Source, SpaceMap } from './space';

/** Imagined rides are made of steps this long: first one curve, then another. */
const TICK = 0.1;
const FIRST_CURVE = 0.6;
const FIRST = [0, -0.25, 0.25, -0.6, 0.6, -1, 1];
const SECOND = [0, -0.7, 0.7];
/** How far ahead a ride is weighed up in full. */
const PLAN = 1.4;
/** Beyond the plan, curves this long are strung together to see whether there is a way on. */
const NEXT_CURVE = 0.5;
const NEXT = [0, -1, 1];
/** Steps of imagining spent on finding a way on, for each ride. Bounds the work in tight spots. */
const EFFORT = 90;
/** Others' positions are remembered this often, in simulation steps. */
const REMEMBER_EVERY = 4;

const CRASH = SIM.rider.radius + SIM.wall.halfWidth + 1;

interface Sighting {
  alive: boolean;
  x: number;
  y: number;
  heading: number;
  speed: number;
  travelled: number;
}

/** Where someone was last seen, and where they have probably got to by now if they kept turning. */
interface Seen extends Sighting {
  id: number;
  now: { x: number; y: number; heading: number };
}

interface Pose {
  x: number;
  y: number;
  heading: number;
  steer: number;
  /** What the bars were asked to do on the way here, and whether there was no wall to follow. */
  wanted?: number;
  lost?: boolean;
}

/** Everything a rival goes on when it decides: the present for itself, the recent past for others. */
interface View {
  round: Round;
  me: Rider;
  others: readonly Seen[];
  /** Whether it knows of a wall that could crash it. */
  canHit: (s: WallSegment) => boolean;
  /** Walls that somebody just shattered, which it has not noticed yet. */
  ghosts: readonly WallSegment[];
}

/** How to steer an imagined ride: a fixed curve, or along the nearest wall of a kind. */
type Course = number | 'own wall' | 'rival wall';

/** One imagined ride. */
interface Ride {
  /** What to do with the bars right now. */
  steer: number;
  /** Seconds until it goes wrong, up to the full foresight. */
  clear: number;
  /** The rear wheel's path, ending where the ride ends. */
  path: Pose[];
  own: number;
  rival: number;
}

/**
 * A computer rider. Several times a second it imagines a few rides, and for each asks how long it
 * stays clear, how much of the floor would be its own afterwards, and which glow it would sit in.
 *
 * It plays fair. It sees other riders and their walls `reaction` seconds late, steers with a slight
 * wobble, and is never told who is a person.
 */
export class Rival implements Controller {
  /** Who it is trying to box in right now, or null. */
  target: number | null = null;

  private readonly rng: Rng;
  private round: Round | null = null;
  private map!: SpaceMap;
  private picture!: Uint8Array;
  private scratch!: Uint8Array;
  private memory: Sighting[][] = [];
  private steps = 0;
  private wait = 0;
  private moodUntil = 0;
  private hunting = false;
  private input: RiderInput = NO_INPUT;
  private wander = 0;
  private wanderTo = 0;
  private effort = 0;
  private pinchFrom = 0;
  private brokeAt = -1;

  constructor(
    seed: number,
    private readonly skill: RivalSkill,
  ) {
    this.rng = new Rng(seed);
  }

  think(round: Round, riderId: number): RiderInput {
    const me = round.riders[riderId]!;
    if (!me.alive) return NO_INPUT;
    if (round !== this.round) this.startRound(round);
    this.map.update();
    if (this.steps++ % REMEMBER_EVERY === 0) this.remember(round);
    this.wander += (this.wanderTo - this.wander) * SIM.dt * 4;
    if (this.wait-- <= 0) {
      const slack = round.time < RIVAL.opening ? RIVAL.openingSlack : 1;
      const every = (this.skill.thinkEvery * slack) / SIM.dt;
      // An uneven rhythm, so rivals neither move in step nor all think at once.
      this.wait = Math.round(every * this.rng.range(0.7, 1.3));
      this.wanderTo = this.rng.range(-1, 1) * this.skill.wobble * slack;
      this.input = this.decide(round, me);
    }
    const { steer, pinch, brk } = this.input;
    return { steer: clamp(steer + this.wander, -1, 1), pinch, brk };
  }

  private startRound(round: Round): void {
    this.round = round;
    this.map = SpaceMap.of(round);
    this.picture = this.map.picture(0, 0);
    this.scratch = new Uint8Array(this.picture.length);
    this.memory = [];
    this.steps = 0;
    this.wait = Math.floor(this.rng.range(0, this.skill.thinkEvery / SIM.dt));
    this.target = null;
    this.hunting = false;
    this.moodUntil = RIVAL.opening + this.rng.range(0, this.skill.huntRest);
    this.input = NO_INPUT;
    this.brokeAt = -1;
    this.pinchFrom = this.rng.range(RIVAL.pinchFrom.min, RIVAL.pinchFrom.max);
    this.wander = 0;
    this.wanderTo = 0;
  }

  private remember(round: Round): void {
    this.memory.push(
      round.riders.map(({ alive, x, y, heading, speed, travelled }) => {
        return { alive, x, y, heading, speed, travelled };
      }),
    );
    const keep = Math.ceil(this.skill.reaction / SIM.dt / REMEMBER_EVERY) + 1;
    if (this.memory.length > keep) this.memory.shift();
  }

  private decide(round: Round, me: Rider): RiderInput {
    const { skill, map } = this;
    const since = (this.memory.length - 1) * REMEMBER_EVERY + ((this.steps - 1) % REMEMBER_EVERY);
    const age = since * SIM.dt;
    const seen: Seen[] = this.memory[0]!.map((s, id) => {
      return { ...s, id, now: guess(s, this.memory[1]?.[id], age) };
    });
    const others = seen.filter((s) => s.id !== me.id && s.alive);
    this.chooseTarget(round.time, me, others);

    const seenAt = round.time - age;
    map.picture(me.id, seenAt, this.picture);
    for (const o of others) map.block(this.picture, o.x, o.y, o.now.x, o.now.y);

    const canHit = (s: WallSegment) =>
      s.owner === me.id ? round.canHit(me, s) : s.s1 <= seen[s.owner]!.travelled;
    const ghosts = map.fallenSince(seenAt, this.brokeAt).filter(canHit);
    for (const g of ghosts) map.block(this.picture, g.ax, g.ay, g.bx, g.by);
    const view: View = { round, me, others, canHit, ghosts };
    const courses: Course[] = [...FIRST];
    if (skill.glowLove > 0) courses.push('own wall');
    if (skill.chargeLove > 0 && me.charge < 1) courses.push('rival wall');
    const rides = courses.flatMap((course) => this.imagine(view, course) ?? []);
    const longest = Math.max(...rides.map((r) => r.clear));

    let best = rides[0]!;
    let bestScore = -Infinity;
    let bestSpace = 0;
    for (const ride of rides) {
      // Do not weigh up space for a ride that ends much sooner than another.
      const hopeless = ride.clear < longest - 0.45;
      const space = hopeless ? 0 : this.spaceAfter(me, others, ride, me.pinchLeft);
      const score =
        space +
        this.comfort(me, ride) -
        this.crowding(round.time, me, others, ride) -
        (skill.foresight - ride.clear) * RIVAL.danger -
        (hopeless ? RIVAL.danger : 0) -
        Math.abs(ride.steer - this.input.steer) * RIVAL.steady +
        this.rng.range(-1, 1) * skill.misjudge;
      if (score > bestScore) {
        best = ride;
        bestScore = score;
        bestSpace = space;
      }
    }

    // Release first: only a fresh press counts.
    if (!this.input.brk && me.charge === 1 && skill.breakAbove < Infinity) {
      const smash = this.imagineBreak(view);
      if (smash !== null && smash > bestScore + skill.breakAbove) {
        this.brokeAt = round.time;
        return { steer: 0, pinch: false, brk: true };
      }
    }

    let pinch = false;
    const canPinch =
      round.time > this.pinchFrom &&
      me.pinchLeft === 0 &&
      me.pinchCooldown === 0 &&
      !this.input.pinch;
    if (canPinch && skill.pinchAbove < Infinity && best.clear >= skill.foresight - 1e-6)
      pinch = this.spaceAfter(me, others, best, SIM.pinch.gap) > bestSpace + skill.pinchAbove;
    return { steer: best.steer, pinch, brk: false };
  }

  /**
   * Hunts come and go, so nobody is chased without a break. A rider that someone else is already
   * closer to is left to them, so rivals do not gang up.
   */
  private chooseTarget(time: number, me: Rider, others: readonly Seen[]): void {
    const { skill } = this;
    if (skill.aggression === 0) return;
    if (time >= this.moodUntil) {
      this.hunting = !this.hunting;
      const about = this.hunting ? skill.huntFor : skill.huntRest;
      this.moodUntil = time + about * this.rng.range(0.6, 1.4);
    }
    this.target = null;
    if (!this.hunting) return;
    if (others.length === 1) {
      this.target = others[0]!.id;
      return;
    }
    let nearest: number = RIVAL.huntRange;
    for (const o of others) {
      const d = Math.hypot(o.x - me.x, o.y - me.y);
      const taken = others.some((p) => p !== o && Math.hypot(o.x - p.x, o.y - p.y) < d);
      if (d >= nearest || taken) continue;
      nearest = d;
      this.target = o.id;
    }
  }

  /**
   * The best ride that begins with a given curve. The first `PLAN` seconds are weighed up in full.
   * After that it only looks for some way to stay alive as far ahead as it can think.
   */
  private imagine(view: View, course: Course): Ride | null {
    const { me } = view;
    const { foresight } = this.skill;
    const plan = Math.min(PLAN, foresight);
    const first: Pose[] = [{ x: me.x, y: me.y, heading: me.heading, steer: me.steer }];
    const turned = this.ride(view, first, course, 0, FIRST_CURVE);
    const steer = first[1]?.wanted ?? (typeof course === 'number' ? course : 0);
    if (first[1]?.lost) return null;
    if (turned < FIRST_CURVE) return { steer, clear: turned, path: first, own: 0, rival: 0 };

    const next: readonly Course[] = typeof course === 'number' ? SECOND : [course];
    const rides = next
      .map((then) => {
        const path = [...first];
        const clear = this.ride(view, path, then, FIRST_CURVE, plan);
        const ride: Ride = { steer, clear, path, ...this.glowAlong(view, path) };
        const worth =
          this.comfort(me, ride) - (plan - clear) * RIVAL.danger - (then === 0 ? 0 : 0.035);
        return { ride, worth };
      })
      .sort((a, b) => b.worth - a.worth);
    let best = rides[0]!.ride;
    this.effort = EFFORT;
    for (const { ride } of rides) {
      if (ride.clear < plan) continue;
      const clear = this.survive(view, [...ride.path], plan);
      if (ride === best || clear > best.clear + 0.3) best = { ...ride, clear };
      if (clear >= foresight - 1e-6) break;
    }
    return best;
  }

  /** The longest it can stay clear from the end of `path`, trying one curve after another. */
  private survive(view: View, path: Pose[], from: number): number {
    const { foresight } = this.skill;
    if (from >= foresight - 1e-6) return foresight;
    const until = Math.min(foresight, from + NEXT_CURVE);
    const length = path.length;
    let longest = from;
    for (const steer of NEXT) {
      let clear = this.ride(view, path, steer, from, until);
      if (clear === until) clear = this.survive(view, path, until);
      path.length = length;
      longest = Math.max(longest, clear);
      if (longest >= foresight - 1e-6 || this.effort <= 0) break;
    }
    return longest;
  }

  /** Ride on from the end of `path`, adding to it. Returns the time at which it goes wrong. */
  private ride(view: View, path: Pose[], course: Course, from: number, until: number): number {
    const { round, me, others, canHit } = view;
    let { x, y, heading, steer: bars } = path[path.length - 1]!;
    for (let time = from; time < until - 1e-6; time += TICK) {
      this.effort--;
      const before = bars;
      const along =
        typeof course === 'number' ? course : this.steerAlong(view, course, x, y, heading);
      const steer = along ?? 0;
      bars += clamp(steer - bars, -SIM.rider.steerRate * TICK, SIM.rider.steerRate * TICK);
      const turn = ((before + bars) / 2) * SIM.rider.turnRate * TICK;
      x += Math.cos(heading + turn / 2) * me.speed * TICK;
      y += Math.sin(heading + turn / 2) * me.speed * TICK;
      heading += turn;
      const fx = x + Math.cos(heading) * SIM.rider.length;
      const fy = y + Math.sin(heading) * SIM.rider.length;
      // Ask for less room at first: already being close to a wall is no reason to give up.
      const extra = this.skill.margin * Math.min(1, time / FIRST_CURVE);
      const room = CRASH + extra;
      const edgeRoom = SIM.rider.radius + SIM.edgeHalfWidth + 1 + extra;
      if (
        (this.nearEdge(x, y, fx, fy, edgeRoom) &&
          round.arena.distanceToSegment(x, y, fx, fy) < edgeRoom) ||
        nearestKnown(view, x, y, fx, fy, room, canHit) ||
        others.some((o) => inTheWay(o, time + TICK, fx, fy, room)) ||
        crossesItself(path, fx, fy, room)
      )
        return time;
      path.push({ x, y, heading, steer: bars, wanted: steer, lost: along === null });
    }
    return until;
  }

  /** Whether the edge or a block may be this close to the cycle. A quick look, before measuring. */
  private nearEdge(x: number, y: number, fx: number, fy: number, room: number): boolean {
    const { map } = this;
    // No part of the cycle is further than a quarter of its length from one of these.
    const wide = room + SIM.rider.length / 4;
    return (
      map.edgeAtLeast(x, y) < wide ||
      map.edgeAtLeast((x + fx) / 2, (y + fy) / 2) < wide ||
      map.edgeAtLeast(fx, fy) < wide
    );
  }

  /** How to steer to settle beside the nearest wall of a kind, or null if none is near. */
  private steerAlong(
    view: View,
    course: Course,
    x: number,
    y: number,
    heading: number,
  ): number | null {
    const { me, canHit } = view;
    const { followFrom, followAt, followEase, followAngle, followGrip } = RIVAL;
    const own = course === 'own wall';
    const ahead = SIM.rider.length;
    const fx = x + Math.cos(heading) * ahead;
    const fy = y + Math.sin(heading) * ahead;
    const newest = me.travelled - SIM.glow.ownGrace;
    const wall = nearestKnown(
      view,
      fx,
      fy,
      fx,
      fy,
      followFrom,
      (s) => canHit(s) && (own ? s.owner === me.id && s.s1 < newest : s.owner !== me.id),
    );
    if (!wall) return null;
    // Ride the way the wall runs, whichever of its two directions is closer to our own.
    let along = Math.atan2(wall.by - wall.ay, wall.bx - wall.ax);
    if (Math.cos(along - heading) < 0) along += Math.PI;
    // Positive when the wall is on the right.
    const side = (wall.ay - fy) * Math.cos(along) - (wall.ax - fx) * Math.sin(along);
    const drift =
      clamp((Math.abs(side) - followAt) / followEase, -followAngle, followAngle) * Math.sign(side);
    return clamp(wrapAngle(along + drift - heading) * followGrip, -1, 1);
  }

  /** Average strength of the two kinds of glow along a ride. */
  private glowAlong(
    { round, me, canHit, ghosts }: View,
    path: readonly Pose[],
  ): { own: number; rival: number } {
    const { radius, core, ownGrace } = SIM.glow;
    let own = 0;
    let rival = 0;
    let count = 0;
    for (let i = 4; i < path.length; i += 5) {
      const p = path[i]!;
      const x = p.x + (Math.cos(p.heading) * SIM.rider.length) / 2;
      const y = p.y + (Math.sin(p.heading) * SIM.rider.length) / 2;
      let ownD: number = radius;
      let rivalD: number = radius;
      const light = (s: WallSegment) => {
        const mine = s.owner === me.id;
        if (mine ? s.s1 >= me.travelled - ownGrace : !canHit(s)) return;
        const d = pointSegmentDistance(x, y, s.ax, s.ay, s.bx, s.by);
        if (mine) ownD = Math.min(ownD, d);
        else rivalD = Math.min(rivalD, d);
      };
      round.walls.near(x, y, x, y, radius, light);
      ghosts.forEach(light);
      own += Math.min(1, (radius - ownD) / (radius * (1 - core)));
      rival += Math.min(1, (radius - rivalD) / (radius * (1 - core)));
      count++;
    }
    return count === 0 ? { own, rival } : { own: own / count, rival: rival / count };
  }

  /** What the glow along a ride is worth: speed, and charge while the meter is not full. */
  private comfort(me: Rider, { own, rival }: Ride): number {
    const { glowLove, chargeLove } = this.skill;
    const charge = me.charge < 1 ? chargeLove * Math.max(own, rival) : 0;
    return glowLove * (own - rival * (SIM.glow.rivalDrag / SIM.glow.ownBoost)) + charge;
  }

  /** How uncomfortably close a ride would come to other riders, half way and at its end. */
  private crowding(time: number, me: Rider, others: readonly Seen[], { path }: Ride): number {
    const { opening, elbowRoom, huntedRoom, crowding, giveWay } = RIVAL;
    // Caution fades over the opening. Ending it all at once would leave riders boxed in by it.
    const early = Math.max(0, 1 - time / opening);
    const fan = RIVAL.fan * early;
    const weigh = crowding.later + (crowding.opening - crowding.later) * early;
    let worst = 0;
    for (const { id, now, speed } of others) {
      const room = id === this.target ? elbowRoom * huntedRoom : elbowRoom;
      const by = front(now);
      // Give way to the right. Otherwise two riders heading for one gap both take it, or both turn.
      const right = (now.y - me.y) * Math.cos(me.heading) > (now.x - me.x) * Math.sin(me.heading);
      const weight = right ? giveWay : 1;
      for (const i of [path.length >> 1, path.length - 1]) {
        const { x, y } = front(path[i]!);
        const far = speed * i * TICK;
        // Early on they may turn either way, so keep clear of where that would take them too.
        for (const turn of [-fan, 0, fan]) {
          const toX = by.x + Math.cos(now.heading + turn) * far;
          const toY = by.y + Math.sin(now.heading + turn) * far;
          worst = Math.max(worst, weight * (1 - Math.hypot(x - toX, y - toY) / room));
        }
      }
    }
    return worst * this.skill.spaceLove * weigh;
  }

  /** What the floor is worth at the end of a ride that leaves its first `gap` units without wall. */
  private spaceAfter(
    me: Rider,
    others: readonly Seen[],
    ride: Ride,
    gap: number,
    lane = false,
  ): number {
    const { map, scratch, skill } = this;
    scratch.set(this.picture);
    if (lane)
      map.open(
        scratch,
        me.x + Math.cos(me.heading) * SIM.rider.length,
        me.y + Math.sin(me.heading) * SIM.rider.length,
        me.heading,
      );
    const step = me.speed * TICK;
    for (let i = Math.ceil(gap / step); i + 1 < ride.path.length; i++) {
      const a = ride.path[i]!;
      const b = ride.path[i + 1]!;
      map.block(scratch, a.x, a.y, b.x, b.y);
    }
    const end = ride.path[ride.path.length - 1]!;
    const sources: Source[] = others.map((o) => ({ id: o.id, ...front(o.now), level: 0 }));
    const level = ((ride.path.length - 1) * step) / map.cell;
    sources.push({ id: me.id, ...front(end), level });
    const areas = map.share(scratch, sources, level + skill.sight / map.cell);
    const mine = Math.log(1 + areas[me.id]! / RIVAL.room);
    const theirs = this.target === null ? 0 : Math.log(1 + areas[this.target]! / RIVAL.room);
    return (mine - theirs * skill.aggression) * skill.spaceLove;
  }

  /** How good it would be to press Break now and ride straight through. Null if it would not fire. */
  private imagineBreak(view: View): number | null {
    const { round, me, others, canHit } = view;
    const { reach, runOn, halfWidth } = SIM.break;
    const { x, y } = front(me);
    const farX = x + Math.cos(me.heading) * reach;
    const farY = y + Math.sin(me.heading) * reach;
    if (!nearestKnown(view, x, y, farX, farY, CRASH, canHit)) return null;
    const stays = (s: WallSegment) =>
      canHit(s) && !clipToLane(s.ax, s.ay, s.bx, s.by, x, y, me.heading, reach + runOn, halfWidth);
    const path: Pose[] = [{ x: me.x, y: me.y, heading: me.heading, steer: me.steer }];
    const { foresight } = this.skill;
    const clear = this.ride({ ...view, canHit: stays }, path, 0, 0, foresight);
    const ride: Ride = { steer: 0, clear, path, own: 0, rival: 0 };
    return (
      this.spaceAfter(me, others, ride, me.pinchLeft, true) -
      this.crowding(round.time, me, others, ride) -
      (foresight - clear) * RIVAL.danger
    );
  }
}

/** The nearest wall to a line, as far as a rival knows: one that just fell may still count. */
function nearestKnown(
  { round, ghosts }: View,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  max: number,
  accept: (s: WallSegment) => boolean,
): WallSegment | null {
  let found = round.walls.touching(ax, ay, bx, by, max, accept);
  if (ghosts.length === 0) return found;
  const away = (s: WallSegment) => segmentDistance(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by);
  let best = found ? away(found) : max;
  for (const g of ghosts) {
    const d = accept(g) ? away(g) : Infinity;
    if (d < best) {
      best = d;
      found = g;
    }
  }
  return found;
}

function front({ x, y, heading }: { x: number; y: number; heading: number }) {
  return {
    x: x + Math.cos(heading) * SIM.rider.length,
    y: y + Math.sin(heading) * SIM.rider.length,
  };
}

/** Where a rider seen `age` seconds ago is by now, if they kept turning as they were. */
function guess(from: Sighting, next: Sighting | undefined, age: number) {
  const gap = REMEMBER_EVERY * SIM.dt;
  const turn = next ? (wrapAngle(next.heading - from.heading) / gap) * age : 0;
  const d = from.speed * age;
  return {
    x: from.x + Math.cos(from.heading + turn / 2) * d,
    y: from.y + Math.sin(from.heading + turn / 2) * d,
    heading: from.heading + turn,
  };
}

/** Whether a ride has come round to the wall it would have laid itself. */
function crossesItself(path: readonly Pose[], x: number, y: number, room: number): boolean {
  // A full circle takes longer than this, so shorter rides need no check.
  if (path.length < 12) return false;
  for (let i = 0; i < path.length - 6; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    if (pointSegmentDistance(x, y, a.x, a.y, b.x, b.y) < room) return true;
  }
  return false;
}

/**
 * Whether a rider, or the wall they lay on the way, would be close to a point by then. The further
 * ahead, the less sure it is, so the more room it leaves.
 */
function inTheWay(o: Seen, time: number, x: number, y: number, room: number): boolean {
  const { now } = o;
  const far = o.speed * time + SIM.rider.length;
  const toX = now.x + Math.cos(now.heading) * far;
  const toY = now.y + Math.sin(now.heading) * far;
  const wide = room + SIM.rider.radius + Math.min(time, 1) * RIVAL.unsure;
  return (
    pointSegmentDistance(x, y, now.x, now.y, toX, toY) < wide ||
    pointSegmentDistance(x, y, o.x, o.y, now.x, now.y) < room
  );
}
