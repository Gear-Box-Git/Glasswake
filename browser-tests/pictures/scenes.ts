import { BasicBot } from '../../src/ai/basic-bot';
import { COLOURS, PLAYERS } from '../../src/render/palette';
import { MatchRenderer } from '../../src/render/renderer';
import { Stage } from '../../src/render/view';
import { ARENAS } from '../../src/sim/arenas';
import { SIM } from '../../src/sim/config';
import { Match } from '../../src/sim/match';
import type { GameEvent } from '../../src/sim/types';
import type { WallSegment } from '../../src/sim/walls';

const canvas = document.querySelector('canvas')!;
const stage = new Stage(canvas);
const code = (hex: string) => Number.parseInt(hex.slice(1), 16);
const colours = PLAYERS.map((p) => p.glass.map(code));
const OUTLINE = code(COLOURS.outline);

let match: Match;
let renderer: MatchRenderer;

/** A cycle covers the wall coming off its own wheel, so checks leave out that spot. */
const nearRider = (x: number, y: number) =>
  match.round.riders.some((r) => r.alive && Math.hypot(r.x - x, r.y - y) < SIM.rider.length + 60);

/** Whether any pixel around a point is exactly one of these colours. */
function shows(image: ImageData, wanted: readonly number[], x: number, y: number): boolean {
  const px = Math.round(x * stage.scale);
  const py = Math.round(y * stage.scale);
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const i = ((py + dy) * image.width + px + dx) * 4;
      const [r, g, b] = [image.data[i]!, image.data[i + 1]!, image.data[i + 2]!];
      if (wanted.includes((r << 16) | (g << 8) | b)) return true;
    }
  return false;
}

const middle = (s: WallSegment) => [(s.ax + s.bx) / 2, (s.ay + s.by) / 2] as const;

/** A match that has just started riding. */
function begin(seed: number, riders: number): Match {
  const m = new Match({ arena: ARENAS[0]!, riders, seed });
  while (m.phase === 'countdown') m.step([]);
  return m;
}

/** Four rivals ride one round with their meters kept full, pressing Break twice a second. */
function breakingRound(seed: number, eachStep: (m: Match, events: GameEvent[]) => void): void {
  const m = begin(seed, 4);
  const bots = m.round.riders.map((r) => new BasicBot(seed * 10 + r.id));
  for (let i = 0; m.phase === 'riding'; i++) {
    for (const r of m.round.riders) r.charge = 1;
    const brk = i % 60 < 30;
    eachStep(m, m.step(bots.map((b, id) => ({ ...b.think(m.round, id), brk }))));
  }
}

/** The first seed from `from` that gives a long round with several Breaks. */
function crowdedSeed(from: number): number {
  for (let seed = from; seed < from + 200; seed++) {
    let breaks = 0;
    let time = 0;
    breakingRound(seed, (m, events) => {
      time = m.round.time;
      if (events.some((e) => e.type === 'break')) breaks++;
    });
    if (time > 14 && breaks >= 3) return seed;
  }
  throw new Error('No crowded round found');
}

