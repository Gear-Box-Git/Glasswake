import { SIM } from '../sim/config';
import type { Round } from '../sim/round';
import type { ROOTS } from './bank';

/**
 * The music, written out as notes. Time is counted in steps, sixteen to a bar.
 * Riding is 150 beats a minute, so the three counts before a round last exactly 24 steps and
 * the first beat lands as the cycles set off. The menus play the same tune at half that speed.
 */
export const RIDE_STEP = 0.1;
export const MENU_STEP = 0.2;

export type Drum = 'kick' | 'snare' | 'hat' | 'openHat';
export type Tuned = keyof typeof ROOTS;

interface Common {
  gain: number;
  /** -1 is left, 1 is right. */
  pan?: number;
  /** Also send it to the echo. */
  echo?: boolean;
}
export type Note = Common &
  ({ play: Drum } | { play: Tuned; midi: number /** In steps. */; length: number });

const BAR = 16;
/** Two bars. */
const CHORD = BAR * 2;
export const SECTION = CHORD * 4;

interface Chord {
  bass: number;
  notes: readonly [number, number, number, number];
}
type Tune = readonly (readonly [step: number, midi: number, length: number])[];
interface Section {
  chords: readonly [Chord, Chord, Chord, Chord];
  tune: Tune;
}

const chord = (bass: number, ...notes: Chord['notes']): Chord => ({ bass, notes });

/** The main tune: three rising steps and a turn, answered lower down. */
const wake: Section = {
  chords: [
    chord(38, 57, 62, 65, 69),
    chord(34, 58, 62, 65, 69),
    chord(31, 58, 62, 67, 69),
    chord(33, 57, 60, 64, 67),
  ],
  tune: [
    [0, 69, 6],
    [6, 74, 6],
    [12, 76, 4],
    [16, 77, 10],
    [26, 76, 3],
    [29, 74, 3],
    [32, 74, 6],
    [38, 72, 6],
    [44, 69, 4],
    [48, 72, 14],
    [64, 67, 6],
    [70, 74, 6],
    [76, 77, 4],
    [80, 81, 10],
    [90, 79, 6],
    [96, 76, 12],
    [108, 79, 4],
    [112, 76, 8],
    [120, 72, 4],
    [124, 69, 4],
  ],
};

const lift: Section = {
  chords: [
    chord(34, 58, 62, 65, 69),
    chord(36, 55, 60, 62, 64),
    chord(38, 57, 62, 65, 69),
    chord(33, 57, 60, 65, 69),
  ],
  tune: [
    [0, 77, 4],
    [4, 74, 4],
    [8, 77, 4],
    [12, 81, 4],
    [16, 81, 12],
    [28, 79, 4],
    [32, 79, 4],
    [36, 76, 4],
    [40, 79, 4],
    [44, 84, 4],
    [48, 79, 14],
    [64, 81, 6],
    [70, 77, 6],
    [76, 74, 4],
    [80, 76, 8],
    [88, 77, 8],
    [96, 72, 6],
    [102, 77, 6],
    [108, 81, 4],
    [112, 79, 8],
    [120, 77, 4],
    [124, 76, 4],
  ],
};

const shade: Section = {
  chords: [
    chord(31, 58, 62, 65, 69),
    chord(41, 57, 62, 65, 69),
    chord(39, 58, 63, 67, 70),
    chord(33, 57, 61, 64, 67),
  ],
  tune: [
    [0, 74, 12],
    [12, 67, 4],
    [16, 69, 14],
    [32, 77, 12],
    [44, 74, 4],
    [48, 72, 14],
    [64, 79, 6],
    [70, 82, 6],
    [76, 86, 4],
    [80, 82, 8],
    [88, 79, 8],
    [96, 81, 6],
    [102, 79, 6],
    [108, 76, 4],
    [112, 73, 8],
    [120, 76, 8],
  ],
};

