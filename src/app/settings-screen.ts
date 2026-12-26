import { isFullScreen, setFullScreen } from './full-screen';
import { KeysScreen } from './keys-screen';
import type { MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import type { AppContext, Screen } from './screen';

/** Left is off and right is on, so holding a direction never flickers. Accept switches over. */
const onOff = (label: string, on: boolean, set: (on: boolean) => void): MenuItem => ({
  label,
  value: on ? 'On' : 'Off',
  choose: () => set(!on),
  change: (by) => {
    if (on !== by > 0) set(by > 0);
  },
});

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
    const { settings, gamepads } = this.app;
    const { marks, reducedMotion } = settings.value;
    const items: MenuItem[] = [
      {
        ...onOff('Colour-blind', marks, (on) => settings.set({ marks: on })),
        hint: 'Puts a different mark on every cycle and wall',
      },
      {
        ...onOff('Reduced motion', reducedMotion, (on) => settings.set({ reducedMotion: on })),
        hint: 'Crashes and breaks fade in place and nothing flies about',
      },
      onOff('Full screen', isFullScreen(), (on) => void setFullScreen(on)),
    ];
    if (gamepads.pads.length > 0)
      items.push(onOff('Rumble', settings.value.rumble, (rumble) => settings.set({ rumble })));
    return [
      ...items,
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
