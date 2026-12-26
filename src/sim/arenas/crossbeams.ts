import type { ArenaDef } from '../arena';
import { andTurned, facing, mirrored, start } from './shapes';

/** A wide plus: the long side arms are dead ends, so everyone fights for the middle. */
export const crossbeams: ArenaDef = {
  id: 'crossbeams',
  name: 'Crossbeams',
  blurb: 'TWO DEAD ENDS. OWN THE MIDDLE',
  edge: andTurned([
    { x: 40, y: 265 },
    { x: 470, y: 265 },
    { x: 470, y: 84 },
    { x: 1130, y: 84 },
    { x: 1130, y: 265 },
    { x: 1560, y: 265 },
  ]),
  blocks: [],
  spawns: {
    2: facing(start(-690, -60, 0)),
    3: [start(-690, -90, 0), start(-690, 90, 0), start(450, 0, 180)],
    4: mirrored(start(-690, -100, 0)),
  },
};
