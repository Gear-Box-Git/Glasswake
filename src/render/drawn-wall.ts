import { SIM } from '../sim/config';
import type { WallField } from '../sim/walls';

type Point = readonly [number, number];

/**
 * Lay wall along a smooth curve through some points, for pictures in menus. Returns where a cycle
 * at its end would be. `from` and `to` pick a part of the curve, so a gap can be left.
 */
export function layWall(
  walls: WallField,
  owner: number,
  through: readonly Point[],
  from = 0,
  to = 1,
): { x: number; y: number; heading: number } {
  const at = (i: number) => through[Math.max(0, Math.min(through.length - 1, i))]!;
  const curve = (t: number): Point => {
    const i = Math.min(through.length - 2, Math.floor(t));
    const u = t - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const mix = (k: 0 | 1) =>
      b[k] +
      0.5 *
        u *
        (c[k] -
          a[k] +
          u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k])));
    return [mix(0), mix(1)];
  };
  const end = through.length - 1;
  let [ax, ay] = curve(from * end);
  let s0 = from * 10000;
  let heading = 0;
  for (let t = from * end; t < to * end; ) {
    t = Math.min(to * end, t + 0.002);
    const [bx, by] = curve(t);
    const length = Math.hypot(bx - ax, by - ay);
    if (length < SIM.wall.spacing && t < to * end) continue;
    if (length === 0) break;
    heading = Math.atan2(by - ay, bx - ax);
    walls.add({ owner, ax, ay, bx, by, s0, s1: s0 + length });
    s0 += length;
    [ax, ay] = [bx, by];
  }
  return { x: ax, y: ay, heading };
}
