import type { Sound } from '../audio/sound';
import type { Gamepads, Pad } from '../input/gamepad';
import type { Keyboard } from '../input/keyboard';
import type { MenuAction } from '../input/menu-action';
import type { Stage } from '../render/view';
import type { Match } from '../sim/match';

/** What every screen can use. */
export interface AppContext {
  stage: Stage;
  keyboard: Keyboard;
  gamepads: Gamepads;
  sound: Sound;
  /** Switch screens. The new one takes over on the next frame. */
  go(screen: Screen): void;
}

/** One screen at a time is showing: the title, a match, and later menus and settings. */
export interface Screen {
  /** A match for sound to follow. Leave it out, or null, in menus. */
  readonly liveMatch?: Match | null;
  /** Riders controlled by people, so sound can favour them. */
  readonly humans?: readonly number[];
  /** The ride is on hold: its sound and music stop, and carry on from the same place later. */
  readonly paused?: boolean;
  /** A key was pressed. Held keys do not repeat. */
  key?(code: string): void;
  /** A menu action. `pad` is the gamepad it came from. Held directions repeat. */
  action?(action: MenuAction, pad?: Pad): void;
  /** The window lost focus. */
  blur?(): void;
  /** Advance and draw one frame. `dt` is seconds since the last. */
  frame(dt: number): void;
}
