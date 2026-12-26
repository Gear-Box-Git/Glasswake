import type { ArenaDef } from '../sim/arena';
import { SIM } from '../sim/config';
import type { Vec } from '../sim/geometry';
import { COLOURS } from './palette';
import { createLayer, STAGE } from './view';

function trace(ctx: CanvasRenderingContext2D, poly: readonly Vec[]): void {
  poly.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

/** Faint hexagonal plates and vents, as on the workshop roof in the concept art. */
export function plates(ctx: CanvasRenderingContext2D): void {
  const r = 90;
  const h = (r * Math.sqrt(3)) / 2;
  ctx.strokeStyle = COLOURS.floorLine;
  for (let col = 0; col * r * 1.5 < STAGE.width + r; col++)
    for (let row = 0; row * h * 2 < STAGE.height + h * 2; row++) {
      const x = col * r * 1.5;
      const y = row * h * 2 + (col % 2) * h;
      ctx.beginPath();
      for (let i = 0; i < 6; i++)
        ctx.lineTo(
          x + (r - 2) * Math.cos((i * Math.PI) / 3),
          y + (r - 2) * Math.sin((i * Math.PI) / 3),
        );
      ctx.closePath();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if ((col * 7 + row * 5) % 6 !== 0) continue;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(x - 32, y + i * 11);
        ctx.lineTo(x + 32, y + i * 11);
      }
      ctx.lineWidth = 4;
      ctx.stroke();
    }
}

/** Paint the parts of an arena that never change, once per arena and window size. */
export function paintFloor(def: ArenaDef, scale: number): HTMLCanvasElement {
  const ctx = createLayer(STAGE.width * scale, STAGE.height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = COLOURS.outside;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);

  ctx.save();
  ctx.beginPath();
  trace(ctx, def.edge);
  ctx.fillStyle = COLOURS.floor;
  ctx.fill();
  ctx.clip();
  plates(ctx);
  ctx.restore();

  ctx.beginPath();
  for (const b of def.blocks) trace(ctx, b);
  ctx.fillStyle = COLOURS.outside;
  ctx.fill();

  ctx.beginPath();
  for (const poly of [def.edge, ...def.blocks]) trace(ctx, poly);
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = SIM.edgeHalfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  return ctx.canvas;
}
