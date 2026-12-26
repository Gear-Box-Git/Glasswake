import { SIM } from '../sim/config';
import { markPath } from './marks';
import { COLOURS, PLAYERS } from './palette';

/** The concept art draws 124 units between axles, measured on its own grid. */
const ART_REAR_AXLE = -60;
const SCALE = SIM.rider.length / 124;

interface Shapes {
  bars: Path2D;
  body: Path2D;
  forks: Path2D;
  spine: Path2D;
  rear: Path2D;
  front: Path2D;
}

let shapes: Shapes | undefined;
function getShapes(): Shapes {
  if (shapes) return shapes;
  const rear = new Path2D();
  rear.roundRect(-72, -11, 44, 22, 9);
  const front = new Path2D();
  front.roundRect(34, -10, 42, 20, 9);
  shapes = {
    bars: new Path2D('M14 -31L24 -24L28 0L24 24L14 31'),
    body: new Path2D('M-40 -11L-22 -18L8 -18L28 -8L28 8L8 18L-22 18L-40 11Z'),
    forks: new Path2D('M26 -14H54M26 14H54'),
    spine: new Path2D('M-60 0H64'),
    rear,
    front,
  };
  return shapes;
}

export interface CycleLook {
  /** Only for menus; the game always uses 1. */
  size?: number;
  /** Show the rider's colour-blind mark in place of the lamp. */
  marks?: boolean;
  /** How ready Pinch is, 0 to 1. The rear wheel, where the wall comes out, fills to match. */
  pinch?: number;
}

/** Draw a rider's cycle with its rear axle at x, y. */
export function drawCycle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  id: number,
  look: CycleLook = {},
): void {
  ctx.save();
  enter(ctx, x, y, heading, look.size ?? 1);
  paint(ctx, id, look);
  ctx.restore();
}

/**
 * Draw only the rear wheel again. Walls go over cycles, so that handlebars never hide a wall, and
 * then this covers the end of the wall that is still coming off the wheel. It is no wider than what
 * can crash, so it cannot hide a wall that its rider has survived.
 */
export function drawRearWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  id: number,
  look: CycleLook = {},
): void {
  const half = SIM.rider.radius / SCALE;
  ctx.save();
  enter(ctx, x, y, heading, look.size ?? 1);
  ctx.beginPath();
  ctx.rect(-80, -half, 58, half * 2);
  ctx.clip();
  paint(ctx, id, look);
  ctx.restore();
}

function enter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  size: number,
): void {
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(SCALE * size, SCALE * size);
  ctx.translate(-ART_REAR_AXLE, 0);
}

function paint(
  ctx: CanvasRenderingContext2D,
  id: number,
  { marks = false, pinch = 1 }: CycleLook,
): void {
  const { bars, body, forks, spine, rear, front } = getShapes();
  const { colour } = PLAYERS[id]!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const stroke = (path: Path2D, style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke(path);
  };
  stroke(spine, COLOURS.outline, 32);
  stroke(bars, COLOURS.outline, 20);
  stroke(body, COLOURS.outline, 14);
  ctx.fillStyle = '#fff';
  ctx.fill(front);
  if (pinch < 1) {
    ctx.fillStyle = COLOURS.floorLine;
    ctx.fill(rear);
    ctx.save();
    ctx.clip(rear);
    ctx.fillStyle = '#fff';
    // The body covers the wheel from -41 on.
    ctx.fillRect(-72, -11, 31 * pinch, 22);
    ctx.restore();
  } else ctx.fill(rear);
  stroke(forks, colour, 5);
  stroke(bars, colour, 8);
  ctx.fillStyle = colour;
  ctx.fill(body);
  stroke(body, colour, 3);
  if (marks) {
    ctx.translate(-8, 0);
    ctx.scale(3, 3);
    ctx.fillStyle = COLOURS.outline;
    ctx.fill(markPath(id));
    return;
  }
  ctx.beginPath();
  ctx.arc(-8, 0, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = COLOURS.outline;
  ctx.lineWidth = 5;
  ctx.stroke();
}
