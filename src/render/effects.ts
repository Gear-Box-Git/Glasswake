import { SIM } from '../sim/config';
import type { GameEvent } from '../sim/types';
import { PLAYERS } from './palette';

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  sides: 3 | 4;
  colour: string;
  age: number;
  life: number;
}

/** A flat shape on the floor that fades: a ring where someone crashed, or a cleared lane. */
interface Flash {
  kind: 'ring' | 'lane';
  x: number;
  y: number;
  heading: number;
  colour: string;
  age: number;
  life: number;
}

/** Enough for several breaks at once. Beyond this the oldest shards go first. */
const MAX_SHARDS = 400;

/**
 * Crash and Break effects. All of it is only for show, so it may use Math.random. The renderer draws
 * it on the floor, under the walls and the arena edge.
 */
export class Effects {
  private shards: Shard[] = [];
  private flashes: Flash[] = [];

  handle(events: readonly GameEvent[], reducedMotion: boolean): void {
    for (const e of events) {
      if (e.type === 'roundStart') {
        this.shards = [];
        this.flashes = [];
      } else if (e.type === 'break') {
        const { colour } = PLAYERS[e.rider]!;
        this.flashes.push({ ...e, kind: 'lane', colour, age: 0, life: 0.35 });
        for (const p of e.pieces)
          for (let i = 0; i < 4; i++) {
            const angle = e.heading + (Math.random() - 0.5) * 1.6;
            this.spawn(p.x, p.y, angle, PLAYERS[p.owner]!.colour, reducedMotion);
          }
      } else if (e.type === 'crash') {
        const { colour } = PLAYERS[e.rider]!;
        this.flashes.push({ ...e, kind: 'ring', heading: 0, colour, age: 0, life: 0.5 });
        for (let i = 0; i < 36; i++)
          this.spawn(e.x, e.y, Math.random() * Math.PI * 2, colour, reducedMotion);
      }
    }
    if (this.shards.length > MAX_SHARDS) this.shards.splice(0, this.shards.length - MAX_SHARDS);
  }

  private spawn(x: number, y: number, angle: number, colour: string, still: boolean): void {
    const speed = 40 + Math.random() * 220;
    // Without motion, a shard appears about where it would have come to rest.
    const thrown = still ? speed / 4 : 0;
    this.shards.push({
      x: x + Math.cos(angle) * thrown,
      y: y + Math.sin(angle) * thrown,
      vx: still ? 0 : Math.cos(angle) * speed,
      vy: still ? 0 : Math.sin(angle) * speed,
      size: 1.5 + Math.random() ** 2 * 5,
      angle: Math.random() * 6,
      spin: still ? 0 : (Math.random() - 0.5) * 10,
      sides: Math.random() < 0.4 ? 3 : 4,
      colour,
      age: 0,
      life: 0.4 + Math.random() * 0.5,
    });
  }

  draw(ctx: CanvasRenderingContext2D, dt: number, reducedMotion: boolean): void {
    for (const s of this.shards) s.age += dt;
    for (const f of this.flashes) f.age += dt;
    this.shards = this.shards.filter((s) => s.age < s.life);
    this.flashes = this.flashes.filter((f) => f.age < f.life);
    for (const f of this.flashes) this.drawFlash(ctx, f, reducedMotion);
    const drag = Math.exp(-3 * dt);
    for (const s of this.shards) {
      if (!reducedMotion) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= drag;
        s.vy *= drag;
        s.angle += s.spin * dt;
      }
      ctx.globalAlpha = 1 - (s.age / s.life) ** 2;
      ctx.fillStyle = s.colour;
      ctx.beginPath();
      for (let i = 0; i < s.sides; i++) {
        const a = s.angle + (i * Math.PI * 2) / s.sides;
        ctx.lineTo(s.x + Math.cos(a) * s.size, s.y + Math.sin(a) * s.size);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawFlash(ctx: CanvasRenderingContext2D, f: Flash, reducedMotion: boolean): void {
    const t = f.age / f.life;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.beginPath();
    if (f.kind === 'ring') {
      const grown = reducedMotion ? 1 : 1 - (1 - t) ** 3;
      ctx.globalAlpha = 0.7 * (1 - t);
      ctx.arc(0, 0, 14 + 46 * grown, 0, Math.PI * 2);
      ctx.strokeStyle = f.colour;
      ctx.lineWidth = 6 * (1 - t) + 1;
      ctx.stroke();
    } else {
      // Exactly the lane that was cleared.
      const { reach, runOn, halfWidth } = SIM.break;
      ctx.rotate(f.heading);
      ctx.globalAlpha = 0.22 * (1 - t);
      ctx.rect(0, -halfWidth, reach + runOn, halfWidth * 2);
      ctx.fillStyle = f.colour;
      ctx.fill();
    }
    ctx.restore();
  }
}
