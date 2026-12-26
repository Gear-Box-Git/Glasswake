import { Rng } from '../sim/rng';
import { drop, finish, glass, level, noise, pitch, RATE, ring, seconds, TAU } from './synth';

/** Scattered splinters: many tiny glass notes, thick at first and then thinning out. */
function splinters(
  out: Float32Array,
  rng: Rng,
  shape: { count: number; spread: number; low: number; high: number; amp: number },
): void {
  const { count, spread, low, high, amp } = shape;
  for (let i = 0; i < count; i++) {
    const when = rng.next() ** 2;
    const freq = low * (high / low) ** rng.next();
    glass(
      out,
      when * spread,
      freq,
      amp * (1 - when * 0.8) * rng.range(0.3, 1),
      rng.range(0.05, 0.3),
    );
  }
}

function crash(seed: number): Float32Array {
  const rng = new Rng(seed);
  const out = seconds(1.5);
  drop(out, 0, 170, 42, 0.05, 1, 0.55);
  noise(out, rng, { amp: 1.1, t60: 0.5, pass: 'low', from: 3600, to: 180 });
  // The frame crumpling: a few short knocks that land unevenly.
  for (let i = 0; i < 5; i++)
    noise(out, rng, {
      at: 0.03 + i * rng.range(0.03, 0.055),
      amp: 0.9 - i * 0.14,
      t60: 0.09,
      pass: 'band',
      from: rng.range(300, 900),
      q: 2.5,
    });
  splinters(out, rng, { count: 34, spread: 0.9, low: 800, high: 3600, amp: 0.16 });
  return finish(out, 0.9);
}

function shatter(seed: number): Float32Array {
  const rng = new Rng(seed);
  const out = seconds(1.4);
  noise(out, rng, { amp: 0.5, t60: 0.09, pass: 'high', from: 1800 });
  drop(out, 0, 240, 85, 0.03, 0.55, 0.22);
  for (const f of [587, 880, 1319]) glass(out, 0, f * rng.range(0.98, 1.02), 0.28, 0.35);
  splinters(out, rng, { count: 70, spread: 0.85, low: 1100, high: 5200, amp: 0.2 });
  return finish(out, 0.85);
}

/** A phrase of glass notes, each [start in seconds, MIDI note, loudness, ring time]. */
function phrase(length: number, notes: readonly (readonly [number, number, number, number])[]) {
  const out = seconds(length);
  for (const [at, midi, amp, t60] of notes) {
    glass(out, at, pitch(midi), amp, t60, 0.003);
    // A slightly sharp twin makes the note shimmer.
    ring(out, at, pitch(midi) * 1.003, amp * 0.35, t60 * 0.8, 0.01);
  }
  return out;
}

/** A held chord under a phrase, swelling in and dying away. */
function swell(out: Float32Array, midis: readonly number[], at: number, amp: number, t60: number) {
  for (const m of midis)
    for (const [k, a] of [
      [1, 1],
      [2, 0.35],
      [3, 0.18],
      [4, 0.07],
    ] as const) {
      ring(out, at, pitch(m) * k * 0.998, amp * a, t60 / k ** 0.5, 0.12);
      ring(out, at, pitch(m) * k * 1.002, amp * a, t60 / k ** 0.5, 0.12);
    }
}

/**
 * A sound that repeats with no seam. Every part completes whole turns in the length,
 * so `parts` are [Hz, loudness] with Hz a multiple of 0.5 for the usual two seconds.
 */
function loop(
  parts: readonly (readonly [number, number])[],
  shape: (t: number) => number = () => 1,
  length = 2,
): Float32Array {
  const out = seconds(length);
  parts.forEach(([hz, amp], n) => {
    const step = (TAU * hz) / RATE;
    // Spread the starting points, or every part would peak together.
    const phase = n * n * 1.7;
    for (let i = 0; i < out.length; i++) out[i]! += Math.sin(i * step + phase) * amp;
  });
  for (let i = 0; i < out.length; i++) out[i]! *= shape(i / RATE);
  return out;
}

/** The note the ride sounds are built on: D, like the music, so an engine at normal speed is in tune. */
const RIDE_HZ = 73.5;

