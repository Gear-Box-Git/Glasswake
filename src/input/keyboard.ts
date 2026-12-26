import type { Controller } from '../ai/controller';
import type { RiderInput } from '../sim/types';

/** Key names are `KeyboardEvent.code`, so they mean the same place on every keyboard layout. */
export interface KeyLayout {
  left: string;
  right: string;
  pinch: string;
  brk: string;
}

/** The keys each set starts with. Players can change them in the settings. */
export const KEY_LAYOUTS: readonly KeyLayout[] = [
  { left: 'KeyA', right: 'KeyD', pinch: 'KeyW', brk: 'KeyS' },
  { left: 'ArrowLeft', right: 'ArrowRight', pinch: 'ArrowUp', brk: 'ArrowDown' },
  { left: 'KeyJ', right: 'KeyL', pinch: 'KeyI', brk: 'KeyK' },
  { left: 'Numpad4', right: 'Numpad6', pinch: 'Numpad8', brk: 'Numpad5' },
];

/** Which keys are down. A tap too quick to span a simulation step still counts for one. */
export class Keyboard {
  private readonly down = new Set<string>();
  private readonly tapped = new Set<string>();

  constructor(target: Pick<Window, 'addEventListener'>) {
    target.addEventListener('keydown', (e) => {
      if (!e.repeat) this.tapped.add(e.code);
      this.down.add(e.code);
      // Keep the browser from scrolling or searching. Its own shortcuts and F keys still work.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^F\d/.test(e.code)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    // A key let go while another window has focus never reports it.
    target.addEventListener('blur', () => {
      this.down.clear();
      this.tapped.clear();
    });
  }

  isDown(code: string): boolean {
    return this.down.has(code) || this.tapped.has(code);
  }

  /** Forget taps. Called once a simulation step has seen them. */
  endStep(): void {
    this.tapped.clear();
  }
}

/** One player on the keyboard. A player alone can use several layouts at once. */
export class KeyboardController implements Controller {
  constructor(
    private readonly keyboard: Pick<Keyboard, 'isDown'>,
    /** Asked every step, so keys changed during a paused match work at once. */
    private readonly layouts: () => readonly KeyLayout[],
  ) {}

  think(): RiderInput {
    const layouts = this.layouts();
    const any = (key: 'left' | 'right' | 'pinch' | 'brk') =>
      layouts.some((l) => this.keyboard.isDown(l[key]));
    return {
      steer: Number(any('right')) - Number(any('left')),
      pinch: any('pinch'),
      brk: any('brk'),
    };
  }
}
