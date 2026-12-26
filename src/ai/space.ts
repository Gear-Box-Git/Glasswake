import { RIVAL, SIM } from '../sim/config';
import { pointSegmentDistance } from '../sim/geometry';
import type { Round } from '../sim/round';
import type { WallSegment } from '../sim/walls';

/** Roughly how many squares an arena is divided into, whatever its size and shape. */
const SQUARES = 2600;
/** Never finer than this. It is already narrower than the smallest hole a cycle fits through. */
const MIN_CELL = 20;

/** Where a rider's space starts to spread from. `level` is a head start, in squares ridden. */
export interface Source {
  id: number;
  x: number;
  y: number;
  level: number;
}

/**
 * A coarse picture of the floor: which squares a cycle can still be in. All rivals in a round share
 * one, and it only looks at wall that is new since last time. It works for any arena, because it
 * asks the arena about every square instead of knowing its shape.
 */
export class SpaceMap {
  private static readonly shared = new WeakMap<Round, SpaceMap>();

  static of(round: Round): SpaceMap {
    let map = SpaceMap.shared.get(round);
    if (!map) {
      map = new SpaceMap(round);
      SpaceMap.shared.set(round, map);
    }
    return map;
  }

  readonly cell: number;
  /**
   * Walls block every square whose middle is this close. Much more than a cycle needs, because a
   * pocket or passage without room to turn is a trap, not space.
   */
  private readonly reach: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly cols: number;
  private readonly rows: number;
  /** Outside the arena, or too close to its edge or a block. */
  private readonly solid: Uint8Array;
  /** Distance from the middle of each square to the arena edge or a block. */
  private readonly edgeRoom: Float32Array;
  /** When a wall first covered each square, and whose it was. Infinity when open. */
  private readonly since: Float64Array;
  private readonly owner: Int8Array;
  private segments = 0;
  private standing: WallSegment[] = [];
  private fallen: { wall: WallSegment; time: number }[] = [];
  private cuts = 0;

  private readonly queue: Int32Array;
  private readonly claimed: Int8Array;
  private readonly sides: readonly number[];
  private readonly corners: readonly number[];

  private constructor(private readonly round: Round) {
    const { edge } = round.arena.def;
    const xs = edge.map((p) => p.x);
    const ys = edge.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    this.cell = Math.max(MIN_CELL, Math.sqrt((w * h) / SQUARES));
    this.reach = Math.max(RIVAL.tight, this.cell * 0.75);
    // A ring of solid squares around the outside means spreading never has to check for the end.
    this.cols = Math.ceil(w / this.cell) + 2;
    this.rows = Math.ceil(h / this.cell) + 2;
    this.x0 = Math.min(...xs) - this.cell;
    this.y0 = Math.min(...ys) - this.cell;

    const count = this.cols * this.rows;
    this.solid = new Uint8Array(count).fill(1);
    this.edgeRoom = new Float32Array(count);
    this.since = new Float64Array(count).fill(Infinity);
    this.owner = new Int8Array(count).fill(-1);
    this.queue = new Int32Array(count + 8);
    this.claimed = new Int8Array(count);
    this.sides = [1, -1, this.cols, -this.cols];
    this.corners = [this.cols + 1, this.cols - 1, 1 - this.cols, -1 - this.cols];

    const clear = Math.max(RIVAL.tight, this.cell * 0.75);
    for (let cy = 1; cy < this.rows - 1; cy++)
      for (let cx = 1; cx < this.cols - 1; cx++) {
        const x = this.middleX(cx);
        const y = this.middleY(cy);
        const i = cy * this.cols + cx;
        this.edgeRoom[i] = round.arena.distance(x, y);
        if (this.edgeRoom[i]! > clear && round.arena.contains(x, y)) this.solid[i] = 0;
      }
  }

  private middleX(cx: number): number {
    return this.x0 + (cx + 0.5) * this.cell;
  }

  private middleY(cy: number): number {
    return this.y0 + (cy + 0.5) * this.cell;
  }

