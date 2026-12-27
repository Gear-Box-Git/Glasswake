import type { ArenaDef } from '../arena';
import { andTurned, facing, mirrored, start } from './shapes';

/** Two rooms and one narrow neck between them. */
export const hourglass: ArenaDef = {
  id: 'hourglass',
  name: 'Hourglass',
  blurb: 'TWO ROOMS, ONE NECK. SHUT THE DOOR',
  edge: andTurned([
    { x: 40, y: 84 },
    { x: 560, y: 84 },
    { x: 740, y: 285 },
    { x: 860, y: 285 },
    { x: 1040, y: 84 },
    { x: 1560, y: 84 },
  ]),
  blocks: [],
  spawns: {
    2: facing(start(-690, -60, 0)),
    // One in each room and one in the neck: two who share a room curl into each other.
    3: [start(-690, -120, 0), start(690, 120, 180), start(0, 0, 0)],
    4: mirrored(start(-300, -130, 200)),
  },
};
