import type { Spawn } from '../arena';
import type { Vec } from '../geometry';

/** The middle of the space an arena can use. Every arena here is balanced around it. */
export const CENTRE: Readonly<Vec> = { x: 800, y: 445 };

/** A box with its corners cut off at 45 degrees. */
export const cutBox = (x0: number, y0: number, x1: number, y1: number, cut: number): Vec[] => [
  { x: x0 + cut, y: y0 },
  { x: x1 - cut, y: y0 },
  { x: x1, y: y0 + cut },
  { x: x1, y: y1 - cut },
  { x: x1 - cut, y: y1 },
  { x: x0 + cut, y: y1 },
  { x: x0, y: y1 - cut },
  { x: x0, y: y0 + cut },
];

/** Points followed by the same points turned half way round the centre. */
export const andTurned = (points: readonly Vec[]): Vec[] => [
  ...points,
  ...points.map((p) => ({ x: CENTRE.x * 2 - p.x, y: CENTRE.y * 2 - p.y })),
];

/** A starting place `dx, dy` from the centre. `degrees` is 0 for right and 90 for down. */
export const start = (dx: number, dy: number, degrees: number): Spawn => ({
  x: CENTRE.x + dx,
  y: CENTRE.y + dy,
  heading: (degrees * Math.PI) / 180,
});

/** Starting places, each followed by its twin turned half way round: neither is better. */
export const facing = (...starts: readonly Spawn[]): Spawn[] =>
  starts.flatMap((s) => [
    s,
    { x: CENTRE.x * 2 - s.x, y: CENTRE.y * 2 - s.y, heading: s.heading + Math.PI },
  ]);

/** One starting place in each quarter of the arena, as mirror images, so all four are equal. */
export const mirrored = ({ x, y, heading }: Spawn): Spawn[] => {
  const right = CENTRE.x * 2 - x;
  const low = CENTRE.y * 2 - y;
  return [
    { x, y, heading },
    { x: right, y: low, heading: heading + Math.PI },
    { x: right, y, heading: Math.PI - heading },
    { x, y: low, heading: -heading },
  ];
};

/**
 * Three starting places in the middle, fanning outwards: up to the left, up to the right, and
 * down. In an arena with an open middle it measured fairer than two riders facing one.
 */
export const FAN: readonly Spawn[] = [
  start(-120, -40, 200),
  start(120, -40, 340),
  start(0, -60, 90),
];
