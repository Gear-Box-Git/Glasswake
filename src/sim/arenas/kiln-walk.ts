import type { ArenaDef } from '../arena';
import { cutBox, facing, start } from './shapes';

/** One great kiln in the middle makes the whole roof a track. */
export const kilnWalk: ArenaDef = {
  id: 'kiln-walk',
  name: 'Kiln Walk',
  blurb: 'ONE BIG LOOP. HOLD THE INSIDE LINE',
  edge: cutBox(40, 84, 1560, 806, 130),
  blocks: [cutBox(500, 365, 1100, 525, 60)],
  spawns: {
    2: facing(start(-300, -230, 0)),
    3: [start(-300, -230, 0), start(560, -100, 90), start(-200, 230, 180)],
    4: facing(start(-300, -230, 0), start(480, -160, 90)),
  },
};
