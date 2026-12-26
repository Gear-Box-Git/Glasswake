import { STAGE } from './view';

/** Lines for a floor, over the whole stage. `paintFloor` crops them to the arena. */
export interface FloorPattern {
  /** The main shapes, as thin lines. */
  fine: Path2D;
  /** A few small details, as thicker lines. */
  bold: Path2D;
}

/** Call `visit` for a point on every cell of a grid that covers the stage. */
function grid(w: number, h: number, visit: (x: number, y: number, c: number, r: number) => void) {
  for (let c = 0; c * w < STAGE.width + w; c++)
    for (let r = 0; r * h < STAGE.height + h; r++) visit(c * w, r * h, c, r);
}

function polygon(path: Path2D, x: number, y: number, radius: number, sides: number, turn = 0) {
  for (let i = 0; i < sides; i++) {
    const a = turn + (i * Math.PI * 2) / sides;
    if (i === 0) path.moveTo(x + radius * Math.cos(a), y + radius * Math.sin(a));
    else path.lineTo(x + radius * Math.cos(a), y + radius * Math.sin(a));
  }
  path.closePath();
}

function vent(path: Path2D, x: number, y: number): void {
  for (let i = -2; i <= 2; i++) {
    path.moveTo(x - 32, y + i * 11);
    path.lineTo(x + 32, y + i * 11);
  }
}

/** Hexagonal roof plates with vents, from the concept art. */
function plates(): FloorPattern {
  const fine = new Path2D();
  const bold = new Path2D();
  const h = 90 * Math.sqrt(3);
  grid(135, h, (x, top, c, r) => {
    const y = top + ((c % 2) * h) / 2;
    polygon(fine, x, y, 87, 6);
    if ((c * 7 + r * 5) % 6 === 0) vent(bold, x, y);
  });
  return { fine, bold };
}

/** Square tiles with a bolt in each corner. */
function tiles(): FloorPattern {
  const fine = new Path2D();
  const bold = new Path2D();
  grid(140, 140, (x, y, c, r) => {
    fine.rect(x - 67, y - 67, 134, 134);
    if ((c + r) % 2 === 0)
      for (const dx of [-54, 54])
        for (const dy of [-54, 54]) {
          bold.moveTo(x + dx - 3, y + dy);
          bold.lineTo(x + dx + 3, y + dy);
        }
  });
  return { fine, bold };
}

/** Long boards laid in staggered rows. */
function boards(): FloorPattern {
  const fine = new Path2D();
  const bold = new Path2D();
  grid(300, 60, (left, y, _, r) => {
    const x = left - ((r * 110) % 300);
    fine.rect(x + 3, y + 3, 294, 54);
    bold.moveTo(x + 16, y + 20);
    bold.lineTo(x + 16, y + 40);
  });
  return { fine, bold };
}

/** Diamond panes, like a leaded window. */
function lattice(): FloorPattern {
  const fine = new Path2D();
  const bold = new Path2D();
  grid(110, 160, (x, top, c, r) => {
    const y = top + (c % 2) * 80;
    fine.moveTo(x, y - 76);
    for (const [dx, dy] of [
      [105, 0],
      [0, 76],
      [-105, 0],
    ] as const)
      fine.lineTo(x + dx, y + dy);
    fine.closePath();
    if ((c + r * 2) % 5 === 0) polygon(bold, x, y, 14, 4);
  });
  return { fine, bold };
}

/** Rings around the middle of the stage, like a great round window. */
function rings(): FloorPattern {
  const fine = new Path2D();
  const bold = new Path2D();
  const x = STAGE.width / 2;
  const y = 445;
  for (let ring = 1; ring <= 9; ring++) {
    const r = ring * 100;
    fine.moveTo(x + r, y);
    fine.arc(x, y, r, 0, Math.PI * 2);
    // Twice as many spokes further out, so the panes stay about the same size.
    const spokes = ring < 3 ? 8 : ring < 6 ? 16 : 32;
    for (let i = 0; i < spokes; i++) {
      const a = ((i + 0.5) * Math.PI * 2) / spokes;
      fine.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      fine.lineTo(x + Math.cos(a) * (r + 100), y + Math.sin(a) * (r + 100));
    }
  }
  polygon(bold, x, y, 40, 8, Math.PI / 8);
  return { fine, bold };
}

export const PATTERNS = { plates, tiles, boards, lattice, rings } as const;

/**
 * The floor of each arena, by arena id. An arena that is not listed gets the plates. A pattern is
 * only lines: `paintFloor` picks the one quiet colour, so no floor can compete with the walls.
 */
export const FLOORS: Readonly<Record<string, () => FloorPattern>> = {
  'workshop-roof': PATTERNS.plates,
  'kiln-walk': PATTERNS.rings,
  'chimney-pots': PATTERNS.tiles,
  crossbeams: PATTERNS.boards,
  hourglass: PATTERNS.plates,
  'lead-lines': PATTERNS.lattice,
  offcut: PATTERNS.boards,
};
