import type { Vec } from './geometry';

/** What a rider is asking for right now. A human, a gamepad and a computer rival all produce this. */
export interface RiderInput {
  /** -1 is full left, 1 is full right, as seen by the rider. Anything between is a gentler curve. */
  steer: number;
  /** Held state. The simulation acts when it goes from up to down, so holding never repeats. */
  pinch: boolean;
  brk: boolean;
}

export const NO_INPUT: Readonly<RiderInput> = { steer: 0, pinch: false, brk: false };

export type CrashCause =
  { kind: 'edge' } | { kind: 'wall'; owner: number } | { kind: 'cycle'; other: number };

/** A piece of wall that was shattered, for shards and sound. */
export interface BrokenPiece extends Vec {
  owner: number;
}

/** Things that happened during a step. Drawing, sound and menus listen to these. */
export type GameEvent =
  | { type: 'roundStart'; round: number }
  | { type: 'pinchStart'; rider: number; x: number; y: number }
  | { type: 'pinchEnd'; rider: number; x: number; y: number }
  /** Pinch was pressed during a gap or its rest. */
  | { type: 'pinchRefused'; rider: number }
  | { type: 'breakReady'; rider: number }
  | { type: 'break'; rider: number; x: number; y: number; heading: number; pieces: BrokenPiece[] }
  /** Break was pressed with an empty meter or with no wall in reach. Nothing was spent. */
  | { type: 'breakRefused'; rider: number; reason: 'charge' | 'noWall' }
  | { type: 'crash'; rider: number; x: number; y: number; cause: CrashCause }
  | { type: 'roundOver'; winner: number | null }
  | { type: 'matchOver'; winner: number };
