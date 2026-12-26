import type { Match } from '../sim/match';
import type { GameEvent } from '../sim/types';

/** Where sound and music plug in. The game calls these and never touches audio itself. */
export interface Sound {
  /** One-off sounds: crashes, shatters, pinches, a full Break meter. */
  handle(events: readonly GameEvent[]): void;
  /** Once per frame on every screen, for music and sounds that follow the ride. `match` is null in menus and while paused. */
  update(match: Match | null, dt: number): void;
}

export const silence: Sound = { handle() {}, update() {} };
