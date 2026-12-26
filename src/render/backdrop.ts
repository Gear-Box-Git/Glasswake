import { WallField } from '../sim/walls';
import { drawCycle } from './cycle';
import { layWall } from './drawn-wall';
import { drawPattern } from './floor';
import { PATTERNS } from './floor-patterns';
import { COLOURS } from './palette';
import { createLayer, STAGE, type Stage } from './view';
import { WallLayer } from './wall-layer';

/** Where four cycles have ridden. They keep to the sides, clear of the menu in the middle. */
const RIDES = [
  [
    [-60, 610],
    [70, 560],
    [170, 640],
    [150, 790],
    [250, 850],
    [420, 800],
  ],
  [
    [1660, 250],
    [1530, 300],
    [1420, 220],
    [1440, 100],
    [1375, 40],
    [1330, 130],
  ],
  [
    [200, -60],
    [230, 70],
    [120, 150],
    [70, 270],
    [170, 360],
    [230, 440],
  ],
  [
    [1390, 960],
    [1370, 840],
    [1480, 760],
    [1530, 640],
    [1430, 560],
    [1370, 470],
  ],
] as const;

let picture: HTMLCanvasElement | null = null;

/** The workshop roof behind every menu. Painted once for each window size. */
export function drawBackdrop(stage: Stage): void {
  const { width, height } = stage.pixels;
  if (picture?.width !== width || picture.height !== height) picture = paint(width, height);
  stage.ctx.setTransform(1, 0, 0, 1, 0, 0);
  stage.ctx.drawImage(picture, 0, 0);
}

function paint(width: number, height: number): HTMLCanvasElement {
  const ctx = createLayer(width, height);
  const scale = Math.max(width / STAGE.width, height / STAGE.height);
  ctx.translate((width - STAGE.width * scale) / 2, (height - STAGE.height * scale) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = COLOURS.floor;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  drawPattern(ctx, PATTERNS.plates());
  const field = new WallField();
  const ends = RIDES.map((ride, i) => layWall(field, i, ride));
  const walls = new WallLayer(field, scale);
  walls.drawGlow(ctx);
  walls.drawWalls(ctx);
  ends.forEach((e, i) => {
    drawCycle(ctx, e.x, e.y, e.heading, i);
  });
  return ctx.canvas;
}
