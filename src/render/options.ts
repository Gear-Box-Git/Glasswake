/**
 * Choices the settings screen switches. Pass one object to `MatchRenderer` and change its fields at
 * any time, even mid-round: they are read every frame.
 */
export interface RenderOptions {
  /** The colour-blind option: a different mark on each cycle, along its wall and on its score. */
  marks: boolean;
  /** Nothing flies, spins or streams. Effects appear in place and fade. */
  reducedMotion: boolean;
}

export const DEFAULT_OPTIONS: Readonly<RenderOptions> = { marks: false, reducedMotion: false };
