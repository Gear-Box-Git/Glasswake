import type { Sound } from '../audio/sound';
import type { Keyboard } from '../input/keyboard';
import type { Stage } from '../render/view';

/** What every screen can use. */
export interface AppContext {
  stage: Stage;
  keyboard: Keyboard;
  sound: Sound;
  /** Switch screens. The new one takes over on the next frame. */
  go(screen: Screen): void;
}

/** One screen at a time is showing: the title, a match, and later menus and settings. */
export interface Screen {
  /** A key was pressed. Held keys do not repeat. */
  key?(code: string): void;
  /** The window lost focus. */
  blur?(): void;
  /** Advance and draw one frame. `dt` is seconds since the last. */
  frame(dt: number): void;
}
