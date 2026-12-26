import type { ArenaDef } from '../sim/arena';
import { SIM } from '../sim/config';
import type { Vec } from '../sim/geometry';
import { FLOORS, PATTERNS } from './floor-patterns';
import { COLOURS } from './palette';
import { createLayer, STAGE } from './view';

function trace(ctx: CanvasRenderingContext2D, poly: readonly Vec[]): void {
  poly.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

/** Bars along the top and bottom of the stage, outside the arena: x and width. */
const TRIM = [
  [20, 60],
  [110, 240],
  [390, 120],
  [950, 300],
  [1290, 60],
  [1390, 180],
] as const;

/** Trace the arena's floor: inside the edge and outside every block. Clip to it with 'evenodd'. */
export function traceFloor(ctx: CanvasRenderingContext2D, def: ArenaDef): void {
  ctx.beginPath();
  for (const poly of [def.edge, ...def.blocks]) trace(ctx, poly);
}

/** Paint the parts of an arena that never change, once per arena and window size. */
export function paintFloor(def: ArenaDef, scale: number): HTMLCanvasElement {
  const ctx = createLayer(STAGE.width * scale, STAGE.height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = COLOURS.outside;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.strokeStyle = COLOURS.floorLine;
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (const y of [12, STAGE.height - 7])
    for (const [x, w] of TRIM) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
    }
  ctx.stroke();

  ctx.save();
  traceFloor(ctx, def);
  ctx.fillStyle = COLOURS.floor;
  ctx.fill('evenodd');
  ctx.clip('evenodd');
  const { fine, bold } = (FLOORS[def.id] ?? PATTERNS.plates)();
  ctx.lineCap = 'butt';
  ctx.lineWidth = 1.5;
  ctx.stroke(fine);
  ctx.lineWidth = 4;
  ctx.stroke(bold);
  ctx.restore();
  return ctx.canvas;
}

/** The deadly white line. It goes on after every effect, so that nothing hides it. */
export function drawEdge(ctx: CanvasRenderingContext2D, def: ArenaDef): void {
  traceFloor(ctx, def);
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = SIM.edgeHalfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
}
