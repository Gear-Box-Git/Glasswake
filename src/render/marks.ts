import { COLOURS, PLAYERS } from './palette';

const paths = new Map<number, Path2D>();

/** A rider's mark, centred on 0, 0 and pointing right. About 16 long and 8 tall. */
export function markPath(id: number): Path2D {
  let path = paths.get(id);
  if (!path) {
    path = new Path2D(PLAYERS[id]!.mark);
    paths.set(id, path);
  }
  return path;
}

/** A block of a rider's colour, with their mark on it when marks are on. `h` is 28 in the HUD. */
export function drawChip(
  ctx: CanvasRenderingContext2D,
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  marks: boolean,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fillStyle = PLAYERS[id]!.colour;
  ctx.fill();
  if (!marks) return;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  const k = Math.min(w / 19, h / 12);
  ctx.scale(k, k);
  ctx.fillStyle = COLOURS.outline;
  ctx.fill(markPath(id));
  ctx.restore();
}