const EFFECTS = {
  crash1: () => crash(11),
  crash2: () => crash(12),
  crash3: () => crash(13),
  shatter1: () => shatter(21),
  shatter2: () => shatter(22),

  /** The wall stops: a short breath, falling. */
  pinchStart: () => {
    const out = seconds(0.24);
    noise(out, new Rng(31), {
      amp: 1,
      t60: 0.2,
      attack: 0.012,
      pass: 'band',
      from: 2600,
      to: 700,
      q: 2,
    });
    ring(out, 0, pitch(81), 0.18, 0.1);
    return finish(out, 0.5);
  },
  /** The wall starts again: a small clink. */
  pinchEnd: () => {
    const out = seconds(0.32);
    glass(out, 0, pitch(86), 1, 0.26);
    return finish(out, 0.4);
  },
  breakReady: () =>
    finish(
      phrase(1.1, [
        [0, 81, 0.7, 0.5],
        [0.08, 86, 0.8, 0.6],
        [0.16, 93, 0.7, 0.8],
      ]),
      0.6,
    ),
  /** Two dull taps, low and short, so it never sounds like something worked. */
  refused: () => {
    const out = seconds(0.2);
    for (const [at, f] of [
      [0, 233],
      [0.085, 185],
    ] as const) {
      ring(out, at, f, 1, 0.07);
      ring(out, at, f * 2.7, 0.4, 0.03);
    }
    return finish(out, 0.55);
  },

  count: () =>
    finish(
      phrase(0.7, [
        [0, 74, 1, 0.45],
        [0, 62, 0.6, 0.4],
      ]),
      0.6,
    ),
  go: () => {
    const out = phrase(1.3, [
      [0, 74, 0.8, 0.9],
      [0, 81, 0.7, 0.9],
      [0, 86, 0.6, 1],
    ]);
    noise(out, new Rng(41), { amp: 0.35, t60: 0.5, pass: 'band', from: 900, to: 4000, q: 1 });
    return finish(out, 0.7);
  },

  roundWin: () => {
    const out = phrase(2.3, [
      [0, 69, 0.7, 0.8],
      [0.1, 74, 0.7, 0.8],
      [0.2, 76, 0.7, 0.8],
      [0.3, 81, 0.8, 1],
      [0.5, 86, 0.9, 1.6],
    ]);
    swell(out, [50, 57, 62, 66], 0.45, 0.22, 1.7);
    return finish(out, 0.75);
  },
  /** Nobody scored, or a computer rival did. */
  roundLost: () => {
    const out = phrase(2, [
      [0, 69, 0.7, 0.7],
      [0.18, 65, 0.7, 0.7],
      [0.36, 64, 0.7, 1.2],
    ]);
    swell(out, [45, 52, 57], 0.3, 0.2, 1.4);
    return finish(out, 0.6);
  },
  /** The main tune, turned bright. */
  matchWin: () => {
    const out = phrase(5, [
      [0, 69, 0.7, 0.8],
      [0.3, 74, 0.7, 0.8],
      [0.6, 76, 0.7, 0.8],
      [0.8, 78, 0.9, 1.4],
      [1.3, 76, 0.6, 0.7],
      [1.45, 78, 0.6, 0.7],
      [1.6, 81, 0.9, 1.6],
      [2.2, 86, 1, 2.4],
      [2.2, 90, 0.5, 2.2],
      [2.35, 93, 0.35, 2],
    ]);
    swell(out, [50, 57, 62], 0, 0.16, 1.2);
    swell(out, [43, 55, 59, 62], 0.8, 0.16, 1.2);
    swell(out, [45, 57, 61, 64], 1.6, 0.16, 1);
    swell(out, [38, 50, 57, 62, 66], 2.2, 0.2, 3.2);
    return finish(out, 0.8);
  },
  matchLost: () => {
    const out = phrase(4, [
      [0, 69, 0.7, 0.8],
      [0.3, 74, 0.7, 0.8],
      [0.6, 72, 0.7, 0.8],
      [0.9, 69, 0.7, 1],
      [1.4, 65, 0.7, 1.8],
    ]);
    swell(out, [46, 53, 58, 62], 0, 0.16, 1.4);
    swell(out, [38, 50, 57], 1.4, 0.2, 2.4);
    return finish(out, 0.65);
  },

  menuMove: () => finish(phrase(0.12, [[0, 86, 1, 0.09]]), 0.3),
  menuAccept: () =>
    finish(
      phrase(0.45, [
        [0, 81, 0.8, 0.2],
        [0.06, 86, 1, 0.35],
      ]),
      0.45,
    ),
  menuBack: () =>
    finish(
      phrase(0.35, [
        [0, 81, 0.8, 0.15],
        [0.06, 74, 1, 0.25],
      ]),
      0.4,
    ),
} as const;

