import type { Controller } from '../ai/controller';
import type { RiderInput } from '../sim/types';

/** Key names are `KeyboardEvent.code`, so they mean the same place on every keyboard layout. */
export interface KeyLayout {
  label: string;
  left: string;
  right: string;
  pinch: string;
  brk: string;
}

export const KEY_LAYOUTS: readonly KeyLayout[] = [
  { label: 'A D W S', left: 'KeyA', right: 'KeyD', pinch: 'KeyW', brk: 'KeyS' },
  { label: 'ARROWS', left: 'ArrowLeft', right: 'ArrowRight', pinch: 'ArrowUp', brk: 'ArrowDown' },
  { label: 'J L I K', left: 'KeyJ', right: 'KeyL', pinch: 'KeyI', brk: 'KeyK' },
  { label: 'PAD 4 6 8 5', left: 'Numpad4', right: 'Numpad6', pinch: 'Numpad8', brk: 'Numpad5' },
];

/** Which keys are down right now. */
export class Keyboard {
  private readonly down = new Set<string>();

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      this.down.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    // A key let go while another window has focus never reports it.
    target.addEventListener('blur', () => this.down.clear());
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }
}

/** One player on the keyboard. A player alone can use several layouts at once. */
export class KeyboardController implements Controller {
  constructor(
    private readonly keyboard: Pick<Keyboard, 'isDown'>,
    private readonly layouts: readonly KeyLayout[],
  ) {}

  think(): RiderInput {
    const any = (key: 'left' | 'right' | 'pinch' | 'brk') =>
      this.layouts.some((l) => this.keyboard.isDown(l[key]));
    return {
      steer: Number(any('right')) - Number(any('left')),
      pinch: any('pinch'),
      brk: any('brk'),
    };
  }
}
