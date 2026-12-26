import type { Pad } from '../input/gamepad';
import type { MenuAction } from '../input/menu-action';
import { LOGO, Logo } from '../render/logo';
import { HelpScreen } from './help-screen';
import type { MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import { SettingsScreen } from './settings-screen';
import { SetupScreen } from './setup-screen';

const WIDTH = 460;
const onDesktop = () => navigator.userAgent.includes('Electron');

/** The first thing a player sees. */
export class TitleScreen extends MenuScreen {
  protected readonly title = 'Glasswake';
  private readonly logo = new Logo();
  /** The gamepad behind the latest press, so that whoever chose Play gets a cycle. */
  private pad: Pad | undefined;

  override action(action: MenuAction, pad?: Pad): void {
    this.pad = pad;
    super.action(action);
  }

  override pointer(x: number, y: number, press: boolean): void {
    this.pad = undefined;
    super.pointer(x, y, press);
  }

  protected items(): MenuItem[] {
    const { app } = this;
    const items: MenuItem[] = [
      { label: 'Play', choose: () => app.go(new SetupScreen(app, this.pad)) },
      { label: 'How to play', choose: () => app.go(new HelpScreen(app, this)) },
      { label: 'Settings', choose: () => app.go(new SettingsScreen(app, this)) },
    ];
    if (onDesktop()) items.push({ label: 'Quit', choose: () => window.close() });
    return items;
  }

  protected override layout(ctx: CanvasRenderingContext2D, middle: number, top: number): void {
    const size = Math.min(0.75, (middle * 2 - 100) / LOGO.width);
    this.logo.draw(ctx, middle, top + 250 - (LOGO.height * size) / 2, ctx.getTransform().a, size);
    this.help(ctx, 'Leave a wall of light. Be the last one riding.', middle, top + 372);
    this.menu.draw(ctx, middle - WIDTH / 2, top + 470, WIDTH);
    this.help(ctx, 'Keyboard, mouse or controller', middle, top + 842);
  }
}
