import type { Controller } from '../ai/controller';
import { DEFAULT_LEVEL } from '../ai/levels';
import type { Pad } from '../input/gamepad';
import { KEY_LAYOUTS, type Keyboard, KeyboardController } from '../input/keyboard';
import { PadPlayer } from '../input/pad-player';

/** Who rides one cycle. Any mix of keyboards, gamepads and rivals is a list of these. */
export interface Seat {
  human: boolean;
  /** Set for a person on a gamepad, so a match can tell when it is lost. */
  pad?: PadPlayer;
  /** Called at the start of every match. `seed` differs for each seat and match. */
  createController(seed: number): Controller;
}

export const rivalSeat: Seat = {
  human: false,
  createController: (seed) => DEFAULT_LEVEL.createController(seed),
};

/** A person on a gamepad. Keep the seat for a rematch: it remembers a replaced gamepad. */
export function padSeat(pad: Pad): Seat {
  const player = new PadPlayer(pad);
  return { human: true, pad: player, createController: () => player };
}

/** Four cycles: people on the keyboard first, then every gamepad, then rivals. */
export function mixedSeats(keyboard: Keyboard, wanted: number, pads: readonly Pad[]): Seat[] {
  const humans = Math.min(wanted, KEY_LAYOUTS.length - pads.length);
  return KEY_LAYOUTS.map((layout, i) => {
    const pad = pads[i - humans];
    if (i >= humans) return pad ? padSeat(pad) : rivalSeat;
    const layouts = humans === 1 ? KEY_LAYOUTS.slice(0, 2) : [layout];
    return { human: true, createController: () => new KeyboardController(keyboard, layouts) };
  });
}
