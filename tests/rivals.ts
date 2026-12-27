import type { Controller } from '../src/ai/controller';
import { Rival } from '../src/ai/rival';
import type { ArenaDef } from '../src/sim/arena';
import { ARENAS } from '../src/sim/arenas';
import { RIVALS, SIM } from '../src/sim/config';
import { Round } from '../src/sim/round';
import { type GameEvent, NO_INPUT } from '../src/sim/types';

const places = [
  { x: 130, y: 200, heading: 0 },
  { x: 1440, y: 700, heading: Math.PI },
  { x: 1440, y: 360, heading: Math.PI },
  { x: 130, y: 680, heading: 0 },
];

/** Lopsided, with a bay and two blocks, so nothing about the real arenas can be taken for granted. */
export const awkward: ArenaDef = {
  id: 'awkward',
  name: 'Awkward',
  blurb: 'Only for tests',
  edge: [
    { x: 60, y: 90 },
    { x: 900, y: 90 },
    { x: 960, y: 260 },
    { x: 1500, y: 260 },
    { x: 1540, y: 800 },
    { x: 60, y: 800 },
  ],
  blocks: [
    [
      { x: 520, y: 380 },
      { x: 640, y: 380 },
      { x: 580, y: 500 },
    ],
    [
      { x: 1000, y: 480 },
      { x: 1100, y: 480 },
      { x: 1100, y: 560 },
      { x: 1000, y: 560 },
    ],
  ],
  spawns: { 2: places.slice(0, 2), 3: places.slice(0, 3), 4: places },
};

export const EVERY_ARENA = [...ARENAS, awkward];

/** Long enough for any round to have ended by itself. */
const TOO_LONG = 180;

/** Ride one round to its end. Starting places move on by one with each `turn`. */
export function rideRound(
  arena: ArenaDef,
  riders: readonly Controller[],
  turn: number,
  each?: (round: Round, events: GameEvent[]) => void,
): Round {
  const order = riders.map((_, i) => (i + turn) % riders.length);
  const round = new Round(arena, riders.length, order);
  while (!round.over && round.time < TOO_LONG) {
    const inputs = riders.map((c, i) => (round.riders[i]!.alive ? c.think(round, i) : NO_INPUT));
    const events = round.step(inputs);
    each?.(round, events);
  }
  return round;
}

/** The number of steps in some seconds. */
export const steps = (seconds: number) => Math.round(seconds / SIM.dt);

/** Four rivals of one level. */
export const four = (level: keyof typeof RIVALS, seed: number) =>
  [0, 1, 2, 3].map((i) => new Rival(seed * 10 + i, RIVALS[level]));
