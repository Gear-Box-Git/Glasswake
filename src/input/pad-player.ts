import type { Controller } from '../ai/controller';
import type { GameEvent, RiderInput } from '../sim/types';
import type { Pad } from './gamepad';

/** One player on a gamepad. If it is lost, another can take its place. */
export class PadPlayer implements Controller {
  constructor(public pad: Pad) {}

  get lost(): boolean {
    return !this.pad.connected;
  }

  think(): RiderInput {
    return this.pad.ride();
  }
}

/**
 * Give players who lost their gamepad another one, and return the gamepads handed out.
 *
 * With one player waiting, a gamepad plugged in since then is theirs at once. In any other case it
 * takes a button press, because a gamepad cannot say whose it was. The press goes to a player who had
 * the same model if there is one, and otherwise to the first one waiting.
 */
export function returnPads(players: readonly PadPlayer[], pads: readonly Pad[]): Pad[] {
  const given: Pad[] = [];
  for (const pad of pads) {
    const waiting = players.filter((p) => p.lost);
    const first = waiting[0];
    if (!first) break;
    if (players.some((p) => p.pad === pad)) continue;
    const pluggedIn = waiting.length === 1 && pad.arrived > first.pad.left;
    if (!pluggedIn && !pad.pressed) continue;
    const player = waiting.find((p) => p.pad.id === pad.id) ?? first;
    player.pad = pad;
    given.push(pad);
  }
  return given;
}

/** Shake the gamepad of whoever crashed or used Break. `players[i]` rides cycle `i`. */
export function rumble(
  events: readonly GameEvent[],
  players: readonly (PadPlayer | undefined)[],
): void {
  for (const e of events) {
    if (e.type === 'crash') players[e.rider]?.pad.shake(1, 0.6, 350);
    if (e.type === 'break') players[e.rider]?.pad.shake(0.5, 0.8, 160);
  }
}
