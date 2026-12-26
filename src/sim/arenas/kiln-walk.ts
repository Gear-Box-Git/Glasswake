import type { ArenaDef } from '../arena';
import { cutBox, facing, mirrored, start } from './shapes';

/** One great kiln in the middle makes the whole roof a track. */
export const kilnWalk: ArenaDef = {
  id: 'kiln-walk',
  name: 'Kiln Walk',
  blurb: 'ONE BIG LOOP. HOLD THE INSIDE LINE',
  edge: cutBox(40, 84, 1560, 806, 130),
  blocks: [cutBox(480, 345, 1120, 545, 60)],
  spawns: {
    2: facing(start(-300, -230, 0)),
    3: [start(-270, -230, 180), start(-200, 230, 180), start(540, -40, 90)],
    4: mirrored(start(-90, -230, 180)),
  },
};
