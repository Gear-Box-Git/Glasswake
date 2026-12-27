export interface Vec {
  x: number;
  y: number;
}

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, hi));

/** Wrap an angle into (-PI, PI]. */
export function wrapAngle(a: number): number {
  const t = a % (Math.PI * 2);
  return t > Math.PI ? t - Math.PI * 2 : t <= -Math.PI ? t + Math.PI * 2 : t;
}

export function pointSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  const ex = px - ax - t * dx;
  const ey = py - ay - t * dy;
  // Not Math.hypot, which is many times slower. This runs more than anything else in the game.
  return Math.sqrt(ex * ex + ey * ey);
}

const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

/** Shortest distance between segments AB and CD, or 0 when they cross. */
export function segmentDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number {
  const d1 = cross(bx - ax, by - ay, cx - ax, cy - ay);
  const d2 = cross(bx - ax, by - ay, dx - ax, dy - ay);
  const d3 = cross(dx - cx, dy - cy, ax - cx, ay - cy);
  const d4 = cross(dx - cx, dy - cy, bx - cx, by - cy);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(
    pointSegmentDistance(ax, ay, cx, cy, dx, dy),
    pointSegmentDistance(bx, by, cx, cy, dx, dy),
    pointSegmentDistance(cx, cy, ax, ay, bx, by),
    pointSegmentDistance(dx, dy, ax, ay, bx, by),
  );
}

export function pointInPolygon(x: number, y: number, poly: readonly Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * The part of segment AB inside a rectangle that starts at (ox, oy), points along `angle`, is
 * `length` long and reaches `halfWidth` to each side. Returns the range along AB, or null.
 */
export function clipToLane(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ox: number,
  oy: number,
  angle: number,
  length: number,
  halfWidth: number,
): [number, number] | null {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const ua = (ax - ox) * c + (ay - oy) * s;
  const va = (ay - oy) * c - (ax - ox) * s;
  const du = (bx - ax) * c + (by - ay) * s;
  const dv = (by - ay) * c - (bx - ax) * s;
  let t0 = 0;
  let t1 = 1;
  const sides: [number, number][] = [
    [-du, ua],
    [du, length - ua],
    [-dv, va + halfWidth],
    [dv, halfWidth - va],
  ];
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 >= t1) return null;
  }
  return [t0, t1];
}
