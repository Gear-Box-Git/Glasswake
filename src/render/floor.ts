import type { ArenaDef } from '../sim/arena';
import { SIM } from '../sim/config';
import type { Vec } from '../sim/geometry';
import { FLOORS, type FloorPattern, PATTERNS } from './floor-patterns';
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

/**
 * Keep drawing to the open floor: inside the edge and outside every block. Blocks are taken away one
 * by one, so they may overlap each other or the edge.
 */
export function clipToFloor(ctx: CanvasRenderingContext2D, def: ArenaDef): void {
  ctx.beginPath();
  trace(ctx, def.edge);
  ctx.clip();
  for (const block of def.blocks) {
    ctx.beginPath();
    ctx.rect(0, 0, STAGE.width, STAGE.height);
    trace(ctx, block);
    ctx.clip('evenodd');
  }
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
  clipToFloor(ctx, def);
  ctx.fillStyle = COLOURS.floor;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  drawPattern(ctx, (FLOORS[def.id] ?? PATTERNS.plates)());
  ctx.restore();
  return ctx.canvas;
}

export function drawPattern(ctx: CanvasRenderingContext2D, { fine, bold }: FloorPattern): void {
  ctx.strokeStyle = COLOURS.floorLine;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 1.5;
  ctx.stroke(fine);
  ctx.lineWidth = 4;
  ctx.stroke(bold);
}

/** The deadly white line. It goes on after every effect, so that nothing hides it. */
export function drawEdge(ctx: CanvasRenderingContext2D, def: ArenaDef): void {
  ctx.beginPath();
  for (const poly of [def.edge, ...def.blocks]) trace(ctx, poly);
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = SIM.edgeHalfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
}
