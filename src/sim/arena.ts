import { pointInPolygon, pointSegmentDistance, segmentDistance, type Vec } from './geometry';

export interface Spawn extends Vec {
  /** Radians. 0 points right and PI / 2 points down, as on screen. */
  heading: number;
}

/** How many riders a round can have. */
export type RiderCount = 2 | 3 | 4;

/** An arena is plain data, so adding one means adding one file and listing it in `arenas/index.ts`. */
export interface ArenaDef {
  id: string;
  name: string;
  /** One short line for the menu on how this arena rides. */
  blurb: string;
  /** The deadly outer edge, as a closed polygon. Keep it inside 1600 x 900, above y = 812 for the HUD. */
  edge: readonly Vec[];
  /** Solid blocks inside the arena, each a closed polygon. Deadly, and Break cannot shatter them. */
  blocks: readonly (readonly Vec[])[];
  /** Starting places for each number of riders. Each list is as long as its number. */
  spawns: Readonly<Record<RiderCount, readonly Spawn[]>>;
}

const CELL = 40;

type Edge = readonly [number, number, number, number];

const closedEdges = (poly: readonly Vec[]): Edge[] =>
  poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    return [a.x, a.y, b.x, b.y] as const;
  });

export class Arena {
  private readonly edges: Edge[];
  /** For each square of floor asked about so far, the only sides that can be nearest inside it. */
  private readonly nearest = new Map<number, Edge[]>();

  constructor(readonly def: ArenaDef) {
    this.edges = [def.edge, ...def.blocks].flatMap(closedEdges);
  }

  /** True on open floor: inside the edge and outside every block. */
  contains(x: number, y: number): boolean {
    return (
      pointInPolygon(x, y, this.def.edge) && !this.def.blocks.some((b) => pointInPolygon(x, y, b))
    );
  }

  /** Distance from a point to the nearest edge or block side. Rivals ask this very often. */
  distance(x: number, y: number): number {
    let best = Infinity;
    for (const [ax, ay, bx, by] of this.sidesNear(x, y))
      best = Math.min(best, pointSegmentDistance(x, y, ax, ay, bx, by));
    return best;
  }

  private sidesNear(x: number, y: number): readonly Edge[] {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    // Far outside the stage there is nothing worth remembering.
    if (Math.abs(cx) > 500 || Math.abs(cy) > 500) return this.edges;
    const key = (cx + 512) * 1024 + cy + 512;
    let sides = this.nearest.get(key);
    if (!sides) {
      const away = this.edges.map(([ax, ay, bx, by]) =>
        pointSegmentDistance((cx + 0.5) * CELL, (cy + 0.5) * CELL, ax, ay, bx, by),
      );
      // No point of a square is further than half its diagonal from the middle.
      const limit = Math.min(...away) + CELL * Math.SQRT2 + 1e-6;
      sides = this.edges.filter((_, i) => away[i]! <= limit);
      this.nearest.set(key, sides);
    }
    return sides;
  }

  /** Distance from a segment to the nearest edge or block side. */
  distanceToSegment(ax: number, ay: number, bx: number, by: number): number {
    let best = Infinity;
    for (const [cx, cy, dx, dy] of this.edges)
      best = Math.min(best, segmentDistance(ax, ay, bx, by, cx, cy, dx, dy));
    return best;
  }
}