/** The three sounds a cycle makes. They loop, and speed up and rise as the cycle does. */
const RIDE = {
  hum: () =>
    level(
      loop(
        [0.6, 1, 0.45, 0.6, 0.22, 0.3, 0.1, 0.16, 0.06, 0.08].flatMap((amp, i) => [
          [RIDE_HZ * (i + 1), amp] as const,
          [RIDE_HZ * (i + 1) + 0.5 * ((i % 3) + 1), amp * 0.5] as const,
        ]),
        (t) => 1 + 0.12 * Math.sin(TAU * 11 * t),
      ),
      0.7,
    ),
  /** Your own glow: a wet finger round the rim of a glass. */
  sing: () =>
    level(
      loop(
        [
          [RIDE_HZ * 8, 1],
          [RIDE_HZ * 8 + 1.5, 0.6],
          [RIDE_HZ * 12, 0.4],
          [RIDE_HZ * 16, 0.22],
          [RIDE_HZ * 16 + 2, 0.15],
        ],
        (t) => 1 + 0.2 * Math.sin(TAU * 5 * t),
      ),
      0.6,
    ),
  /** A rival's glow: a low, dragging growl a half step off the engine. */
  grind: () =>
    level(
      loop(
        [1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => [
          [69.5 * k, 1 / k ** 0.8] as const,
          [73.5 * k, 0.6 / k] as const,
        ]),
        (t) => 0.6 + 0.4 * Math.sin(TAU * 17 * t),
      ),
      0.7,
    ),
} as const;

/** Instruments for the music. Each is one note; others are made by playing it faster or slower. */
const INSTRUMENTS = {
  kick: () => {
    const out = seconds(0.32);
    drop(out, 0, 210, 48, 0.022, 1, 0.3);
    ring(out, 0, 1800, 0.12, 0.012);
    return finish(out, 0.9);
  },
  snare: () => {
    const rng = new Rng(51);
    const out = seconds(0.26);
    noise(out, rng, { amp: 0.8, t60: 0.2, pass: 'band', from: 1900, q: 0.8 });
    noise(out, rng, { amp: 0.25, t60: 0.12, pass: 'high', from: 4500 });
    drop(out, 0, 260, 180, 0.02, 0.6, 0.11);
    return finish(out, 0.7);
  },
  hat: () => {
    const out = seconds(0.06);
    noise(out, new Rng(52), { amp: 1, t60: 0.045, pass: 'high', from: 6500 });
    return finish(out, 0.7);
  },
  openHat: () => {
    const out = seconds(0.22);
    noise(out, new Rng(53), { amp: 1, t60: 0.18, pass: 'high', from: 6000 });
    return finish(out, 0.7);
  },
  /** D2. Upper parts die first, so it opens with a bite and rounds off. */
  bass: () => {
    const out = seconds(0.5);
    for (let k = 1; k <= 16; k++)
      ring(out, 0, pitch(38) * k, 1 / k ** 0.9, 0.55 / (1 + (k - 1) * 0.22), 0.003);
    return finish(out, 0.8);
  },
  /** D5. A light tap on glass. */
  pluck: () => {
    const out = seconds(0.7);
    glass(out, 0, pitch(74), 1, 0.45, 0.002);
    ring(out, 0, pitch(74) * 3, 0.22, 0.12);
    return finish(out, 0.6);
  },
  /** D5. A struck glass left to ring. */
  bell: () => finish(phrase(2.6, [[0, 74, 1, 2.4]]), 0.6),
  /** D5, looping: hollow and slightly wavering, to carry the tune. */
  lead: () => {
    // 587.5 Hz is within two hundredths of a semitone of D5.
    const parts = [1, 0.3, 0.42, 0.12, 0.2, 0.05, 0.08].map(
      (a, i) => [587.5 * (i + 1), a] as const,
    );
    return level(
      loop([...parts, [588.5, 0.45], [1764, 0.2]], (t) => 1 + 0.07 * Math.sin(TAU * 5.5 * t)),
      0.6,
    );
  },
  /** D4, looping: a soft chord voice. */
  pad: () =>
    level(
      loop(
        [1, 0.5, 0.35, 0.16, 0.12, 0.05].flatMap((a, i) => [
          [293.5 * (i + 1), a] as const,
          [293.5 * (i + 1) + 1 + i * 0.5, a * 0.7] as const,
          [293.5 * (i + 1) - 1 - i * 0.5, a * 0.7] as const,
        ]),
      ),
      0.6,
    ),
} as const;

/** The MIDI note each tuned instrument was made at. */
export const ROOTS = { bass: 38, pluck: 74, bell: 74, lead: 74, pad: 62 } as const;

const RECIPES = { ...EFFECTS, ...RIDE, ...INSTRUMENTS };

export type SoundName = keyof typeof RECIPES;
export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];
export const LOOPS: readonly SoundName[] = ['hum', 'sing', 'grind', 'lead', 'pad'];

export type Bank = Record<SoundName, Float32Array>;

/** Make one sound from scratch. The same name always gives the same samples. */
export const makeSound = (name: SoundName): Float32Array => RECIPES[name]();

/** A small stereo room: noise that dies away, for a sense of space around everything. */
export function makeRoom(): [Float32Array, Float32Array] {
  return [61, 62].map((seed) => {
    const out = seconds(1.3);
    noise(out, new Rng(seed), {
      amp: 1,
      t60: 1.1,
      attack: 0.012,
      pass: 'low',
      from: 5000,
      to: 900,
    });
    return finish(out, 1);
  }) as [Float32Array, Float32Array];
}
