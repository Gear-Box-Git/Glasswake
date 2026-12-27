import { SIM } from '../sim/config';
import type { Rider, Round } from '../sim/round';
import type { GameEvent } from '../sim/types';
import { COLOURS, PLAYERS } from './palette';

/** Where a rider is drawn, between two steps of the simulation. */
export interface Place {
  x: number;
  y: number;
  heading: number;
}

/** How long a refused press shows, in seconds. */
const REFUSED = 0.4;
/** Smaller changes of speed than this share are not worth a cue. */
const NOTICEABLE = 0.06;

/** The share by which glow is changing a rider's speed: above 0 faster, below 0 slower. */
export const glowEffect = (r: Rider): number =>
  r.ownGlow * SIM.glow.ownBoost - r.rivalGlow * SIM.glow.rivalDrag;

/** How ready Pinch is: 0 during a gap, then rising to 1 as it rests. */
export const pinchReady = (r: Rider): number =>
  r.pinchLeft > 0 ? 0 : 1 - r.pinchCooldown / SIM.pinch.cooldown;

/**
 * Small signs around each cycle, so a rider never has to look away from the road. All of them are
 * drawn under the walls.
 */
export class Cues {
  /** Eased strength of each rider's speed cue. Positive is faster. */
  private readonly flow: number[] = [];
  private readonly dragColour: string[] = [];
  /** Seconds left to show each rider's refused press. */
  private readonly noPinch: number[] = [];
  private readonly noBreak: number[] = [];
  private round: Round | null = null;

  constructor(private readonly humans: readonly number[]) {}

  handle(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'pinchRefused' && this.humans.includes(e.rider))
        this.noPinch[e.rider] = REFUSED;
      else if (e.type === 'breakRefused' && this.humans.includes(e.rider))
        this.noBreak[e.rider] = REFUSED;
    }
  }

  /** Whether a rider's Break press was just refused, for the meter to show as well. */
  breakRefused(id: number): boolean {
    return (this.noBreak[id] ?? 0) > 0;
  }

  /** How strongly a rider's speed cue shows: up to 1 for faster, down to -1 for slower. */
  speedCue(id: number): number {
    return this.flow[id] ?? 0;
  }

  update(round: Round, dt: number): void {
    // A new round shows during its countdown, before it starts, so look at the round itself.
    if (this.round && this.round !== round)
      for (const list of [this.flow, this.noPinch, this.noBreak]) list.length = 0;
    this.round = round;
    for (const r of round.riders) {
      const effect = r.alive ? glowEffect(r) : 0;
      const target = Math.abs(effect) < NOTICEABLE ? 0 : Math.sign(effect);
      const flow = this.flow[r.id] ?? 0;
      this.flow[r.id] = flow + (target - flow) * (1 - Math.exp(-dt / 0.08));
      if (target < 0) this.dragColour[r.id] = this.nearestRival(round, r);
      this.noPinch[r.id] = Math.max(0, (this.noPinch[r.id] ?? 0) - dt);
      this.noBreak[r.id] = Math.max(0, (this.noBreak[r.id] ?? 0) - dt);
    }
  }

  /** The colour of the rival wall that is slowing a rider down. */
  private nearestRival(round: Round, r: Rider): string {
    const mx = r.x + (Math.cos(r.heading) * SIM.rider.length) / 2;
    const my = r.y + (Math.sin(r.heading) * SIM.rider.length) / 2;
    const wall = round.walls.touching(mx, my, mx, my, SIM.glow.radius, (s) => s.owner !== r.id);
    return PLAYERS[wall?.owner ?? r.id]!.colour;
  }

  draw(ctx: CanvasRenderingContext2D, r: Rider, at: Place, reducedMotion: boolean): void {
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(at.heading);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const flow = this.speedCue(r.id);
    if (flow > 0.05) this.drawFaster(ctx, r, flow, reducedMotion);
    if (flow < -0.05) this.drawSlower(ctx, this.dragColour[r.id]!, -flow);
    const refused = (this.noBreak[r.id] ?? 0) > 0;
    if (r.charge === 1 || refused) this.drawBreak(ctx, PLAYERS[r.id]!.colour, refused);
    if ((this.noPinch[r.id] ?? 0) > 0) this.drawNoPinch(ctx);
    ctx.restore();
  }

  /** Streaks that run back along both sides: the rider's own glow is pushing. */
  private drawFaster(
    ctx: CanvasRenderingContext2D,
    r: Rider,
    strength: number,
    reducedMotion: boolean,
  ): void {
    ctx.beginPath();
    for (const side of [-1, 1])
      for (const [lane, start] of [
        [15, 0],
        [22, 0.5],
      ] as const) {
        const t = reducedMotion ? start : (start + r.travelled / 90) % 1;
        const x = 22 - t * 44;
        ctx.moveTo(x, side * lane);
        ctx.lineTo(x - 20, side * lane);
      }
    this.twoTone(ctx, PLAYERS[r.id]!.colour, 3, strength);
  }

  /** Bars across the way on both sides, in the rival's colour: their glow is holding on. */
  private drawSlower(ctx: CanvasRenderingContext2D, colour: string, strength: number): void {
    ctx.beginPath();
    for (const side of [-1, 1])
      for (const x of [2, 12, 22]) {
        ctx.moveTo(x, side * 16);
        ctx.lineTo(x - 5, side * 25);
      }
    this.twoTone(ctx, colour, 3.5, strength);
  }

  /** Two arrows ahead when Break is ready. A bar stops them when a press was refused. */
  private drawBreak(ctx: CanvasRenderingContext2D, colour: string, refused: boolean): void {
    const nose = SIM.rider.length;
    ctx.beginPath();
    for (const d of refused ? [24] : [24, 36]) {
      ctx.moveTo(nose + d - 6, -8);
      ctx.lineTo(nose + d, 0);
      ctx.lineTo(nose + d - 6, 8);
    }
    if (refused) {
      ctx.moveTo(nose + 32, -12);
      ctx.lineTo(nose + 32, 12);
    }
    this.twoTone(ctx, refused ? COLOURS.text : colour, 3, 1);
  }

  /** Two bars beside the rear wheel: the wall cannot be pinched yet. */
  private drawNoPinch(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(-8, side * 14);
      ctx.lineTo(8, side * 14);
    }
    this.twoTone(ctx, COLOURS.text, 3, 1);
  }

  private twoTone(
    ctx: CanvasRenderingContext2D,
    colour: string,
    width: number,
    alpha: number,
  ): void {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = COLOURS.outline;
    ctx.lineWidth = width + 4;
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
