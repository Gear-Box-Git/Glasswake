import type { Match } from '../sim/match';
import { drawText, textWidth } from './lettering';
import { drawChip } from './marks';
import { COLOURS, PLAYERS } from './palette';
import { STAGE } from './view';

const TOP = 824;
const HEIGHT = 60;
const PIPS = 6;

export function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string = COLOURS.outline,
  line: string = COLOURS.edge,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.stroke();
}

function pip(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, 16, 28, 5);
  ctx.fillStyle = colour;
  ctx.fill();
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

export interface HudOptions {
  marks: boolean;
  /** Whether a rider's Break press was just refused. */
  breakRefused(id: number): boolean;
}

/** Scores, round clock, and a Break meter for each human. All of it sits outside the arena. */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  match: Match,
  humans: readonly number[],
  { marks, breakRefused }: HudOptions,
): void {
  const time = clock(match.round.time);
  const timeWidth = textWidth(time, 28) + 48;
  drawPanel(ctx, (STAGE.width - timeWidth) / 2, 10, timeWidth, 56);
  drawText(ctx, time, STAGE.width / 2, 24, { size: 28, colour: COLOURS.text, align: 'centre' });

  drawPanel(ctx, 40, TOP, match.scores.length * 78 + 16, HEIGHT);
  match.scores.forEach((score, i) => {
    const x = 60 + i * 78;
    ctx.globalAlpha = match.round.riders[i]!.alive ? 1 : 0.35;
    drawChip(ctx, i, x, TOP + 16, 26, 28, marks);
    drawText(ctx, String(score), x + 38, TOP + 18, { size: 24, colour: COLOURS.text });
    ctx.globalAlpha = 1;
  });

  const label = textWidth('BREAK', 24);
  // Full meters are all white, so each needs a label when there are several.
  const labelled = marks || humans.length > 1;
  const lead = labelled ? 34 : 0;
  const meter = lead + PIPS * 21;
  const width = 24 + label + humans.length * (meter + 24) + 4;
  const left = 1560 - width;
  if (humans.length === 0) return;
  drawPanel(ctx, left, TOP, width, HEIGHT);
  drawText(ctx, 'BREAK', left + 22, TOP + 18, { size: 24, colour: COLOURS.text });
  humans.forEach((id, h) => {
    const { charge } = match.round.riders[id]!;
    const start = left + 22 + label + 20 + h * (meter + 24);
    if (labelled) drawChip(ctx, id, start, TOP + 16, 26, 28, marks);
    if (breakRefused(id)) {
      ctx.beginPath();
      ctx.roundRect(start + lead - 5, TOP + 11, PIPS * 21 + 5, 38, 8);
      ctx.strokeStyle = COLOURS.text;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    for (let i = 0; i < PIPS; i++) {
      const x = start + lead + i * 21;
      pip(ctx, x, TOP + 16, COLOURS.floorLine);
      const fill = Math.max(0, Math.min(1, charge * PIPS - i));
      if (fill > 0) {
        ctx.globalAlpha = fill === 1 ? 1 : 0.45;
        pip(ctx, x, TOP + 16, charge === 1 ? '#fff' : PLAYERS[id]!.colour);
        ctx.globalAlpha = 1;
      }
    }
  });
}
