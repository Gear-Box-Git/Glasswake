import type { Rng } from '../sim/rng';

/** Every sound is worked out from numbers at this rate. The browser converts it if it needs another. */
export const RATE = 44100;

export const TAU = Math.PI * 2;

/** The pitch of a MIDI note number, in Hz. 69 is A4, 440 Hz. */
export const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const seconds = (length: number) => new Float32Array(Math.round(length * RATE));

/** Seconds for a tone to fade by 60 dB, as a multiplier per sample. */
const fade = (t60: number) => Math.exp(-6.9078 / (t60 * RATE));

/** Add a struck tone: a sine that starts at once and rings away over `t60` seconds. */
export function ring(
  out: Float32Array,
  at: number,
  freq: number,
  amp: number,
  t60: number,
  attack = 0.0015,
): void {
  if (freq > RATE * 0.45) return;
  const start = Math.round(at * RATE);
  const end = Math.min(out.length, start + Math.round(t60 * 1.2 * RATE));
  const rise = attack * RATE;
  const decay = fade(t60);
  // A sine made by turning a point round a circle: far cheaper than calling Math.sin each time.
  const turnRe = Math.cos((TAU * freq) / RATE) * decay;
  const turnIm = Math.sin((TAU * freq) / RATE) * decay;
  let re = amp;
  let im = 0;
  for (let i = start; i < end; i++) {
    out[i]! += im * Math.min(1, (i - start) / rise);
    const next = re * turnRe - im * turnIm;
    im = re * turnIm + im * turnRe;
    re = next;
  }
}

/** How a struck glass rings above its lowest note. The upper parts fade much sooner. */
const GLASS: readonly (readonly [ratio: number, amp: number, t60: number])[] = [
  [1, 1, 1],
  [2, 0.16, 0.6],
  [2.32, 0.2, 0.35],
  [4.25, 0.12, 0.18],
  [6.63, 0.05, 0.1],
];

export function glass(
  out: Float32Array,
  at: number,
  freq: number,
  amp: number,
  t60: number,
  attack?: number,
): void {
  for (const [ratio, a, t] of GLASS) ring(out, at, freq * ratio, amp * a, t60 * t, attack);
}

/** Add a tone that slides from one pitch to another, for thumps and drums. */
export function drop(
  out: Float32Array,
  at: number,
  from: number,
  to: number,
  slide: number,
  amp: number,
  t60: number,
): void {
  const start = Math.round(at * RATE);
  const decay = fade(t60);
  let phase = 0;
  let level = amp;
  for (let i = start; i < out.length && level > 1e-5; i++) {
    const t = (i - start) / RATE;
    phase += (TAU * (to + (from - to) * Math.exp(-t / slide))) / RATE;
    out[i]! += Math.sin(phase) * level * Math.min(1, t / 0.001);
    level *= decay;
  }
}

export interface NoiseShape {
  at?: number;
  amp: number;
  t60: number;
  attack?: number;
  pass: 'low' | 'band' | 'high';
  /** Filter frequency at the start, and where it has slid to after `t60`. */
  from: number;
  to?: number;
  /** Higher rings more. */
  q?: number;
}

/** Add filtered noise. */
export function noise(out: Float32Array, rng: Rng, shape: NoiseShape): void {
  const { at = 0, amp, t60, attack = 0.001, pass, from, to = from, q = 0.7 } = shape;
  const start = Math.round(at * RATE);
  const end = Math.min(out.length, start + Math.round((attack + t60 * 1.2) * RATE));
  const decay = fade(t60);
  let level = amp;
  let low = 0;
  let band = 0;
  let g = 0;
  for (let i = start; i < end; i++) {
    const n = i - start;
    const t = n / RATE;
    if (n % 32 === 0) g = Math.tan((Math.PI * from * (to / from) ** Math.min(1, t / t60)) / RATE);
    // A state variable filter: stable while its frequency moves.
    const x = rng.next() * 2 - 1;
    const high = (x - (1 / q + g) * band - low) / (1 + g / q + g * g);
    const b = band + g * high;
    band = b + g * high;
    const l = low + g * b;
    low = l + g * b;
    out[i]! +=
      (pass === 'low' ? l : pass === 'band' ? b / q : high) * level * Math.min(1, t / attack);
    if (t > attack) level *= decay;
  }
}

/** Set the loudest point to `peak`, and make sure the end is silent so nothing clicks. */
export function finish(out: Float32Array, peak: number): Float32Array {
  const tail = Math.min(out.length, Math.round(0.02 * RATE));
  for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail;
  return level(out, peak);
}

/** Set the loudest point to `peak`. For loops, whose ends must stay as they are. */
export function level(out: Float32Array, peak: number): Float32Array {
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  if (top > 0) for (let i = 0; i < out.length; i++) out[i]! *= peak / top;
  return out;
}
