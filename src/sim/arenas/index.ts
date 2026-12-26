import type { ArenaDef } from '../arena';
import { chimneyPots } from './chimney-pots';
import { crossbeams } from './crossbeams';
import { hourglass } from './hourglass';
import { kilnWalk } from './kiln-walk';
import { leadLines } from './lead-lines';
import { offcut } from './offcut';
import { workshopRoof } from './workshop-roof';

/** Every arena a player can pick, in menu order. The tests check each one listed here. */
export const ARENAS: readonly ArenaDef[] = [
  workshopRoof,
  kilnWalk,
  chimneyPots,
  crossbeams,
  hourglass,
  leadLines,
  offcut,
];
