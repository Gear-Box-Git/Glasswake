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
}

/** Indexed by rider id. */
export const PLAYERS: readonly PlayerStyle[] = [
  { name: 'Pink', colour: '#ff3d8b', glass: ['#ff3d8b', '#cc306f', '#ff86b7'] },
  { name: 'Yellow', colour: '#f2ff3d', glass: ['#f2ff3d', '#c1cc30', '#f6ff86'] },
  { name: 'Mint', colour: '#3dffb4', glass: ['#3dffb4', '#30cc90', '#86ffd0'] },
  { name: 'Lilac', colour: '#c3a1ff', glass: ['#c3a1ff', '#9c80cc', '#d9c4ff'] },
];
