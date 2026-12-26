import { SIM } from '../sim/config';
import { COLOURS } from './palette';

/** The concept art draws 124 units between axles, measured on its own grid. */
const ART_REAR_AXLE = -60;
const SCALE = SIM.rider.length / 124;

const bars = new Path2D('M14 -31L24 -24L28 0L24 24L14 31');
const body = new Path2D('M-40 -11L-22 -18L8 -18L28 -8L28 8L8 18L-22 18L-40 11Z');
const forks = new Path2D('M26 -14H54M26 14H54');
const spine = new Path2D('M-60 0H64');
const wheels = new Path2D();
wheels.roundRect(-72, -11, 44, 22, 9);
wheels.roundRect(34, -10, 42, 20, 9);

/** Draw a cycle with its rear axle at x, y. `size` is only for menus; the game always uses 1. */
export function drawCycle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  colour: string,
  size = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(SCALE * size, SCALE * size);
  ctx.translate(-ART_REAR_AXLE, 0);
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
  ctx.fill(wheels);
  stroke(forks, colour, 5);
  stroke(bars, colour, 8);
  ctx.fillStyle = colour;
  ctx.fill(body);
  stroke(body, colour, 3);
  ctx.beginPath();
  ctx.arc(-8, 0, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = COLOURS.outline;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}
