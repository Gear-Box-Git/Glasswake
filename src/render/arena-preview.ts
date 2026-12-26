import type { ArenaDef, RiderCount } from '../sim/arena';
import type { Vec } from '../sim/geometry';
import { COLOURS } from './palette';
import { STAGE } from './view';

/** An arrowhead `size` long, pointing along `heading`, with its middle at x, y. */
function arrow({ x, y }: Vec, heading: number, size: number): Path2D {
  const path = new Path2D();
  for (const [along, across] of [
    [0.6, 0],
    [-0.4, 0.4],
    [-0.4, -0.4],
  ] as const) {
    const [a, b] = [along * size, across * size];
    path.lineTo(
      x + a * Math.cos(heading) - b * Math.sin(heading),
      y + a * Math.sin(heading) + b * Math.cos(heading),
    );
  }
  path.closePath();
  return path;
}

/**
 * Draws a small map of an arena in a box `width` wide and `width * 9 / 16` high, with its top left
 * corner at x, y. With `riders`, arrows show where that many start. They are white because places
 * are shuffled, so no colour owns one.
 */
export function drawArenaPreview(
  ctx: CanvasRenderingContext2D,
  def: ArenaDef,
  x: number,
  y: number,
  width: number,
  riders?: RiderCount,
): void {
  const scale = width / STAGE.width;
  const floor = new Path2D();
  for (const poly of [def.edge, ...def.blocks]) {
    const shape = new Path2D();
    for (const p of poly) shape.lineTo(p.x, p.y);
    shape.closePath();
    floor.addPath(shape);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = COLOURS.outside;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.fillStyle = COLOURS.floor;
  ctx.fill(floor, 'evenodd');
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineJoin = 'round';
  // A true-to-scale line would all but vanish in a small box.
  ctx.lineWidth = Math.max(8, 2 / scale);
  ctx.stroke(floor);
  ctx.fillStyle = COLOURS.text;
  if (riders)
    for (const s of def.spawns[riders]) ctx.fill(arrow(s, s.heading, Math.max(70, 9 / scale)));
  ctx.restore();
}
