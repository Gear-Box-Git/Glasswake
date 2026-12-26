import type { ArenaDef } from '../arena';

/** The open octagon from the concept art. */
export const workshopRoof: ArenaDef = {
  id: 'workshop-roof',
  name: 'Workshop Roof',
  edge: [
    { x: 170, y: 84 },
    { x: 1430, y: 84 },
    { x: 1560, y: 214 },
    { x: 1560, y: 676 },
    { x: 1430, y: 806 },
    { x: 170, y: 806 },
    { x: 40, y: 676 },
    { x: 40, y: 214 },
  ],
  blocks: [],
  spawns: [
    { x: 180, y: 300, heading: 0 },
    { x: 1420, y: 590, heading: Math.PI },
    { x: 1420, y: 300, heading: Math.PI },
    { x: 180, y: 590, heading: 0 },
  ],
};
