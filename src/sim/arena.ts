import { pointInPolygon, pointSegmentDistance, segmentDistance, type Vec } from './geometry';

export interface Spawn extends Vec {
  /** Radians. 0 points right and PI / 2 points down, as on screen. */
  heading: number;
}

/** An arena is plain data, so adding one means adding one file and listing it in `arenas/index.ts`. */
export interface ArenaDef {
  id: string;
  name: string;
  /** The deadly outer edge, as a closed polygon. Keep it inside 1600 x 900, above y = 812 for the HUD. */
  edge: readonly Vec[];
  /** Solid blocks inside the arena, each a closed polygon. Deadly, and Break cannot shatter them. */
  blocks: readonly (readonly Vec[])[];
  /** Exactly four starting places. With fewer riders, the first ones are used. */
  spawns: readonly Spawn[];
}

type Edge = readonly [number, number, number, number];

const closedEdges = (poly: readonly Vec[]): Edge[] =>
  poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    return [a.x, a.y, b.x, b.y] as const;
  });

export class Arena {
  private readonly edges: Edge[];

  constructor(readonly def: ArenaDef) {
    this.edges = [def.edge, ...def.blocks].flatMap(closedEdges);
  }

  /** True on open floor: inside the edge and outside every block. */
  contains(x: number, y: number): boolean {
    return (
      pointInPolygon(x, y, this.def.edge) && !this.def.blocks.some((b) => pointInPolygon(x, y, b))
    );
  }

  /** Distance from a point to the nearest edge or block side. */
  distance(x: number, y: number): number {
    let best = Infinity;
    for (const [ax, ay, bx, by] of this.edges)
      best = Math.min(best, pointSegmentDistance(x, y, ax, ay, bx, by));
    return best;
  }

  /** Distance from a segment to the nearest edge or block side. */
  distanceToSegment(ax: number, ay: number, bx: number, by: number): number {
    let best = Infinity;
    for (const [cx, cy, dx, dy] of this.edges)
      best = Math.min(best, segmentDistance(ax, ay, bx, by, cx, cy, dx, dy));
    return best;
  }
}
