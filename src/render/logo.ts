import { SIM } from '../sim/config';
import { WallField } from '../sim/walls';
import { drawCycle, drawRearWheel } from './cycle';
import { glyphLines } from './lettering';
import { createLayer } from './view';
import { WallLayer } from './wall-layer';

const NAME = 'GLASSWAKE';
const LAST = NAME.length - 1;
/** The name is laid out this many times smaller, so that walls come out as fat letters. */
const ZOOM = 2.4;
/** Longer steps than a real wall, because every joint shows at this size. */
const STEP = 12;
/** How far before a corner of a letter its curve begins. */
const CORNER = 9;
const UNIT = 50 / 24;
const ADVANCE = 57;
/** Room for the glow around the letters. */
const MARGIN = SIM.glow.radius + 2;
/** How far the last letter's wall runs on to the cycle that is writing it. */
const TAIL = 24;
const NAME_WIDTH = LAST * ADVANCE + 16 * UNIT + TAIL + SIM.rider.length;
const NAME_HEIGHT = 24 * UNIT;
const WIDTH = NAME_WIDTH + MARGIN * 2;
const HEIGHT = NAME_HEIGHT + MARGIN * 2;

/** Size of the letters and the cycle in stage units. The glow spills out around them. */
export const LOGO = { width: NAME_WIDTH * ZOOM, height: NAME_HEIGHT * ZOOM } as const;

type Point = readonly [number, number];

/** Turn each corner into a curve, since a cycle cannot turn on the spot. */
function rounded(points: readonly Point[]): Point[] {
  const out: Point[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!;
    const towards = ([px, py]: Point): Point => {
      const d = Math.hypot(px - x, py - y);
      const t = Math.min(CORNER, d / 2) / d;
      return [x + (px - x) * t, y + (py - y) * t];
    };
    const [ax, ay] = towards(points[i - 1]!);
    const [bx, by] = towards(points[i + 1]!);
    for (let t = 0; t <= 1; t += 0.2) {
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      out.push([ax * p + x * q + bx * r, ay * p + y * q + by * r]);
    }
  }
  out.push(points.at(-1)!);
  return out;
}

/** Lay a line of wall. Returns how far along it ends. */
function lay(field: WallField, owner: number, points: readonly Point[], s: number) {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 0.01) continue;
    const steps = Math.ceil(length / STEP);
    for (let k = 0; k < steps; k++) {
      const at = (t: number) => [ax + (bx - ax) * t, ay + (by - ay) * t] as const;
      const [x0, y0] = at(k / steps);
      const [x1, y1] = at((k + 1) / steps);
      const s0 = s;
      s += length / steps;
      field.add({ owner, ax: x0, ay: y0, bx: x1, by: y1, s0, s1: s });
    }
  }
  return s;
}

/** Each letter in turn is laid by the next rider. */
function writeName(): WallField {
  const field = new WallField();
  const s = [0, 0, 0, 0];
  [...NAME].forEach((ch, i) => {
    const owner = i % 4;
    const left = MARGIN + i * ADVANCE;
    glyphLines(ch).forEach((line, n) => {
      const points = line.map(([px, py]) => [left + px * UNIT, MARGIN + py * UNIT] as const);
      const [ex, ey] = points.at(-1)!;
      if (i === LAST && n === 0) points.push([ex + TAIL, ey]);
      // A little distance between lines keeps them from joining up.
      s[owner] = lay(field, owner, rounded(points), s[owner]!) + 1;
    });
  });
  return field;
}

/**
 * The name written in stained glass walls, each letter by one of the four cycles. The last cycle is
 * still riding out of the final E.
 */
export class Logo {
  private walls: WallLayer | null = null;
  private picture: HTMLCanvasElement | null = null;
  private scale = 0;

  /** Draw with the top middle at x, y. `scale` is `stage.scale`; `size` 1 is `LOGO` big. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, size = 1): void {
    if (!this.walls || !this.picture || this.scale !== scale * size) {
      this.scale = scale * size;
      const k = this.scale * ZOOM;
      this.walls = new WallLayer(writeName(), k, false, { width: WIDTH, height: HEIGHT });
      this.picture = this.paint(this.walls, k);
    }
    ctx.save();
    ctx.translate(x - (LOGO.width * size) / 2, y);
    ctx.scale(ZOOM * size, ZOOM * size);
    ctx.translate(-MARGIN, -MARGIN);
    this.walls.drawGlow(ctx);
    ctx.drawImage(this.picture, 0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }

  private paint(walls: WallLayer, scale: number): HTMLCanvasElement {
    const ctx = createLayer(WIDTH * scale, HEIGHT * scale);
    ctx.scale(scale, scale);
    const x = MARGIN + LAST * ADVANCE + 16 * UNIT + TAIL;
    const y = MARGIN + NAME_HEIGHT;
    drawCycle(ctx, x, y, 0, LAST % 4);
    walls.drawWalls(ctx);
    drawRearWheel(ctx, x, y, 0, LAST % 4);
    return ctx.canvas;
  }
}
