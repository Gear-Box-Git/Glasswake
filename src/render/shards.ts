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

/** Small, harmless bits of glass. Only for show, so they may use Math.random. */
export class Shards {
  private list: Shard[] = [];

  handle(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'break') {
        for (const p of e.pieces)
          for (let i = 0; i < 4; i++)
            this.spawn(p.x, p.y, e.heading + (Math.random() - 0.5) * 1.6, PLAYERS[p.owner]!.colour);
      } else if (e.type === 'crash') {
        for (let i = 0; i < 36; i++)
          this.spawn(e.x, e.y, Math.random() * Math.PI * 2, PLAYERS[e.rider]!.colour);
      }
    }
  }

  private spawn(x: number, y: number, angle: number, colour: string): void {
    const speed = 40 + Math.random() * 220;
    this.list.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 1.5 + Math.random() ** 2 * 5,
      angle: Math.random() * 6,
      spin: (Math.random() - 0.5) * 10,
      sides: Math.random() < 0.4 ? 3 : 4,
      colour,
      age: 0,
      life: 0.4 + Math.random() * 0.5,
    });
  }

  draw(ctx: CanvasRenderingContext2D, dt: number): void {
    for (const s of this.list) s.age += dt;
    this.list = this.list.filter((s) => s.age < s.life);
    const drag = Math.exp(-3 * dt);
    for (const s of this.list) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= drag;
      s.vy *= drag;
      s.angle += s.spin * dt;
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
}
