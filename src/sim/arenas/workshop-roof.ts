import type { ArenaDef } from '../arena';
import { cutBox, facing, mirrored, start } from './shapes';

/** The open octagon from the concept art. */
export const workshopRoof: ArenaDef = {
  id: 'workshop-roof',
  name: 'Workshop Roof',
  blurb: 'WIDE OPEN. THE WALLS ARE ALL YOURS',
  edge: cutBox(40, 84, 1560, 806, 130),
  blocks: [],
  spawns: {
    2: facing(start(-620, -110, 0)),
    3: [start(-620, -240, 0), start(-620, 240, 0), start(460, 0, 180)],
    4: mirrored(start(-90, -90, 180)),
  },
};
