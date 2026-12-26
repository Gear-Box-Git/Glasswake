import { drawCycle } from '../render/cycle';
import { layWall } from '../render/drawn-wall';
import { drawPanel } from '../render/hud';
import { drawText, wrapText } from '../render/lettering';
import { COLOURS, PLAYERS } from '../render/palette';
import { createLayer } from '../render/view';
import { WallLayer } from '../render/wall-layer';
import { WallField } from '../sim/walls';
import type { MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import type { AppContext, Screen } from './screen';

const CARD = { w: 465, h: 302, picture: 142 };
const GAP = 20;
const TEXT = 17;

const CARDS = [
  {
    name: 'Ride',
    text: 'You never stop. Hit a wall, the edge or a cycle and you are out.',
  },
  {
    name: 'Glow',
    text: "Your own glow makes you faster. A rival's glow slows you down.",
  },
  {
    name: 'Pinch',
    text: 'Stop your wall for a moment. The gap it leaves is a way through.',
  },
  {
    name: 'Break',
    text: 'Ride close to walls to charge it. Then shatter the wall ahead.',
  },
];

/** The rules in four pictures, drawn with the same walls and cycles as the game. */
export class HelpScreen extends MenuScreen {
  protected readonly title = 'How to play';
  private picture: HTMLCanvasElement | null = null;
  private scale = 0;

  constructor(
    app: AppContext,
    private readonly from: Screen,
  ) {
    super(app);
  }

  protected items(): MenuItem[] {
    return [{ label: 'Back', choose: () => this.back() }];
  }

  protected override back(): void {
    this.app.go(this.from);
  }

  protected override layout(ctx: CanvasRenderingContext2D, middle: number, top: number): void {
    this.heading(ctx, this.title, middle, top + 40, 44);
    const width = CARD.w * 2 + GAP;
    const height = CARD.h * 2 + GAP;
    const left = middle - width / 2;
    const y = top + 118;
    const scale = ctx.getTransform().a;
    if (!this.picture || this.scale !== scale) {
      this.scale = scale;
      this.picture = this.paint(scale, width, height);
    }
    ctx.drawImage(this.picture, left, y, width, height);
    this.menu.draw(ctx, middle - 230, y + height + 26, 460);
  }

  private paint(scale: number, width: number, height: number): HTMLCanvasElement {
    const ctx = createLayer(width * scale, height * scale);
    ctx.scale(scale, scale);
    const at = CARDS.map((_, i) => ({
      x: (i % 2) * (CARD.w + GAP),
      y: Math.floor(i / 2) * (CARD.h + GAP),
    }));
    for (const { x, y } of at) {
      drawPanel(ctx, x + 2, y + 2, CARD.w - 4, CARD.h - 4, COLOURS.outline, COLOURS.floorLine);
      ctx.beginPath();
      ctx.roundRect(x + 12, y + 12, CARD.w - 24, CARD.picture, 6);
      ctx.fillStyle = COLOURS.floor;
      ctx.fill();
    }

    const field = new WallField();
    const cycles = this.scenes(field, at);
    const walls = new WallLayer(field, Math.min(2, scale));
    ctx.save();
    ctx.beginPath();
    for (const { x, y } of at) ctx.rect(x + 12, y + 12, CARD.w - 24, CARD.picture);
    ctx.clip();
    walls.drawGlow(ctx);
    walls.drawWalls(ctx);
    for (const c of cycles) drawCycle(ctx, c.x, c.y, c.heading, PLAYERS[c.id]!.colour);
    ctx.restore();

    CARDS.forEach(({ name, text }, i) => {
      const { x, y } = at[i]!;
      const line = y + CARD.picture + 32;
      drawText(ctx, name, x + 24, line, { size: 22, colour: PLAYERS[1]!.colour });
      wrapText(text, TEXT, CARD.w - 48).forEach((t, n) => {
        drawText(ctx, t, x + 24, line + 36 + n * 25, { size: TEXT, colour: COLOURS.text });
      });
    });
    return ctx.canvas;
  }

  /** Lay the walls for each picture and return the cycles to draw at their ends. */
  private scenes(field: WallField, at: readonly { x: number; y: number }[]) {
    const lay = (
      card: number,
      id: number,
      points: readonly (readonly [number, number])[],
      from = 0,
      to = 1,
    ) => {
      const { x, y } = at[card]!;
      const path = points.map(([px, py]) => [x + px, y + py] as const);
      return { id, ...layWall(field, id, path, from, to) };
    };
    const ride = lay(0, 0, [
      [30, 120],
      [130, 50],
      [230, 110],
      [330, 60],
    ]);
    lay(1, 2, [
      [30, 120],
      [160, 106],
      [300, 120],
      [440, 106],
    ]);
    const glow = lay(1, 2, [
      [30, 72],
      [120, 66],
      [250, 72],
    ]);
    // Each of these two leaves a way through, with the wall running on either side of it.
    lay(2, 3, [
      [160, 30],
      [240, 32],
      [292, 48],
    ]);
    lay(2, 3, [
      [292, 128],
      [340, 138],
      [430, 124],
    ]);
    const pinch = lay(2, 3, [
      [30, 124],
      [110, 108],
      [205, 90],
    ]);
    lay(3, 1, [
      [430, 28],
      [350, 30],
      [298, 46],
    ]);
    lay(3, 1, [
      [298, 128],
      [240, 138],
      [150, 134],
    ]);
    const brk = lay(3, 0, [
      [30, 50],
      [110, 76],
      [205, 86],
    ]);
    return [ride, glow, pinch, brk];
  }
}