const scenes = {
  start(seed: number, riders: number): void {
    match = begin(seed, riders);
    stage.fit();
    renderer = new MatchRenderer(stage, match, []);
    renderer.draw(1, 0);
  },

  /** Draw a long round with several Breaks as it is ridden. */
  crowded(from: number): void {
    const seed = crowdedSeed(from);
    scenes.start(seed, 4);
    let i = 0;
    breakingRound(seed, (m, events) => {
      if (m !== match) {
        match = m;
        renderer = new MatchRenderer(stage, match, []);
      }
      renderer.handle(events);
      if (i++ % 2 === 0) renderer.draw(1, SIM.dt * 2);
    });
  },

  /** One rider goes straight for a while with the button pressed, or not. */
  straight(rider: number, seconds: number, button?: 'pinch' | 'brk'): string[] {
    const seen: string[] = [];
    for (let i = 0; i < seconds / SIM.dt; i++) {
      const inputs = match.round.riders.map((r) => ({
        steer: 0,
        pinch: button === 'pinch' && r.id === rider,
        brk: button === 'brk' && r.id === rider,
      }));
      const events = match.step(inputs);
      renderer.handle(events);
      seen.push(...events.map((e) => e.type));
      renderer.draw(1, SIM.dt);
    }
    return seen;
  },

  /** Stand a rival's wall straight across a rider's path. */
  wallAhead(rider: number, owner: number, ahead: number): void {
    const { round } = match;
    const { x, y, heading } = round.riders[rider]!;
    const across = heading + Math.PI / 2;
    const at = (i: number) => {
      const along = i * SIM.wall.spacing;
      return [
        x + Math.cos(heading) * ahead + Math.cos(across) * along,
        y + Math.sin(heading) * ahead + Math.sin(across) * along,
      ] as const;
    };
    for (let i = -20; i < 20; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      // Counted from long before the round, so it never joins the owner's real wall.
      const s0 = -9000 + i * SIM.wall.spacing;
      round.walls.add({ owner, ax, ay, bx, by, s0, s1: s0 + SIM.wall.spacing });
    }
  },

  charge(rider: number): void {
    match.round.riders[rider]!.charge = 1;
  },

  /** Compare the screen with the simulation. Both lists should be empty. */
  audit(): { hidden: string[]; ghosts: string[] } {
    // Let shards from any shatter fade, without moving the round on.
    for (let i = 0; i < 40; i++) renderer.draw(1, 0.1);
    const image = stage.ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { segments } = match.round.walls;
    const hidden: string[] = [];
    const ghosts: string[] = [];
    for (const s of segments) {
      const [x, y] = middle(s);
      if (nearRider(x, y)) continue;
      const shown = shows(image, colours[s.owner]!, x, y);
      if (s.alive && !shown) hidden.push(`${s.owner} at ${x.toFixed()}, ${y.toFixed()}`);
      // Wall next to a shattered piece can still show there, so ask only about clear floor.
      const close = match.round.walls.distance(x, y, SIM.wall.halfWidth * 2 + 4) < Infinity;
      if (!s.alive && !close && shown) ghosts.push(`${s.owner} at ${x.toFixed()}, ${y.toFixed()}`);
    }
    if (!segments.some((s) => s.alive)) hidden.push('no walls at all');
    return { hidden, ghosts };
  },

  /** Whether any wall shows between one rider's first two stretches. The gap must be straight. */
  gapFilled(rider: number): boolean {
    const [first, second] = match.round.walls.runs(rider);
    if (!first || !second) throw new Error('No gap to look at');
    const from = first.at(-1)!;
    const to = second[0]!;
    const length = Math.hypot(to.ax - from.bx, to.ay - from.by);
    const image = stage.ctx.getImageData(0, 0, canvas.width, canvas.height);
    // The rounded tips reach a little way into the gap.
    const tip = SIM.wall.halfWidth + 5;
    for (let along = tip; along <= length - tip; along += 1) {
      const x = from.bx + ((to.ax - from.bx) * along) / length;
      const y = from.by + ((to.ay - from.by) * along) / length;
      if (shows(image, [...colours[rider]!, OUTLINE], x, y)) return true;
    }
    return false;
  },

  /** How far the picture built up frame by frame differs from one painted afresh, 0 to 255. */
  drift(): { worst: number; changed: number } {
    const grab = () => stage.ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < 40; i++) renderer.draw(1, 0.1);
    const kept = grab();
    new MatchRenderer(stage, match, []).draw(1, 0);
    const fresh = grab();
    let worst = 0;
    let changed = 0;
    for (let i = 0; i < kept.length; i++) {
      const d = Math.abs(kept[i]! - fresh[i]!);
      worst = Math.max(worst, d);
      if (d > 40) changed++;
    }
    return { worst, changed: changed / kept.length };
  },

  /** Typical and slow milliseconds to draw one frame of the round as it stands. */
  frameTime(frames: number): { typical: number; slow: number } {
    const times: number[] = [];
    for (let i = 0; i < frames; i++) {
      const from = performance.now();
      renderer.draw(1, 1 / 60);
      // Reading a pixel makes the browser finish drawing.
      stage.ctx.getImageData(0, 0, 1, 1);
      times.push(performance.now() - from);
    }
    times.sort((a, b) => a - b);
    return {
      typical: times[Math.floor(frames / 2)]!,
      slow: times[Math.floor(frames * 0.95)]!,
    };
  },
};

export type Scenes = typeof scenes;
Object.assign(window, { scenes });
