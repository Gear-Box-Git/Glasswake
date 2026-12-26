import type { Match } from '../sim/match';
import type { GameEvent } from '../sim/types';

/** Slider positions from 0 to 1. Halfway sounds about half as loud. */
export interface Volumes {
  /** Everything except music. */
  effects: number;
  music: number;
  muted: boolean;
}

export const DEFAULT_VOLUMES: Readonly<Volumes> = { effects: 0.8, music: 0.6, muted: false };

/** `before` with a change made to it. Values that are not numbers, as from a damaged save, are ignored. */
export function changeVolumes(before: Volumes, change: Partial<Volumes>): Volumes {
  const slider = (value: number | undefined, old: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : old;
  return {
    effects: slider(change.effects, before.effects),
    music: slider(change.music, before.music),
    muted: change.muted ?? before.muted,
  };
}

/** What sound needs to know about the screen that is showing. */
export interface SoundScene {
  /** The match being ridden. Null in menus. */
  match: Match | null;
  /** Riders controlled by people. They are heard more clearly than computer rivals. */
  humans: readonly number[];
  /** Keep quiet, and carry on from the same place afterwards. */
  paused: boolean;
}

/** Where sound and music plug in. The game calls these and never touches audio itself. */
export interface Sound {
  /** One-off sounds: crashes, shatters, pinches, a full Break meter. */
  handle(events: readonly GameEvent[]): void;
  /** Once per frame on every screen, for music and sounds that follow the ride. */
  update(scene: SoundScene): void;
  /** A blip for moving through menus. */
  menu(action: 'move' | 'accept' | 'back'): void;
  readonly volumes: Readonly<Volumes>;
  /** Takes effect at once, even before the first key press. Saving them is up to the caller. */
  setVolumes(change: Partial<Volumes>): void;
}

/** No sound at all, for tests. */
export const silence: Sound = {
  handle() {},
  update() {},
  menu() {},
  volumes: DEFAULT_VOLUMES,
  setVolumes() {},
};
