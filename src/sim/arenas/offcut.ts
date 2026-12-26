import type { ArenaDef } from '../arena';
import { cutBox, facing, start } from './shapes';

/** A scrap of roof. Rounds are short and close. */
export const offcut: ArenaDef = {
  id: 'offcut',
  name: 'Offcut',
  blurb: 'TINY. BLINK AND IT IS OVER',
  edge: cutBox(280, 120, 1320, 770, 120),
  blocks: [],
  spawns: {
    2: facing(start(-440, -110, 0)),
    3: [start(-440, -160, 0), start(-440, 160, 0), start(220, 0, 180)],
    4: facing(start(-440, -200, 0), start(-380, 60, 0)),
  },
};
