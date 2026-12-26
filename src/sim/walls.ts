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

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Every wall in the round. `segments` and `cuts` only grow. A renderer can draw just the new
 * segments, and repaint just the area of each new cut.
 */
export class WallField {
  readonly segments: WallSegment[] = [];
  /** The area of every shatter and cleared scrap so far. All wall that was removed lies inside one. */
  readonly cuts: Box[] = [];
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

  /** Cut a clean lane through every wall in it, and clear away any tiny scraps left beside it. */
  cutLane(ox: number, oy: number, angle: number, length: number, halfWidth: number): BrokenPiece[] {
    const reach = Math.hypot(length, halfWidth);
    const cuts = new Map<WallSegment, [number, number]>();
    this.near(ox, oy, ox, oy, reach, (s) => {
      if (cuts.has(s)) return;
      const range = clipToLane(s.ax, s.ay, s.bx, s.by, ox, oy, angle, length, halfWidth);
      if (range) cuts.set(s, range);
    });
    if (cuts.size === 0) return [];

    const pieces: BrokenPiece[] = [];
    const removed = [...cuts.keys()];
    /** Where the cut left new ends, for each owner. */
    const ends = new Map<number, Set<number>>();
    for (const [s, [t0, t1]] of cuts) {
      s.alive = false;
      const at = (t: number) => s.s0 + (s.s1 - s.s0) * t;
      const own = ends.get(s.owner) ?? new Set<number>();
      ends.set(s.owner, own);
      own.add(at(t0)).add(at(t1));
      const x = (t: number) => s.ax + (s.bx - s.ax) * t;
      const y = (t: number) => s.ay + (s.by - s.ay) * t;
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
    for (const [owner, own] of ends) removed.push(...this.clearScraps(owner, own));
    this.forget(removed);
    return pieces;
  }

  /** Clear away a rider's newest stretch of wall if it is only a scrap. */
  clearNewestScrap(owner: number): void {
    const run = this.runs(owner).at(-1);
    if (!run || run.at(-1)!.s1 - run[0]!.s0 >= SIM.break.minScrap) return;
    for (const s of run) s.alive = false;
    this.forget(run);
  }

  /** Drop dead segments from the grid and tell renderers which area to repaint. */
  private forget(removed: readonly WallSegment[]): void {
    for (const [key, cell] of this.grid) {
      const kept = cell.filter((s) => s.alive);
      if (kept.length !== cell.length) this.grid.set(key, kept);
    }
    this.cuts.push({
      x0: Math.min(...removed.flatMap((s) => [s.ax, s.bx])),
      y0: Math.min(...removed.flatMap((s) => [s.ay, s.by])),
      x1: Math.max(...removed.flatMap((s) => [s.ax, s.bx])),
      y1: Math.max(...removed.flatMap((s) => [s.ay, s.by])),
    });
  }

  private clearScraps(owner: number, ends: ReadonlySet<number>): WallSegment[] {
    const scraps = this.runs(owner).filter((run) => {
      const start = run[0]!.s0;
      const end = run[run.length - 1]!.s1;
      return end - start < SIM.break.minScrap && (ends.has(start) || ends.has(end));
    });
    for (const s of scraps.flat()) s.alive = false;
    return scraps.flat();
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
