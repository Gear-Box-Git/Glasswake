import type { Pad } from '../input/gamepad';
import type { MenuAction } from '../input/menu-action';
import { drawBackdrop } from '../render/backdrop';
import { drawText, fitText } from '../render/lettering';
import { COLOURS } from '../render/palette';
import { Menu, type MenuItem } from './menu';
import type { AppContext, Screen } from './screen';

const WIDTH = 900;

/** A full screen with a title, one column of rows and a line of help. */
export abstract class MenuScreen implements Screen {
  protected readonly menu: Menu;
  protected abstract readonly title: string;

  constructor(protected readonly app: AppContext) {
    this.menu = new Menu(() => this.items(), app.sound);
  }

  protected abstract items(): readonly MenuItem[];

  /** Leave for the screen before this one. */
  protected back(): void {}

  /** `pad` is unused here, but some screens care who pressed. */
  action(action: MenuAction, _pad?: Pad): void {
    if (action === 'back') {
      this.app.sound.menu('back');
      this.back();
    } else this.menu.action(action === 'pause' ? 'accept' : action);
  }

  pointer(x: number, y: number, press: boolean): void {
    this.menu.pointer(x, y, press);
  }

  frame(): void {
    const { stage } = this.app;
    const { ctx } = stage;
    drawBackdrop(stage);
    const room = stage.beginMenu();
    // Laid out 1000 x 900, in the middle of whatever room there is.
    this.layout(ctx, room.width / 2, (room.height - 900) / 2);
  }

  protected layout(ctx: CanvasRenderingContext2D, middle: number, top: number): void {
    this.heading(ctx, this.title, middle, top + 56, 54);
    const y = top + 140 + Math.max(0, (670 - this.menu.height) / 2);
    this.menu.draw(ctx, middle - WIDTH / 2, y, WIDTH);
    this.help(ctx, this.menu.current?.hint, middle, top + 842);
  }

  /** Lettering with a dark outline, readable over the backdrop. */
  protected heading(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    colour: string = COLOURS.text,
  ): void {
    drawText(ctx, text, x, y, { size, colour: COLOURS.outline, align: 'centre', weight: 0.42 });
    drawText(ctx, text, x, y, { size, colour, align: 'centre' });
  }

  protected help(
    ctx: CanvasRenderingContext2D,
    text: string | undefined,
    middle: number,
    y: number,
  ): void {
    if (text) this.heading(ctx, text, middle, y, fitText(text, 20, 940));
  }
}
