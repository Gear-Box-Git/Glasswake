/** Colours from the concept art. Walls stay the brightest thing on screen; the floor stays quiet. */
export const COLOURS = {
  outside: '#170726',
  floor: '#2a0f42',
  floorLine: '#3d1c5b',
  outline: '#12051f',
  edge: '#ffffff',
  text: '#ffffff',
} as const;

export interface PlayerStyle {
  name: string;
  colour: string;
  /** The three shades of glass in this rider's wall. */
  glass: readonly [string, string, string];
  /** The colour-blind mark, as a filled SVG path. Drawn by `marks.ts`. */
  mark: string;
}

/**
 * Indexed by rider id. The marks differ in rhythm along the wall as well as in shape, so they can be
 * told apart where a wall is only a few pixels thick: a dot, a long dash, arrows and two bars.
 */
export const PLAYERS: readonly PlayerStyle[] = [
  {
    name: 'Pink',
    colour: '#ff3d8b',
    glass: ['#ff3d8b', '#cc306f', '#ff86b7'],
    mark: 'M3.3 0A3.3 3.3 0 1 1 -3.3 0A3.3 3.3 0 1 1 3.3 0Z',
  },
  {
    name: 'Yellow',
    colour: '#f2ff3d',
    glass: ['#f2ff3d', '#c1cc30', '#f6ff86'],
    mark: 'M-8 -1.7H8V1.7H-8Z',
  },
  {
    name: 'Mint',
    colour: '#3dffb4',
    glass: ['#3dffb4', '#30cc90', '#86ffd0'],
    mark: 'M-6.5 -4H-3L1 0L-3 4H-6.5L-2.5 0ZM-0.5 -4H3L7 0L3 4H-0.5L3.5 0Z',
  },
  {
    name: 'Lilac',
    colour: '#c3a1ff',
    glass: ['#c3a1ff', '#9c80cc', '#d9c4ff'],
    mark: 'M-5 -4H-1.7V4H-5ZM1.7 -4H5V4H1.7Z',
  },
];
