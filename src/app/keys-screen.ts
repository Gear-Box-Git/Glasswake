import type { Pad } from '../input/gamepad';
import { keyName } from '../input/key-names';
import { KEY_LAYOUTS } from '../input/keyboard';
import type { MenuAction } from '../input/menu-action';
import type { MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import type { AppContext, Screen } from './screen';
import { bindKey, canBind, type KeyRole } from './settings';

const ROLES: readonly (readonly [KeyRole, string])[] = [
  ['left', 'Left'],
  ['right', 'Right'],
  ['pinch', 'Pinch'],
  ['brk', 'Break'],
];

/** Change any key in the four sets that people on one keyboard can share. */
export class KeysScreen extends MenuScreen {
  protected readonly title = 'Change keys';
  private set = 0;
  /** The job waiting for its new key. */
  private waiting: KeyRole | null = null;
  private refused = false;

  constructor(
    app: AppContext,
    private readonly from: Screen,
  ) {
    super(app);
  }

  protected items(): MenuItem[] {
    const { settings } = this.app;
    const { keys } = settings.value;
    return [
      {
        label: 'Key set',
        value: `${this.set + 1} of ${keys.length}`,
        hint: 'Pick a set for each rider when you set up a match',
        change: (by) => {
          this.set = (this.set + by + keys.length) % keys.length;
        },
      },
      ...ROLES.map(([role, name]): MenuItem => {
        const waiting = this.waiting === role;
        const key = waiting ? 'press a key' : keyName(keys[this.set]![role]);
        return {
          label: `${name}: ${key}`,
          hint: waiting ? this.waitingHint : 'If a key is already in use, the two swap',
          choose: () => {
            this.waiting = role;
            this.refused = false;
          },
        };
      }),
      {
        label: 'Reset all keys',
        choose: () => settings.set({ keys: KEY_LAYOUTS }),
      },
      { label: 'Back', choose: () => this.back() },
    ];
  }

  private get waitingHint(): string {
    return this.refused ? 'That key is kept for the game. Try another' : 'Escape to cancel';
  }

  key(code: string): boolean {
    if (!this.waiting) return false;
    if (code === 'Escape') this.waiting = null;
    else if (!canBind(code)) this.refused = true;
    else {
      const { settings } = this.app;
      settings.set({ keys: bindKey(settings.value.keys, this.set, this.waiting, code) });
      this.waiting = null;
    }
    return true;
  }

  override action(action: MenuAction, pad?: Pad): void {
    if (!this.waiting) super.action(action);
    // A held key can still repeat here. Only a gamepad press, which can never be bound, cancels.
    else if (pad) this.waiting = null;
  }

  override pointer(x: number, y: number, press: boolean): void {
    if (!this.waiting) super.pointer(x, y, press);
    else if (press) this.waiting = null;
  }

  protected override back(): void {
    this.app.go(this.from);
  }
}
