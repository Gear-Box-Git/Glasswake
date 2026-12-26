import { SIM } from './config';
import { clipToLane, pointSegmentDistance, segmentDistance } from './geometry';
import type { BrokenPiece } from './types';

export interface WallSegment {
  readonly owner: number;
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  /**
   * How far the owner had ridden at each end. Two segments of one owner join up exactly when one's
   * `s1` equals the other's `s0`; anything else between them is a gap.
   */
  readonly s0: number;
  readonly s1: number;
  /** False once shattered. */
  alive: boolean;
}

const CELL = 48;
const cellOf = (v: number) => Math.floor(v / CELL);
const keyOf = (cx: number, cy: number) => (cx + 512) * 4096 + (cy + 512);

/**
 * Every wall in the round. `segments` only grows, and `revision` goes up whenever existing wall is
 * removed, so a renderer can draw just the new segments until the revision changes.
 */
export class WallField {
  readonly segments: WallSegment[] = [];
  revision = 0;
  private readonly grid = new Map<number, WallSegment[]>();

  add(seg: Omit<WallSegment, 'alive'>): WallSegment {
    const s: WallSegment = { ...seg, alive: true };
    this.segments.push(s);
    this.eachCell(s.ax, s.ay, s.bx, s.by, 0, (key) => {
      const cell = this.grid.get(key);
      if (cell) cell.push(s);
      else this.grid.set(key, [s]);
    });
    return s;
  }

  private eachCell(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    pad: number,
    visit: (key: number) => void,
  ): void {
    const x1 = cellOf(Math.max(ax, bx) + pad);
    const y1 = cellOf(Math.max(ay, by) + pad);
    for (let cx = cellOf(Math.min(ax, bx) - pad); cx <= x1; cx++)
      for (let cy = cellOf(Math.min(ay, by) - pad); cy <= y1; cy++) visit(keyOf(cx, cy));
  }

  /** Visit living segments that may lie within `pad` of segment AB. One can be visited twice. */
  near(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    pad: number,
    visit: (seg: WallSegment) => void,
  ): void {
    this.eachCell(ax, ay, bx, by, pad, (key) => {
      const cell = this.grid.get(key);
      if (cell) for (const s of cell) if (s.alive) visit(s);
    });
  }

  /** Distance from a point to the middle of the nearest accepted wall, or Infinity beyond `max`. */
  distance(x: number, y: number, max: number, accept?: (seg: WallSegment) => boolean): number {
    let best = Infinity;
    this.near(x, y, x, y, max, (s) => {
      if (accept && !accept(s)) return;
      const d = pointSegmentDistance(x, y, s.ax, s.ay, s.bx, s.by);
      if (d < best && d <= max) best = d;
    });
    return best;
  }

  /** The nearest accepted wall within `max` of segment AB. */
  touching(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    max: number,
    accept: (seg: WallSegment) => boolean,
  ): WallSegment | null {
    let hit: WallSegment | null = null;
    let best = max;
    this.near(ax, ay, bx, by, max, (s) => {
      if (!accept(s)) return;
      const d = segmentDistance(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by);
      if (d < best) {
        best = d;
        hit = s;
      }
    });
    return hit;
  }

  /**
   * Cut a clean lane through every wall in it. `liveEnds` holds, for each rider, how far along its
   * newest wall ends, so that a short but still growing wall is not mistaken for a scrap.
   */
  cutLane(
    ox: number,
    oy: number,
    angle: number,
    length: number,
    halfWidth: number,
    liveEnds: readonly number[],
  ): BrokenPiece[] {
    const reach = Math.hypot(length, halfWidth);
    const cuts = new Map<WallSegment, [number, number]>();
    this.near(ox, oy, ox, oy, reach, (s) => {
      if (cuts.has(s)) return;
      const range = clipToLane(s.ax, s.ay, s.bx, s.by, ox, oy, angle, length, halfWidth);
      if (range) cuts.set(s, range);
    });
    if (cuts.size === 0) return [];

    const pieces: BrokenPiece[] = [];
    const owners = new Set<number>();
    for (const [s, [t0, t1]] of cuts) {
      s.alive = false;
      owners.add(s.owner);
      const x = (t: number) => s.ax + (s.bx - s.ax) * t;
      const y = (t: number) => s.ay + (s.by - s.ay) * t;
      const at = (t: number) => s.s0 + (s.s1 - s.s0) * t;
      const mid = (t0 + t1) / 2;
      pieces.push({ x: x(mid), y: y(mid), owner: s.owner });
      if (t0 > 0)
        this.add({
          owner: s.owner,
          ax: s.ax,
          ay: s.ay,
          bx: x(t0),
          by: y(t0),
          s0: s.s0,
          s1: at(t0),
        });
      if (t1 < 1)
        this.add({
          owner: s.owner,
          ax: x(t1),
          ay: y(t1),
          bx: s.bx,
          by: s.by,
          s0: at(t1),
          s1: s.s1,
        });
    }
    for (const owner of owners) this.clearScraps(owner, liveEnds[owner]!, pieces);
    for (const [key, cell] of this.grid) {
      const kept = cell.filter((s) => s.alive);
      if (kept.length !== cell.length) this.grid.set(key, kept);
    }
    this.revision++;
    return pieces;
  }

  private clearScraps(owner: number, liveEnd: number, pieces: BrokenPiece[]): void {
    for (const run of this.runs(owner)) {
      const end = run[run.length - 1]!.s1;
      if (end - run[0]!.s0 >= SIM.break.minScrap || end === liveEnd) continue;
      for (const s of run) {
        s.alive = false;
        pieces.push({ x: (s.ax + s.bx) / 2, y: (s.ay + s.by) / 2, owner });
      }
    }
  }

  /** One rider's living wall as unbroken stretches, oldest first. */
  runs(owner: number): WallSegment[][] {
    const own = this.segments.filter((s) => s.alive && s.owner === owner);
    own.sort((a, b) => a.s0 - b.s0);
    const out: WallSegment[][] = [];
    let last: WallSegment | undefined;
    for (const s of own) {
      if (last && last.s1 === s.s0) out[out.length - 1]!.push(s);
      else out.push([s]);
      last = s;
    }
    return out;
  }
}