  private column(x: number): number {
    return Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.x0) / this.cell)));
  }

  private row(y: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((y - this.y0) / this.cell)));
  }

  /** A distance the arena edge is certainly not nearer than. Cheap, for skipping exact checks. */
  edgeAtLeast(x: number, y: number): number {
    return this.edgeRoom[this.row(y) * this.cols + this.column(x)]! - this.cell * 0.75;
  }

  /** Take in every wall laid or shattered since the last call. Call it every step. */
  update(): void {
    const { walls, time } = this.round;
    if (this.cuts < walls.cuts.length) {
      const gone = this.standing.filter((s) => !s.alive).map((wall) => ({ wall, time }));
      this.fallen = [...this.fallen.filter((f) => f.time > time - 1), ...gone];
      this.standing = this.standing.filter((s) => s.alive);
    }
    for (; this.cuts < walls.cuts.length; this.cuts++) this.reopen(this.cuts);
    for (; this.segments < walls.segments.length; this.segments++) {
      const s = walls.segments[this.segments]!;
      if (!s.alive) continue;
      this.standing.push(s);
      this.cover(s, time);
    }
  }

  /** Walls shattered after `since`, leaving out those shattered by a Break pressed at `own`. */
  fallenSince(since: number, own: number): WallSegment[] {
    const mine = (time: number) => time >= own && time < own + SIM.dt * 2.5;
    return this.fallen.filter((f) => f.time > since && !mine(f.time)).map((f) => f.wall);
  }

  private cover(s: WallSegment, time: number): void {
    this.eachNear(s.ax, s.ay, s.bx, s.by, (i) => {
      if (this.since[i]! <= time) return;
      this.since[i] = time;
      this.owner[i] = s.owner;
    });
  }

  /** Look again at the area of a cut, keeping the squares that some other wall still covers. */
  private reopen(cut: number): void {
    const { x0, y0, x1, y1 } = this.round.walls.cuts[cut]!;
    const before = new Map<number, number>();
    for (let cy = this.row(y0 - this.reach); cy <= this.row(y1 + this.reach); cy++)
      for (let cx = this.column(x0 - this.reach); cx <= this.column(x1 + this.reach); cx++) {
        const i = cy * this.cols + cx;
        if (this.since[i] === Infinity) continue;
        before.set(i, this.since[i]!);
        this.since[i] = Infinity;
      }
    this.round.walls.near(x0, y0, x1, y1, this.reach * 2 + this.cell, (s) => {
      this.eachNear(s.ax, s.ay, s.bx, s.by, (i) => {
        const was = before.get(i);
        if (was === undefined || this.since[i] !== Infinity) return;
        this.since[i] = was;
        this.owner[i] = s.owner;
      });
    });
  }

  private eachNear(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    visit: (i: number) => void,
  ): void {
    const { reach } = this;
    const cx1 = this.column(Math.max(ax, bx) + reach);
    const cy1 = this.row(Math.max(ay, by) + reach);
    for (let cy = this.row(Math.min(ay, by) - reach); cy <= cy1; cy++)
      for (let cx = this.column(Math.min(ax, bx) - reach); cx <= cx1; cx++)
        if (pointSegmentDistance(this.middleX(cx), this.middleY(cy), ax, ay, bx, by) < reach)
          visit(cy * this.cols + cx);
  }

  /** A fresh picture of the floor as `rider` knows it: rivals' walls only as of `seen`. */
  picture(rider: number, seen: number, into?: Uint8Array): Uint8Array {
    const out = into ?? new Uint8Array(this.solid.length);
    for (let i = 0; i < out.length; i++) {
      const known = this.owner[i] === rider ? this.since[i] !== Infinity : this.since[i]! <= seen;
      out[i] = this.solid[i] === 1 || known ? 1 : 0;
    }
    return out;
  }

  /** Mark a wall that does not exist yet in a picture. */
  block(picture: Uint8Array, ax: number, ay: number, bx: number, by: number): void {
    this.eachNear(ax, ay, bx, by, (i) => {
      picture[i] = 1;
    });
  }

  /** Open a lane in a picture, as Break would. The arena itself stays solid. */
  open(picture: Uint8Array, x: number, y: number, heading: number): void {
    const { reach, runOn, halfWidth } = SIM.break;
    const length = reach + runOn;
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    const inside = halfWidth - SIM.rider.radius;
    for (let along = 0; along <= length; along += this.cell / 2)
      for (let side = -inside; side <= inside; side += this.cell / 2) {
        const i =
          this.row(y + s * along + c * side) * this.cols + this.column(x + c * along - s * side);
        if (this.solid[i] === 0) picture[i] = 0;
      }
  }

  /** The nearest open square to a point, or -1. Close enough never to be across a wall. */
  private openNear(picture: Uint8Array, x: number, y: number): number {
    const cx = this.column(x);
    const cy = this.row(y);
    let best = this.cell * 1.6;
    let found = -1;
    for (let ny = Math.max(0, cy - 2); ny <= Math.min(this.rows - 1, cy + 2); ny++)
      for (let nx = Math.max(0, cx - 2); nx <= Math.min(this.cols - 1, cx + 2); nx++) {
        const i = ny * this.cols + nx;
        if (picture[i] === 1) continue;
        const d = Math.hypot(this.middleX(nx) - x, this.middleY(ny) - y);
        if (d < best) {
          best = d;
          found = i;
        }
      }
    return found;
  }

  /**
   * Share out the open floor: every square goes to whoever can ride there first. Uses up the
   * picture. Returns the area each rider gets, by rider id. Earlier sources win ties.
   */
  share(picture: Uint8Array, sources: readonly Source[], maxLevel = Infinity): number[] {
    const { queue, claimed, sides, corners } = this;
    const areas = [0, 0, 0, 0];
    const waiting = [...sources].sort((a, b) => a.level - b.level);
    let head = 0;
    let tail = 0;
    for (let level = 0; level <= maxLevel; level++) {
      while (waiting.length > 0 && waiting[0]!.level <= level) {
        const { id, x, y } = waiting.shift()!;
        const i = this.openNear(picture, x, y);
        if (i < 0) continue;
        picture[i] = 1;
        claimed[i] = id;
        queue[tail++] = i;
      }
      if (head === tail) {
        if (waiting.length === 0) break;
        continue;
      }
      // Corners count on every other ring only, which makes the rings close to round.
      const rings = level % 2 === 0 ? [sides] : [sides, corners];
      for (const end = tail; head < end; head++) {
        const from = queue[head]!;
        const id = claimed[from]!;
        areas[id]!++;
        for (const ring of rings)
          for (const step of ring) {
            const i = from + step;
            if (picture[i] === 1) continue;
            picture[i] = 1;
            claimed[i] = id;
            queue[tail++] = i;
          }
      }
    }
    return areas.map((n) => n * this.cell * this.cell);
  }
}
