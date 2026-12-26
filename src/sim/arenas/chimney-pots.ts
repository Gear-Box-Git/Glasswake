import type { ArenaDef } from '../arena';
import { CENTRE, cutBox, facing, mirrored, start } from './shapes';

/** Seven small stacks. There is always another way round. */
export const chimneyPots: ArenaDef = {
  id: 'chimney-pots',
  name: 'Chimney Pots',
  blurb: 'WEAVE BETWEEN THE STACKS',
  edge: cutBox(40, 84, 1560, 806, 60),
  blocks: [
    [0, 0],
    [-270, -140],
    [270, -140],
    [-270, 140],
    [270, 140],
    [-520, 0],
    [520, 0],
  ].map(([dx, dy]) => {
    const x = CENTRE.x + dx!;
    const y = CENTRE.y + dy!;
    return cutBox(x - 36, y - 36, x + 36, y + 36, 21);
  }),
  spawns: {
    2: facing(start(-680, -270, 0)),
    3: [start(-90, -240, 180), start(-90, 240, 180), start(90, 70, 0)],
    4: mirrored(start(-90, -240, 180)),
  },
};
