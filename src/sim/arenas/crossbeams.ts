import type { ArenaDef } from '../arena';
import { andTurned, FAN, facing, mirrored, start } from './shapes';

/** A wide plus. The way out of every arm is through the middle. */
export const crossbeams: ArenaDef = {
  id: 'crossbeams',
  name: 'Crossbeams',
  blurb: 'DEEP CORNERS. DO NOT GET BOXED IN',
  edge: andTurned([
    { x: 40, y: 215 },
    { x: 400, y: 215 },
    { x: 400, y: 84 },
    { x: 1200, y: 84 },
    { x: 1200, y: 215 },
    { x: 1560, y: 215 },
  ]),
  blocks: [],
  spawns: {
    2: facing(start(-690, -100, 0)),
    3: FAN,
    4: mirrored(start(-690, -120, 0)),
  },
};
