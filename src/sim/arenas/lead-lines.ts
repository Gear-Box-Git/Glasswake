import type { ArenaDef } from '../arena';
import { cutBox, facing, mirrored, start } from './shapes';

/** Three long lanes, split by thin bars like the lead in a window. */
export const leadLines: ArenaDef = {
  id: 'lead-lines',
  name: 'Lead Lines',
  blurb: 'THREE LANES. PICK ONE, THEN SWAP',
  edge: cutBox(40, 84, 1560, 806, 60),
  blocks: [
    cutBox(320, 313, 690, 337, 8),
    cutBox(910, 313, 1280, 337, 8),
    cutBox(320, 553, 690, 577, 8),
    cutBox(910, 553, 1280, 577, 8),
  ],
  spawns: {
    2: facing(start(-680, -240, 0)),
    3: [start(-680, -240, 0), start(-680, 240, 0), start(680, 0, 180)],
    4: mirrored(start(-90, -240, 180)),
  },
};
