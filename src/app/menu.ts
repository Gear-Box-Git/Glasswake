import type { Sound } from '../audio/sound';
import type { MenuAction } from '../input/menu-action';
import { drawPanel } from '../render/hud';
import { drawText, fitText } from '../render/lettering';
import { COLOURS, PLAYERS } from '../render/palette';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One row of a menu. It is chosen, or its value is changed, or both. */
export interface MenuItem {
  label: string;
  /** Shown between two arrows. A number from 0 to 1 is drawn as a bar. */
  value?: string | number;
  /** One line of help, shown while the row is selected. */
  hint?: string;
  height?: number;
  /** Accept, or a click on a row without arrows. */
  choose?(): void;
  /** Left and right, or a click on either side of the value. */
  change?(by: -1 | 1): void;
  /** Draw the row's insides in place of its label. `ink` is readable on the row. */
  draw?(ctx: CanvasRenderingContext2D, box: Box, ink: string): void;
  /** Draw between the arrows in place of the value. */
  drawValue?(ctx: CanvasRenderingContext2D, box: Box, ink: string): void;
}

const GAP = 10;
const HEIGHT = 64;
const TEXT = 24;
/** The share of a row taken by its label. The rest is its value. */
const LABEL = 0.36;
const ARROWS = 56;

const inside = (b: Box, x: number, y: number) =>
  x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

const valueBox = (b: Box): Box => ({ ...b, x: b.x + b.w * LABEL, w: b.w * (1 - LABEL) });

function chevron(ctx: CanvasRenderingContext2D, x: number, y: number, by: number, ink: string) {
  ctx.beginPath();
  ctx.moveTo(x - by * 5, y - 11);
  ctx.lineTo(x + by * 5, y);
  ctx.lineTo(x - by * 5, y + 11);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** A column of rows that works the same from keys, a gamepad and a mouse. */
export class Menu {
  private boxes: Box[] = [];

  /** `items` is asked again for every frame and press, so rows always show the current values. */
  constructor(
    private readonly items: () => readonly MenuItem[],
    private readonly sound: Pick<Sound, 'menu'>,
    public selected = 0,
  ) {}

  get current(): MenuItem | undefined {
    return this.items()[this.selected];
  }

  static height(items: readonly MenuItem[]): number {
    return items.reduce((sum, i) => sum + (i.height ?? HEIGHT) + GAP, -GAP);
  }

  get height(): number {
    return Menu.height(this.items());
  }

  action(action: MenuAction): void {
    const items = this.items();
    const item = items[this.selected];
    if (action === 'up' || action === 'down') {
      const by = action === 'up' ? -1 : 1;
      this.selected = (this.selected + by + items.length) % items.length;
      this.sound.menu('move');
    } else if (action === 'left') this.change(item, -1);
    else if (action === 'right') this.change(item, 1);
    else if (action === 'accept') {
      if (item?.choose) this.choose(item);
      else this.change(item, 1);
    }
  }

  private choose(item: MenuItem): void {
    item.choose?.();
    this.sound.menu('accept');
  }

  /** The sound comes after the change, so that a volume is heard at its new level. */
  private change(item: MenuItem | undefined, by: -1 | 1): void {
    if (!item?.change) return;
    item.change(by);
    this.sound.menu('move');
  }

  /** The mouse moved to, or pressed at, a place in menu units. */
  pointer(x: number, y: number, press: boolean): void {
    const i = this.boxes.findIndex((b) => inside(b, x, y));
    const item = this.items()[i];
    if (!item) return;
    if (this.selected !== i) this.sound.menu('move');
    this.selected = i;
    if (!press) return;
    const value = valueBox(this.boxes[i]!);
    if (!item.change) this.choose(item);
    else if (x >= value.x) this.change(item, x < value.x + value.w / 2 ? -1 : 1);
    else if (item.choose) this.choose(item);
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    const items = this.items();
    this.selected = Math.min(this.selected, items.length - 1);
    this.boxes = [];
    let top = y;
    items.forEach((item, i) => {
      const box = { x, y: top, w, h: item.height ?? HEIGHT };
      this.boxes.push(box);
      this.row(ctx, item, box, i === this.selected);
      top += box.h + GAP;
    });
  }

  private row(ctx: CanvasRenderingContext2D, item: MenuItem, box: Box, selected: boolean): void {
    // The selected row is turned inside out, so it stands out without relying on colour.
    const ink = selected ? COLOURS.outline : COLOURS.text;
    if (selected) drawPanel(ctx, box.x, box.y, box.w, box.h, PLAYERS[1]!.colour, COLOURS.outline);
    else drawPanel(ctx, box.x, box.y, box.w, box.h, COLOURS.outline, COLOURS.floorLine);
    const middle = box.y + box.h / 2;
    if (item.draw) item.draw(ctx, box, ink);
    else if (item.change) {
      const size = fitText(item.label, TEXT, box.w * LABEL - 30);
      drawText(ctx, item.label, box.x + 26, middle - size / 2, { size, colour: ink });
    } else {
      const size = fitText(item.label, TEXT, box.w - 50);
      const x = box.x + box.w / 2;
      drawText(ctx, item.label, x, middle - size / 2, { size, colour: ink, align: 'centre' });
    }
    if (!item.change) return;

    const v = valueBox(box);
    chevron(ctx, v.x + ARROWS / 2, middle, -1, ink);
    chevron(ctx, v.x + v.w - ARROWS / 2, middle, 1, ink);
    const area = { x: v.x + ARROWS, y: v.y, w: v.w - ARROWS * 2, h: v.h };
    if (item.drawValue) item.drawValue(ctx, area, ink);
    else if (typeof item.value === 'number') this.bar(ctx, item.value, area, ink);
    else if (item.value !== undefined) {
      const size = fitText(item.value, TEXT, area.w);
      const at = area.x + area.w / 2;
      drawText(ctx, item.value, at, middle - size / 2, { size, colour: ink, align: 'centre' });
    }
  }

  /** Ten blocks, like the Break meter. */
  private bar(ctx: CanvasRenderingContext2D, value: number, area: Box, ink: string): void {
    const step = Math.min(34, area.w / 10);
    const left = area.x + (area.w - step * 10 + 8) / 2;
    for (let i = 0; i < 10; i++) {
      ctx.globalAlpha = i < Math.round(value * 10) ? 1 : 0.25;
      ctx.beginPath();
      ctx.roundRect(left + i * step, area.y + area.h / 2 - 14, step - 8, 28, 5);
      ctx.fillStyle = ink;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
