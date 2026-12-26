/**
 * Glasswake's own lettering: letters drawn as strokes on a 16 x 24 grid, as in the concept art.
 * Each glyph is a list of lines, each line a list of x, y pairs.
 */
const GLYPHS: Record<string, string> = {
  A: '0,24 0,8 8,0 16,8 16,24|0,16 16,16',
  B: '0,24 0,0 12,0 16,4 16,8 12,12 0,12|12,12 16,16 16,20 12,24 0,24',
  C: '16,0 4,0 0,4 0,20 4,24 16,24',
  D: '0,0 10,0 16,6 16,18 10,24 0,24 0,0',
  E: '16,0 0,0 0,24 16,24|0,12 12,12',
  F: '16,0 0,0 0,24|0,12 12,12',
  G: '16,0 4,0 0,4 0,20 4,24 16,24 16,13 9,13',
  H: '0,0 0,24|16,0 16,24|0,12 16,12',
  I: '8,0 8,24',
  J: '16,0 16,18 10,24 4,24 0,20',
  K: '0,0 0,24|16,0 0,12 16,24',
  L: '0,0 0,24 16,24',
  M: '0,24 0,0 8,9 16,0 16,24',
  N: '0,24 0,0 16,24 16,0',
  O: '4,0 12,0 16,4 16,20 12,24 4,24 0,20 0,4 4,0',
  P: '0,24 0,0 12,0 16,4 16,9 12,13 0,13',
  Q: '4,0 12,0 16,4 16,20 12,24 4,24 0,20 0,4 4,0|10,17 17,25',
  R: '0,24 0,0 12,0 16,4 16,8 12,12 0,12|9,12 16,24',
  S: '16,0 4,0 0,4 0,8 4,12 12,12 16,16 16,20 12,24 0,24',
  T: '0,0 16,0|8,0 8,24',
  U: '0,0 0,20 4,24 12,24 16,20 16,0',
  V: '0,0 0,12 8,24 16,12 16,0',
  W: '0,0 0,24 8,15 16,24 16,0',
  X: '0,0 16,24|16,0 0,24',
  Y: '0,0 0,5 8,13 16,5 16,0|8,13 8,24',
  Z: '0,0 16,0 0,24 16,24',
  '0': '0,0 16,0 16,24 0,24 0,0',
  '1': '4,4 8,0 8,24',
  '2': '0,0 16,0 16,12 0,12 0,24 16,24',
  '3': '0,0 16,0 16,24 0,24|4,12 16,12',
  '4': '0,0 0,14 16,14|11,6 11,24',
  '5': '16,0 0,0 0,11 16,11 16,24 0,24',
  '6': '16,0 0,0 0,24 16,24 16,12 0,12',
  '7': '0,0 16,0 6,24',
  '8': '0,0 16,0 16,24 0,24 0,0|0,12 16,12',
  '9': '0,24 16,24 16,0 0,0 0,12 16,12',
  ':': '8,7 8,8|8,16 8,17',
  '.': '8,23 8,24',
  ',': '9,22 6,27',
  '!': '8,0 8,15|8,23 8,24',
  '?': '0,0 16,0 16,11 8,11 8,15|8,23 8,24',
  '-': '3,12 13,12',
  '+': '2,12 14,12|8,6 8,18',
  '/': '14,0 2,24',
  "'": '8,0 8,5',
  ';': '8,7 8,8|9,16 7,21',
  '`': '6,0 10,5',
  '=': '3,8 13,8|3,16 13,16',
  '\\': '2,0 14,24',
  '[': '12,0 5,0 5,24 12,24',
  ']': '4,0 11,0 11,24 4,24',
  '←': '16,12 0,12|7,5 0,12 7,19',
  '→': '0,12 16,12|9,5 16,12 9,19',
  '↑': '8,3 8,21|1,10 8,3 15,10',
  '↓': '8,3 8,21|1,14 8,21 15,14',
};

const lines = new Map(
  Object.entries(GLYPHS).map(([k, v]) => [
    k,
    v.split('|').map((l) => l.split(' ').map((p) => p.split(',').map(Number) as [number, number])),
  ]),
);

/** Whether a character can be drawn. Lower case is drawn as capitals. */
export const hasGlyph = (ch: string): boolean => ch === ' ' || lines.has(ch.toUpperCase());

/** The lines of one character on the 16 x 24 grid. Empty for a space or an unknown character. */
export const glyphLines = (ch: string): readonly (readonly [number, number][])[] =>
  lines.get(ch) ?? [];

const ADVANCE = 23;

/** Whether every character has a drawing. */
export const canDraw = (text: string): boolean =>
  [...text.toUpperCase()].every((ch) => ch === ' ' || lines.has(ch));

/** Width of a line of text whose capitals are `size` units tall. */
export const textWidth = (text: string, size: number): number =>
  ((text.length * ADVANCE - (ADVANCE - 16)) * size) / 24;

/** The largest size, up to `size`, at which a line fits in `width`. */
export const fitText = (text: string, size: number, width: number): number =>
  Math.min(size, (size * width) / Math.max(1, textWidth(text, size)));

/** Break text into lines no wider than `width`. */
export function wrapText(text: string, size: number, width: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const longer = out.length ? `${out.at(-1)} ${word}` : word;
    if (out.length && textWidth(longer, size) <= width) out[out.length - 1] = longer;
    else out.push(word);
  }
  return out;
}

export interface TextStyle {
  size: number;
  colour: string;
  align?: 'left' | 'centre' | 'right';
  /** Line thickness as a share of the size. */
  weight?: number;
}

/** Draw text with the top of its capitals at y. Lower case is drawn as capitals. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  { size, colour, align = 'left', weight = 1 / 6 }: TextStyle,
): void {
  const k = size / 24;
  const w = textWidth(text, size);
  let left = align === 'centre' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.beginPath();
  for (const ch of text.toUpperCase()) {
    for (const line of lines.get(ch) ?? [])
      line.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(left + px * k, y + py * k);
        else ctx.lineTo(left + px * k, y + py * k);
      });
    left += ADVANCE * k;
  }
  ctx.strokeStyle = colour;
  ctx.lineWidth = size * weight;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}
