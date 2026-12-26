import type { Sound } from '../audio/sound';
import type { Gamepads, Pad } from '../input/gamepad';
import type { Keyboard } from '../input/keyboard';
import type { MenuAction } from '../input/menu-action';
import type { Stage } from '../render/view';
import type { Match } from '../sim/match';
import type { SettingsStore } from './settings';

/** What every screen can use. */
export interface AppContext {
  stage: Stage;
  keyboard: Keyboard;
  gamepads: Gamepads;
  sound: Sound;
  settings: SettingsStore;
  /** Switch screens. The new one takes over on the next frame. */
  go(screen: Screen): void;
}

/** One screen at a time is showing: a menu or a match. */
export interface Screen {
  /** A match for sound to follow. Leave it out, or null, in menus. */
  readonly liveMatch?: Match | null;
  /** Riders controlled by people, so sound can favour them. */
  readonly humans?: readonly number[];
  /** The ride is on hold: its sound and music stop, and carry on from the same place later. */
  readonly paused?: boolean;
  /** True while the mouse has nothing to do, so its pointer cannot hide a wall. */
  readonly hidePointer?: boolean;
  /**
   * A key was pressed. Held keys do not repeat. Return true to keep the key, so that it does not
   * also count as a menu action.
   */
  key?(code: string): boolean;
  /**
   * A menu press from any device. `pad` is the gamepad it came from, if it was one. Held directions
   * repeat. Screens ignore what they have no use for.
   */
  action?(action: MenuAction, pad?: Pad): void;
  /** The mouse moved, or was pressed, at a place in menu units (see `Stage.beginMenu`). */
  pointer?(x: number, y: number, press: boolean): void;
  /** The window lost focus. */
  blur?(): void;
  /** Advance and draw one frame. `dt` is seconds since the last. */
  frame(dt: number): void;
}