/** The bass never leaves D, and the tune turns into a riff. */
const hold: Section = {
  chords: [
    chord(38, 57, 62, 65, 69),
    chord(38, 58, 63, 67, 70),
    chord(38, 57, 62, 65, 69),
    chord(38, 60, 64, 67, 74),
  ],
  tune: [
    [0, 74, 2],
    [3, 74, 2],
    [6, 81, 3],
    [10, 79, 2],
    [12, 77, 4],
    [16, 74, 14],
    [32, 75, 2],
    [35, 75, 2],
    [38, 82, 3],
    [42, 79, 2],
    [44, 77, 4],
    [48, 70, 14],
    [64, 74, 2],
    [67, 74, 2],
    [70, 81, 3],
    [74, 79, 2],
    [76, 77, 4],
    [80, 81, 14],
    [96, 84, 6],
    [102, 79, 6],
    [108, 76, 4],
    [112, 74, 8],
    [120, 76, 8],
  ],
};

export const RIDE_SECTIONS: readonly Section[] = [wake, lift, shade, hold];
const MENU_SECTIONS: readonly Section[] = [wake, lift, wake, shade];
export const RIDE_LENGTH = SECTION * RIDE_SECTIONS.length;
export const MENU_LENGTH = SECTION * MENU_SECTIONS.length;

/** Rounds take turns to begin on a different section, so short rounds do not all sound alike. */
export const roundStartStep = (roundNumber: number) =>
  ((roundNumber - 1) % RIDE_SECTIONS.length) * SECTION;

/** The highest `rideLevel`. */
export const TOP_LEVEL = 3;

/**
 * How full the riding music is, 0 to 3. It grows with each rider who goes out, and as the round
 * drags on, so two riders alone still get a build.
 */
export function rideLevel(round: Round): number {
  const out = round.riders.filter((r) => !r.alive).length;
  const long = round.time > SIM.surge.start / 2 ? 1 : 0;
  const surging = round.time > SIM.surge.start ? 1 : 0;
  return Math.min(TOP_LEVEL, out + long + surging);
}

/** Each digit is a loudness out of 9, a dot is a rest, and each line is one bar. */
const beat = (pattern: string, step: number) => (Number(pattern[step % BAR]) || 0) / 9;

const DRUMS: Record<Drum, readonly [string, string, string, string]> = {
  kick: ['9.........7.....', '9.....7...8.....', '9...8...9...8...', '9...8...9...8..5'],
  snare: ['........5.......', '........9.......', '....9.......9...', '....9..3....9.34'],
  hat: ['5...4...5...4...', '6.4.5.4.6.4.5.43', '6.436.436.436.43', '7345734573457345'],
  openHat: ['................', '..............4.', '..6...6...6...6.', '..7...7...7...7.'],
};
const DRUM_GAIN: Record<Drum, number> = { kick: 0.6, snare: 0.5, hat: 0.24, openHat: 0.2 };

/** Loudness as above. Notes are half steps above the chord's bass note. */
const BASS: readonly { hits: string; notes: readonly number[] }[] = [
  { hits: '9..6..7...6.7.5.', notes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0, 7, 0] },
  { hits: '9.67.67.9.67.65.', notes: [0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 12, 0, 7, 0, 0] },
  { hits: '9566856695668566', notes: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 7, 12, 7] },
  { hits: '9677867796778677', notes: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 7, 12, 7] },
];

const ARP = [0, 2, 1, 3, 2, 0, 3, 1, 0, 3, 2, 1, 3, 2, 0, 1];

