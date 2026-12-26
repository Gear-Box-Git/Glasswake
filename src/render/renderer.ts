import { SIM } from '../sim/config';
import { wrapAngle } from '../sim/geometry';
import type { Match } from '../sim/match';
import type { Round } from '../sim/round';
import type { GameEvent } from '../sim/types';
import { drawCycle } from './cycle';
import { paintFloor } from './floor';
import { drawHud } from './hud';
import { COLOURS, PLAYERS } from './palette';
import { Shards } from './shards';
import { STAGE, type Stage } from './view';
import { WallLayer } from './wall-layer';

/** Draws a match. It only ever reads the simulation. */
export class MatchRenderer {
  private readonly shards = new Shards();
  private floor: HTMLCanvasElement | null = null;
  private walls: WallLayer | null = null;
  private round: Round | null = null;
  private scale = 0;

  constructor(
    private readonly stage: Stage,
    private readonly match: Match,
    private readonly humans: readonly number[],
  ) {}

  handle(events: readonly GameEvent[]): void {
    this.shards.handle(events);
  }

  /** `blend` is how far between the last two simulation steps to draw, 0 to 1. */
  draw(blend: number, dt: number): void {
    const { stage, match } = this;
    const { ctx } = stage;
    const { round } = match;
    if (this.scale !== stage.scale || !this.floor) {
      this.scale = stage.scale;
      this.floor = paintFloor(round.arena.def, stage.scale);
      this.round = null;
    }
    if (this.round !== round || !this.walls) {
      this.round = round;
      this.walls = new WallLayer(round.walls, stage.scale);
    }
    this.walls.update();

    stage.begin(COLOURS.outside);
    ctx.drawImage(this.floor, 0, 0, STAGE.width, STAGE.height);
    ctx.save();
    ctx.beginPath();
    for (const poly of [round.arena.def.edge, ...round.arena.def.blocks]) {
      for (const [i, p] of poly.entries()) {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
    }
    ctx.clip('evenodd');
    this.walls.drawGlow(ctx);
    ctx.restore();
    this.walls.drawWalls(ctx);
    this.shards.draw(ctx, dt);
    for (const r of round.riders) {
      if (!r.alive) continue;
      const x = r.prevX + (r.x - r.prevX) * blend;
      const y = r.prevY + (r.y - r.prevY) * blend;
      const heading = r.prevHeading + wrapAngle(r.heading - r.prevHeading) * blend;
      const { colour } = PLAYERS[r.id]!;
      if (r.charge === 1) this.drawReady(x, y, heading, colour);
      drawCycle(ctx, x, y, heading, colour);
    }
    drawHud(ctx, match, this.humans);
  }

  /** Two small arrows ahead of a cycle whose Break is ready, so its rider need not look away. */
  private drawReady(x: number, y: number, heading: number, colour: string): void {
    const { ctx } = this.stage;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.beginPath();
    for (const d of [24, 36]) {
      ctx.moveTo(SIM.rider.length + d - 6, -8);
      ctx.lineTo(SIM.rider.length + d, 0);
      ctx.lineTo(SIM.rider.length + d - 6, 8);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLOURS.outline;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}
