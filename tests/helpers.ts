import type { ArenaDef } from '../src/sim/arena';
import { SIM } from '../src/sim/config';
import type { Round } from '../src/sim/round';
import { type GameEvent, NO_INPUT, type RiderInput } from '../src/sim/types';

const places = [1000, 2000, 3000, 4000].map((y) => ({ x: 1000, y, heading: 0 }));

/** A big empty square. Riders sit far apart and ride right unless a test moves them. */
export const field: ArenaDef = {
  id: 'field',
  name: 'Field',
  blurb: '',
  edge: [
    { x: 0, y: 0 },
    { x: 6000, y: 0 },
    { x: 6000, y: 6000 },
    { x: 0, y: 6000 },
  ],
  blocks: [],
  spawns: { 2: places.slice(0, 2), 3: places.slice(0, 3), 4: places },
};

export const press = (over: Partial<RiderInput>): RiderInput => ({ ...NO_INPUT, ...over });

/** Step for some seconds with the same inputs, collecting events. */
export function run(round: Round, seconds: number, inputs: RiderInput[] = []): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / SIM.dt); i++) events.push(...round.step(inputs));
  return events;
}

/** Put a straight piece of wall in the round. It is old enough for every rule to count it. */
export function addWall(
  round: Round,
  owner: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / SIM.wall.spacing);
  const x = (i: number) => ax + ((bx - ax) * i) / n;
  const y = (i: number) => ay + ((by - ay) * i) / n;
  const s = (i: number) => -100000 + i * SIM.wall.spacing;
  for (let i = 0; i < n; i++)
    round.walls.add({
      owner,
      ax: x(i),
      ay: y(i),
      bx: x(i + 1),
      by: y(i + 1),
      s0: s(i),
      s1: s(i + 1),
    });
}

export const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
