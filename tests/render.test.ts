import { describe, expect, it } from 'vitest';
import { Cues, glowEffect, pinchReady } from '../src/render/cues';
import { FLOORS } from '../src/render/floor-patterns';
import { COLOURS, PLAYERS } from '../src/render/palette';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';
import { Round } from '../src/sim/round';
import { field, press, run } from './helpers';

/** Relative luminance, as in the web contrast rules. */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [16, 8, 0].map((bit) => {
    const v = ((n >> bit) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('colours', () => {
  it('gives every rider a mark of their own', () => {
    expect(new Set(PLAYERS.map((p) => p.mark)).size).toBe(PLAYERS.length);
  });

  it('keeps every pane of glass far brighter than the floor and its pattern', () => {
    for (const { glass } of PLAYERS)
      for (const shade of glass) {
        expect(contrast(shade, COLOURS.floor)).toBeGreaterThan(3);
        expect(contrast(shade, COLOURS.floorLine)).toBeGreaterThan(2.5);
      }
    expect(contrast(COLOURS.floorLine, COLOURS.floor)).toBeLessThan(1.5);
  });

  it('keeps marks clear against the glass they sit on', () => {
    for (const { glass } of PLAYERS)
      for (const shade of [glass[0], glass[2]])
        expect(contrast(shade, COLOURS.outline)).toBeGreaterThan(4.5);
  });
});

it('only names floors for arenas that exist', () => {
  const ids = ARENAS.map((a) => a.id);
  for (const id of Object.keys(FLOORS)) expect(ids).toContain(id);
});

describe('cues', () => {
  it('reads own glow as faster and a rival glow as slower', () => {
    const rider = new Round(field, 2).riders[0]!;
    expect(glowEffect(rider)).toBe(0);
    expect(glowEffect({ ...rider, ownGlow: 1 })).toBe(SIM.glow.ownBoost);
    expect(glowEffect({ ...rider, rivalGlow: 1 })).toBe(-SIM.glow.rivalDrag);
  });

  it('shows Pinch as empty during a gap and full once it has rested', () => {
    const round = new Round(field, 2);
    const rider = round.riders[0]!;
    run(round, 0.1);
    expect(pinchReady(rider)).toBe(1);
    run(round, 0.1, [press({ pinch: true })]);
    expect(pinchReady(rider)).toBe(0);
    run(round, SIM.pinch.gap / SIM.rider.speed + SIM.pinch.cooldown / 2);
    expect(pinchReady(rider)).toBeGreaterThan(0.2);
    expect(pinchReady(rider)).toBeLessThan(0.8);
    run(round, SIM.pinch.cooldown);
    expect(pinchReady(rider)).toBe(1);
  });

  it('shows a refused press for a moment, and only to people', () => {
    const round = new Round(field, 2);
    const cues = new Cues([0]);
    cues.handle([
      { type: 'breakRefused', rider: 0, reason: 'charge' },
      { type: 'breakRefused', rider: 1, reason: 'charge' },
    ]);
    expect(cues.breakRefused(0)).toBe(true);
    expect(cues.breakRefused(1)).toBe(false);
    cues.update(round, 1);
    expect(cues.breakRefused(0)).toBe(false);
  });

  it('carries nothing over into the next round, even before it starts', () => {
    const cues = new Cues([0]);
    const last = new Round(field, 2);
    last.riders[0]!.ownGlow = 1;
    cues.update(last, 1);
    cues.handle([{ type: 'breakRefused', rider: 0, reason: 'charge' }]);
    expect(cues.speedCue(0)).toBeGreaterThan(0.9);
    // No time passes: this is the first frame of the countdown.
    cues.update(new Round(field, 2), 0);
    expect(cues.speedCue(0)).toBe(0);
    expect(cues.breakRefused(0)).toBe(false);
  });
});