/** Everything that starts on one step of the riding music. */
export function rideNotes(step: number, level: number): Note[] {
  const at = step % RIDE_LENGTH;
  const { chords, tune } = RIDE_SECTIONS[Math.floor(at / SECTION)]!;
  const inSection = at % SECTION;
  const { bass, notes } = chords[Math.floor(inSection / CHORD)]!;
  const i = at % BAR;
  const out: Note[] = [];

  for (const drum of Object.keys(DRUMS) as Drum[]) {
    const hit = beat(DRUMS[drum][level]!, i);
    if (hit) out.push({ play: drum, gain: hit * DRUM_GAIN[drum] });
  }
  const line = BASS[level]!;
  const hit = beat(line.hits, i);
  if (hit) out.push({ play: 'bass', midi: bass + line.notes[i]!, gain: hit * 0.36, length: 2 });

  if (at % CHORD === 0)
    notes.forEach((midi, n) => {
      out.push({ play: 'pad', midi, gain: 0.09, length: CHORD, pan: n * 0.4 - 0.6 });
    });

  // Glass runs: every other step at first, then every step.
  if (level > 0 || at % 2 === 0) {
    const tone = notes[ARP[(level > 0 ? at : at / 2) % ARP.length]!]!;
    const accent = at % 4 === 0 ? 1 : 0.65;
    const gain = accent * (level > 1 ? 0.2 : 0.24);
    out.push({
      play: 'pluck',
      midi: tone + 12,
      gain,
      length: 4,
      pan: at % 4 < 2 ? -0.35 : 0.35,
      echo: true,
    });
  }

  for (const [start, midi, length] of tune) {
    if (start !== inSection) continue;
    // The tune is hinted at on bells, then carried in full once riders are out.
    if (level > 1) out.push({ play: 'lead', midi, gain: 0.19, length, echo: true });
    else if (length >= 6) out.push({ play: 'bell', midi, gain: 0.2, length: 8, echo: true });
    if (level > 2) out.push({ play: 'bell', midi: midi + 12, gain: 0.12, length: 6, pan: 0.2 });
  }
  return out;
}

export const COUNT_STEPS = Math.round(SIM.match.countdown / RIDE_STEP);

/** The bars under the three counts: a chord opening up and a hat that hurries in. */
export function countNotes(step: number): Note[] {
  if (step >= COUNT_STEPS) return [];
  const out: Note[] = [];
  if (step % 8 === 0) {
    const midi = [57, 62, 64][step / 8]!;
    out.push({ play: 'pad', midi, gain: 0.09, length: COUNT_STEPS - step, pan: step / 16 - 0.5 });
    out.push({ play: 'bass', midi: 38, gain: 0.2 + step / 100, length: 4 });
  }
  if (step >= COUNT_STEPS - 8) out.push({ play: 'hat', gain: 0.03 + (step - 16) * 0.012 });
  return out;
}

/** Everything that starts on one step of the menu music: slow chords, low notes and the tune on bells. */
export function menuNotes(step: number): Note[] {
  const at = step % MENU_LENGTH;
  const index = Math.floor(at / SECTION);
  const { chords, tune } = MENU_SECTIONS[index]!;
  const inSection = at % SECTION;
  const { bass, notes } = chords[Math.floor(inSection / CHORD)]!;
  const out: Note[] = [];

  if (at % CHORD === 0)
    notes.forEach((midi, n) => {
      out.push({ play: 'pad', midi, gain: 0.19, length: CHORD, pan: n * 0.5 - 0.75 });
    });
  if (at % BAR === 0) out.push({ play: 'bass', midi: bass, gain: 0.5, length: 5 });
  if (at % BAR === 10) out.push({ play: 'bass', midi: bass + 12, gain: 0.26, length: 3 });
  if (index > 0) {
    if (at % 8 === 4) out.push({ play: 'hat', gain: 0.06 });
    if (at % 2 === 0) {
      const midi = notes[ARP[(at / 2) % ARP.length]!]! + 12;
      out.push({
        play: 'pluck',
        midi,
        gain: 0.13,
        length: 4,
        pan: at % 4 ? 0.5 : -0.5,
        echo: true,
      });
    }
  }
  for (const [start, midi, length] of tune)
    if (start === inSection && length >= 4)
      out.push({ play: 'bell', midi, gain: 0.36, length: 10, echo: true });
  return out;
}
