import type { ArenaDef } from '../arena';
import { cutBox, FAN, facing, start } from './shapes';

/** A scrap of roof. Rounds are short and close. */
export const offcut: ArenaDef = {
  id: 'offcut',
  name: 'Offcut',
  blurb: 'TINY. BLINK AND IT IS OVER',
  edge: cutBox(240, 100, 1360, 790, 120),
  blocks: [],
  spawns: {
    2: facing(start(-440, -110, 0)),
    3: FAN,
    4: facing(start(-250, -230, 0), start(300, -80, 90)),
  },
};
