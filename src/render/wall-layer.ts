import { SIM } from '../sim/config';
import type { Box, WallField, WallSegment } from '../sim/walls';
import { markPath } from './marks';
import { COLOURS, PLAYERS } from './palette';
import { createLayer, STAGE } from './view';

const OUTLINE_WIDTH = SIM.wall.halfWidth * 2;
const GLASS_WIDTH = OUTLINE_WIDTH - 5;
const LEAD_WIDTH = 1.7;
const OVERLAP = 1;
const GLOW_SCALE = 0.5;
const GLOW_STRENGTH = 0.2;
const GLOW_BANDS = 10;

/** A number from 0 to 1 that is always the same for the same pane. */
const paneNoise = (owner: number, pane: number, salt: number) => {
  const v = Math.sin(owner * 127.1 + pane * 311.7 + salt * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Panes are 26 units on average. Each boundary is nudged so they look hand cut. */
const PANE = 26;
const NUDGE = 0.7;
/** With marks on, panes are more even, so that every one has room for its mark. */
const MARKED_NUDGE = 0.25;
/** Half the length of the longest mark. */
const MARK_REACH = 8;

const dim = (hex: string, k: number) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((b) => Math.round(((n >> b) & 255) * k)).join(' ')})`;
};

/**
 * All walls and their glow, kept as pictures. Each frame only draws the wall laid since the last
 * one, so a crowded round costs no more than an empty one. A shatter repaints only its own area.
 */
export class WallLayer {
  private readonly outline: CanvasRenderingContext2D;
  private readonly glass: CanvasRenderingContext2D;
  private readonly glow: CanvasRenderingContext2D;
  private drawn = 0;
  /** How many cuts have been repaired. */
  private repaired = 0;
  /** Where each rider's painted wall ends, to tell a joined segment from a new stretch. */
  private lastEnd: number[] = [];

  constructor(
    private readonly walls: WallField,
    scale: number,
    private readonly marks = false,
    /** The area to cover, in stage units. Only menu art uses less than the whole stage. */
    private readonly size: { width: number; height: number } = STAGE,
  ) {
    const layer = (k: number) => {
      const ctx = createLayer(size.width * k, size.height * k);
      ctx.scale(k, k);
      return ctx;
    };
    this.outline = layer(scale);
    this.glass = layer(scale);
    this.glow = layer(GLOW_SCALE);
    this.glow.fillStyle = '#000';
    this.glow.fillRect(0, 0, size.width, size.height);
    // Keeping the brighter of old and new lets glow grow bit by bit without seams or build-up.
    this.glow.globalCompositeOperation = 'lighten';
    // Start with whatever already stands. That happens when the window changes size mid-round.
    this.repaired = walls.cuts.length;
    this.drawn = walls.segments.length;
    for (const id of PLAYERS.keys())
      for (const run of walls.runs(id)) {
        run.forEach((s, i) => {
          this.paint(s, i > 0);
        });
        this.lastEnd[id] = run.at(-1)!.s1;
      }
  }

  update(): void {
    const { segments, cuts } = this.walls;
    for (; this.drawn < segments.length; this.drawn++) {
      const s = segments[this.drawn]!;
      if (!s.alive) continue;
      const end = this.lastEnd[s.owner] ?? -1;
      this.paint(s, end === s.s0);
      // Pieces left by a cut are older wall, so they must not move the end back.
      this.lastEnd[s.owner] = Math.max(end, s.s1);
    }
    if (this.repaired === cuts.length) return;
    const runs = PLAYERS.flatMap((_, id) => this.walls.runs(id));
    for (; this.repaired < cuts.length; this.repaired++) this.repair(cuts[this.repaired]!, runs);
    // A wall that lost its newest end starts again with a rounded tip.
    this.lastEnd = [];
    for (const run of runs) this.lastEnd[run[0]!.owner] = run.at(-1)!.s1;
  }

  /** How far along its wall a pane begins. */
  private paneStart(owner: number, pane: number): number {
    return (pane + paneNoise(owner, pane, 1) * (this.marks ? MARKED_NUDGE : NUDGE)) * PANE;
  }

  /** With marks on, the darkest glass is left out, so that the dark marks stand clear of it. */
  private shade(owner: number, pane: number): string {
    const [plain, dark, light] = PLAYERS[owner]!.glass;
    const shades = this.marks ? [plain, light] : [plain, dark, light];
    return shades[Math.floor(paneNoise(owner, pane, 2) * shades.length)]!;
  }

  private paneAt(owner: number, s: number): number {
    const guess = Math.floor(s / PANE);
    return s >= this.paneStart(owner, guess) ? guess : guess - 1;
  }

  /** Clear the area around a shatter and paint what still stands there. */
  private repair(cut: Box, runs: readonly WallSegment[][]): void {
    const pad = SIM.glow.radius + 4;
    const layers = [this.outline, this.glass, this.glow];
    for (const ctx of layers) {
      // Whole pixels, so the edge of the repair does not show.
      const k = ctx.getTransform().a;
      const x = Math.floor((cut.x0 - pad) * k) / k;
      const y = Math.floor((cut.y0 - pad) * k) / k;
      const w = Math.ceil((cut.x1 + pad - x) * k) / k;
      const h = Math.ceil((cut.y1 + pad - y) * k) / k;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      if (ctx === this.glow) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#000';
        ctx.fillRect(x, y, w, h);
        ctx.globalCompositeOperation = 'lighten';
      } else ctx.clearRect(x, y, w, h);
    }
    const far = pad * 2;
    for (const run of runs)
      run.forEach((s, i) => {
        const near =
          Math.max(s.ax, s.bx) > cut.x0 - far &&
          Math.min(s.ax, s.bx) < cut.x1 + far &&
          Math.max(s.ay, s.by) > cut.y0 - far &&
          Math.min(s.ay, s.by) < cut.y1 + far;
        if (near) this.paint(s, i > 0);
      });
    for (const ctx of layers) ctx.restore();
  }

  private line(
    ctx: CanvasRenderingContext2D,
    s: WallSegment,
    colour: string,
    width: number,
    cap: CanvasLineCap,
  ): void {
    ctx.beginPath();
    ctx.moveTo(s.ax, s.ay);
    ctx.lineTo(s.bx, s.by);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = cap;
    ctx.stroke();
  }

  /** `joined` is true when the segment carries straight on from one already painted. */
  private paint(s: WallSegment, joined: boolean): void {
    const { colour } = PLAYERS[s.owner]!;
    const { radius } = SIM.glow;
    for (let i = 1; i <= GLOW_BANDS; i++) {
      const width = 2 * (radius + (OUTLINE_WIDTH / 2 - radius) * ((i - 1) / (GLOW_BANDS - 1)));
      this.line(this.glow, s, dim(colour, (GLOW_STRENGTH * i) / GLOW_BANDS), width, 'round');
    }
    this.line(this.outline, s, COLOURS.outline, OUTLINE_WIDTH, 'round');

    const pane = this.paneAt(s.owner, s.s0);
    const next = this.paneAt(s.owner, s.s1);
    // The far tip is always rounded. The next segment, if there is one, covers it.
    this.dot(s.owner, next, s.bx, s.by);
    if (!joined) this.dot(s.owner, pane, s.ax, s.ay);
    // Start a touch early, so no hairline shows on the outside of a curve.
    this.glassLine(s, pane, joined ? -OVERLAP : 0);
    if (next !== pane) this.glassLine(s, next, this.paneStart(s.owner, next) - s.s0);
    if (this.marks) for (let p = pane; p <= next; p++) this.mark(s, p, joined ? -OVERLAP : 0);
    // Cuts go on last. One just behind this segment was partly covered by the overlap.
    if (joined && s.s0 - this.paneStart(s.owner, pane) < OVERLAP + LEAD_WIDTH) this.cut(s, pane);
    if (next !== pane) this.cut(s, next);
  }

  /** The point `along` units past the start of a segment. */
  private point(s: WallSegment, along: number): [number, number] {
    const t = along / (s.s1 - s.s0);
    return [s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t];
  }

  private glassLine(s: WallSegment, pane: number, from: number): void {
    const [ax, ay] = this.point(s, from);
    this.line(this.glass, { ...s, ax, ay }, this.shade(s.owner, pane), GLASS_WIDTH, 'butt');
  }

  /**
   * The part of a pane's mark that lies on this segment. A mark is longer than a segment, so it is
   * built up piece by piece and follows the curve.
   */
  private mark(s: WallSegment, pane: number, from: number): void {
    const middle = (this.paneStart(s.owner, pane) + this.paneStart(s.owner, pane + 1)) / 2 - s.s0;
    const length = s.s1 - s.s0;
    if (middle + MARK_REACH < from || middle - MARK_REACH > length) return;
    const ctx = this.glass;
    ctx.save();
    ctx.translate(s.ax, s.ay);
    ctx.rotate(Math.atan2(s.by - s.ay, s.bx - s.ax));
    ctx.beginPath();
    // Reach a little further back over the last piece, or a hairline shows where the two meet.
    const start = from - (from < 0 ? OVERLAP : 0);
    ctx.rect(start, -GLASS_WIDTH / 2, length - start, GLASS_WIDTH);
    ctx.clip();
    ctx.translate(middle, 0);
    ctx.fillStyle = COLOURS.outline;
    ctx.fill(markPath(s.owner));
    ctx.restore();
  }

  /** The dark, slightly crooked line where a pane begins. */
  private cut(s: WallSegment, pane: number): void {
    const [x, y] = this.point(s, this.paneStart(s.owner, pane) - s.s0);
    const tilt = (paneNoise(s.owner, pane, 3) - 0.5) * 0.7;
    const angle = Math.atan2(s.by - s.ay, s.bx - s.ax) + Math.PI / 2 + tilt;
    const dx = Math.cos(angle) * (GLASS_WIDTH / 2 + 1);
    const dy = Math.sin(angle) * (GLASS_WIDTH / 2 + 1);
    const ends = { ...s, ax: x - dx, ay: y - dy, bx: x + dx, by: y + dy };
    this.line(this.glass, ends, COLOURS.outline, LEAD_WIDTH, 'butt');
  }

  /** A round tip in the glass of one pane. */
  private dot(owner: number, pane: number, x: number, y: number): void {
    this.glass.beginPath();
    this.glass.arc(x, y, GLASS_WIDTH / 2, 0, Math.PI * 2);
    this.glass.fillStyle = this.shade(owner, pane);
    this.glass.fill();
  }

  drawGlow(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.glow.canvas, 0, 0, this.size.width, this.size.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  drawWalls(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.outline.canvas, 0, 0, this.size.width, this.size.height);
    ctx.drawImage(this.glass.canvas, 0, 0, this.size.width, this.size.height);
  }
}
