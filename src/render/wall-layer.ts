import { SIM } from '../sim/config';
import type { WallField, WallSegment } from '../sim/walls';
import { COLOURS, PLAYERS } from './palette';
import { createLayer, STAGE } from './view';

const OUTLINE_WIDTH = SIM.wall.halfWidth * 2;
const GLASS_WIDTH = OUTLINE_WIDTH - 5;
const LEAD_WIDTH = 1.7;
const OVERLAP = 1;
const GLOW_SCALE = 0.5;
const GLOW_STRENGTH = 0.3;
const GLOW_BANDS = 10;

/** A number from 0 to 1 that is always the same for the same pane. */
const paneNoise = (owner: number, pane: number, salt: number) => {
  const v = Math.sin(owner * 127.1 + pane * 311.7 + salt * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Panes are 26 units on average. Each boundary is nudged so they look hand cut. */
const PANE = 26;
const paneStart = (owner: number, pane: number) => (pane + paneNoise(owner, pane, 1) * 0.7) * PANE;

function paneAt(owner: number, s: number): number {
  const guess = Math.floor(s / PANE);
  return s >= paneStart(owner, guess) ? guess : guess - 1;
}

const shade = (owner: number, pane: number) =>
  PLAYERS[owner]!.glass[Math.floor(paneNoise(owner, pane, 2) * 3)]!;

const dim = (hex: string, k: number) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((b) => Math.round(((n >> b) & 255) * k)).join(' ')})`;
};

/**
 * All walls and their glow, kept as pictures. Each frame only draws the wall laid since the last
 * one, so a crowded round costs no more than an empty one. A shatter repaints everything once.
 */
export class WallLayer {
  private readonly outline: CanvasRenderingContext2D;
  private readonly glass: CanvasRenderingContext2D;
  private readonly glow: CanvasRenderingContext2D;
  private drawn = 0;
  private revision = 0;
  /** Where each rider's painted wall ends, to tell a joined segment from a new stretch. */
  private lastEnd: number[] = [];

  constructor(
    private readonly walls: WallField,
    scale: number,
  ) {
    const layer = (k: number) => {
      const ctx = createLayer(STAGE.width * k, STAGE.height * k);
      ctx.scale(k, k);
      return ctx;
    };
    this.outline = layer(scale);
    this.glass = layer(scale);
    this.glow = layer(GLOW_SCALE);
    this.clear();
  }

  private clear(): void {
    for (const ctx of [this.outline, this.glass]) ctx.clearRect(0, 0, STAGE.width, STAGE.height);
    this.glow.globalCompositeOperation = 'source-over';
    this.glow.fillStyle = '#000';
    this.glow.fillRect(0, 0, STAGE.width, STAGE.height);
    // Keeping the brighter of old and new lets glow grow bit by bit without seams or build-up.
    this.glow.globalCompositeOperation = 'lighten';
    this.drawn = 0;
    this.lastEnd = [];
  }

  update(): void {
    const { segments, revision } = this.walls;
    if (revision !== this.revision) {
      this.clear();
      this.revision = revision;
      // Oldest first for each rider, so the panes overlap the same way as when first laid.
      const runs = PLAYERS.flatMap((_, id) => this.walls.runs(id));
      for (const run of runs) for (const s of run) this.paint(s);
    } else {
      for (let i = this.drawn; i < segments.length; i++)
        if (segments[i]!.alive) this.paint(segments[i]!);
    }
    this.drawn = segments.length;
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

  private paint(s: WallSegment): void {
    const { colour } = PLAYERS[s.owner]!;
    const { radius } = SIM.glow;
    for (let i = 1; i <= GLOW_BANDS; i++) {
      const width = 2 * (radius + (OUTLINE_WIDTH / 2 - radius) * ((i - 1) / (GLOW_BANDS - 1)));
      this.line(this.glow, s, dim(colour, (GLOW_STRENGTH * i) / GLOW_BANDS), width, 'round');
    }
    this.line(this.outline, s, COLOURS.outline, OUTLINE_WIDTH, 'round');

    const pane = paneAt(s.owner, s.s0);
    const next = paneAt(s.owner, s.s1);
    const joined = this.lastEnd[s.owner] === s.s0;
    this.lastEnd[s.owner] = s.s1;
    // The far tip is always rounded. The next segment, if there is one, covers it.
    this.dot(s.owner, next, s.bx, s.by);
    if (!joined) this.dot(s.owner, pane, s.ax, s.ay);
    // Start a touch early, so no hairline shows on the outside of a curve.
    this.glassLine(s, pane, joined ? -OVERLAP : 0);
    if (next !== pane) this.glassLine(s, next, paneStart(s.owner, next) - s.s0);
    // Cuts go on last. One just behind this segment was partly covered by the overlap.
    if (joined && s.s0 - paneStart(s.owner, pane) < OVERLAP + LEAD_WIDTH) this.cut(s, pane);
    if (next !== pane) this.cut(s, next);
  }

  /** The point `along` units past the start of a segment. */
  private point(s: WallSegment, along: number): [number, number] {
    const t = along / (s.s1 - s.s0);
    return [s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t];
  }

  private glassLine(s: WallSegment, pane: number, from: number): void {
    const [ax, ay] = this.point(s, from);
    this.line(this.glass, { ...s, ax, ay }, shade(s.owner, pane), GLASS_WIDTH, 'butt');
  }

  /** The dark, slightly crooked line where a pane begins. */
  private cut(s: WallSegment, pane: number): void {
    const [x, y] = this.point(s, paneStart(s.owner, pane) - s.s0);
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
    this.glass.fillStyle = shade(owner, pane);
    this.glass.fill();
  }

  drawGlow(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.glow.canvas, 0, 0, STAGE.width, STAGE.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  drawWalls(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.outline.canvas, 0, 0, STAGE.width, STAGE.height);
    ctx.drawImage(this.glass.canvas, 0, 0, STAGE.width, STAGE.height);
  }
}
