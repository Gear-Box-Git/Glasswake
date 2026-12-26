import { wrapAngle } from '../sim/geometry';
import type { Match } from '../sim/match';
import type { Rider, Round } from '../sim/round';
import type { GameEvent } from '../sim/types';
import { Cues, type Place, pinchReady } from './cues';
import { type CycleLook, drawCycle, drawRearWheel } from './cycle';
import { Effects } from './effects';
import { drawEdge, paintFloor, traceFloor } from './floor';
import { drawHud } from './hud';
import { DEFAULT_OPTIONS, type RenderOptions } from './options';
import { COLOURS } from './palette';
import { STAGE, type Stage } from './view';
import { WallLayer } from './wall-layer';

/** Draws a match. It only ever reads the simulation. */
export class MatchRenderer {
  private readonly effects = new Effects();
  private readonly cues: Cues;
  private floor: HTMLCanvasElement | null = null;
  private walls: WallLayer | null = null;
  private round: Round | null = null;
  private scale = 0;
  private marks = false;

  constructor(
    private readonly stage: Stage,
    private readonly match: Match,
    private readonly humans: readonly number[],
    /** Read every frame, so the settings screen can change its fields at any time. */
    private readonly options: Readonly<RenderOptions> = DEFAULT_OPTIONS,
  ) {
    this.cues = new Cues(humans);
  }

  handle(events: readonly GameEvent[]): void {
    this.effects.handle(events, this.options.reducedMotion);
    this.cues.handle(events);
  }

  /** `blend` is how far between the last two simulation steps to draw, 0 to 1. */
  draw(blend: number, dt: number): void {
    const { stage, match, cues } = this;
    const { ctx } = stage;
    const { round } = match;
    const { def } = round.arena;
    const { marks, reducedMotion } = this.options;
    if (this.scale !== stage.scale || !this.floor) {
      this.scale = stage.scale;
      this.floor = paintFloor(def, stage.scale);
      this.round = null;
    }
    if (this.round !== round || this.marks !== marks || !this.walls) {
      this.round = round;
      this.marks = marks;
      this.walls = new WallLayer(round.walls, stage.scale, marks);
    }
    this.walls.update();
    cues.update(round, dt);
    const riders = round.riders
      .filter((r) => r.alive)
      .map((r) => ({ r, at: this.place(r, blend) }));
    const look = (r: Rider): CycleLook => ({ marks, pinch: pinchReady(r) });

    stage.begin(COLOURS.outside);
    ctx.drawImage(this.floor, 0, 0, STAGE.width, STAGE.height);
    ctx.save();
    traceFloor(ctx, def);
    ctx.clip('evenodd');
    this.walls.drawGlow(ctx);
    this.effects.draw(ctx, dt, reducedMotion);
    for (const { r, at } of riders) cues.draw(ctx, r, at, reducedMotion);
    ctx.restore();
    // Nothing may hide what crashes you, so the edge and the walls go over everything else, even
    // over handlebars, which never crash.
    for (const { r, at } of riders) drawCycle(ctx, at.x, at.y, at.heading, r.id, look(r));
    drawEdge(ctx, def);
    this.walls.drawWalls(ctx);
    for (const { r, at } of riders) drawRearWheel(ctx, at.x, at.y, at.heading, r.id, look(r));
    drawHud(ctx, match, this.humans, { marks, breakRefused: (id) => cues.breakRefused(id) });
  }

  /** Where a rider is between the last two steps. */
  private place(r: Rider, blend: number): Place {
    return {
      x: r.prevX + (r.x - r.prevX) * blend,
      y: r.prevY + (r.y - r.prevY) * blend,
      heading: r.prevHeading + wrapAngle(r.heading - r.prevHeading) * blend,
    };
  }
}
