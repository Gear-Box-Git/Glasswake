import { COLOURS } from '../render/palette';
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

  protected items(): MenuItem[] {
    const { app } = this;
    const items: MenuItem[] = [
      { label: 'Play', choose: () => app.go(new SetupScreen(app)) },
      { label: 'How to play', choose: () => app.go(new HelpScreen(app, this)) },
      { label: 'Settings', choose: () => app.go(new SettingsScreen(app, this)) },
    ];
    if (onDesktop()) items.push({ label: 'Quit', choose: () => window.close() });
    return items;
  }

  protected override layout(ctx: CanvasRenderingContext2D, middle: number, top: number): void {
    this.heading(ctx, this.title, middle, top + 210, 104, COLOURS.text);
    this.help(ctx, 'Leave a wall of light. Be the last one riding.', middle, top + 372);
    this.menu.draw(ctx, middle - WIDTH / 2, top + 470, WIDTH);
    this.help(ctx, 'Arrows and Enter, or the mouse', middle, top + 842);
  }
}
