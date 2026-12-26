import { isFullScreen, setFullScreen } from './full-screen';
import { KeysScreen } from './keys-screen';
import type { MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import type { AppContext, Screen } from './screen';

/** Opened from the title and from a paused match. `from` is where Back leads. */
export class SettingsScreen extends MenuScreen {
  protected readonly title = 'Settings';

  constructor(
    app: AppContext,
    private readonly from: Screen,
  ) {
    super(app);
  }

  /** Each part of the game adds its switch here once it exists. */
  protected items(): MenuItem[] {
    const full = isFullScreen();
    return [
      {
        label: 'Full screen',
        value: full ? 'On' : 'Off',
        change: () => void setFullScreen(!full),
      },
      {
        label: 'Change keys',
        choose: () => this.app.go(new KeysScreen(this.app, this)),
      },
      { label: 'Back', choose: () => this.back() },
    ];
  }

  protected override back(): void {
    this.app.go(this.from);
  }
}
