import type { Controller } from '../ai/controller';
import { DEFAULT_LEVEL } from '../ai/levels';
import { KEY_LAYOUTS, type Keyboard, KeyboardController } from '../input/keyboard';

/** Who rides one cycle. Any mix of keyboards, gamepads and rivals is a list of these. */
export interface Seat {
  human: boolean;
  /** Called at the start of every match. `seed` differs for each seat and match. */
  createController(seed: number): Controller;
}

export const rivalSeat: Seat = {
  human: false,
  createController: (seed) => DEFAULT_LEVEL.createController(seed),
};

/** Four cycles: people on the keyboard first, then rivals. */
export function keyboardSeats(keyboard: Keyboard, humans: number): Seat[] {
  return KEY_LAYOUTS.map((layout, i) => {
    if (i >= humans) return rivalSeat;
    const layouts = humans === 1 ? KEY_LAYOUTS.slice(0, 2) : [layout];
    return { human: true, createController: () => new KeyboardController(keyboard, layouts) };
  });
}
