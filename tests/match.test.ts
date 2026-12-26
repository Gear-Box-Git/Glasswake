import { describe, expect, it } from 'vitest';
import { BasicBot } from '../src/ai/basic-bot';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';
import { Match } from '../src/sim/match';
import type { GameEvent } from '../src/sim/types';
import { field, ofType } from './helpers';

/** Play a whole match between basic rivals, or give up after ten minutes of game time. */
function playMatch(seed: number, riders: number) {
  const match = new Match({ arena: ARENAS[0]!, riders, seed });
  const bots = Array.from({ length: riders }, (_, i) => new BasicBot(seed * 10 + i));
  const events: GameEvent[] = [];
  let steps = 0;
  for (; match.phase !== 'matchOver' && steps < 600 / SIM.dt; steps++)
    events.push(...match.step(bots.map((b, i) => b.think(match.round, i))));
  return { match, events, steps };
}

describe('match', () => {
  it('counts down before anyone moves', () => {
    const match = new Match({ arena: field, riders: 2, seed: 1 });
    const before = match.round.riders[0]!.x;
    match.step([]);
    expect(match.phase).toBe('countdown');
    expect(match.round.riders[0]!.x).toBe(before);
    for (let i = 0; i < SIM.match.countdown / SIM.dt + 1; i++) match.step([]);
    expect(match.phase).toBe('riding');
  });

  it('scores the survivor, and nobody after a draw', () => {
    const match = new Match({ arena: field, riders: 2, seed: 1 });
    const until = (phase: string) => {
      for (let i = 0; match.phase !== phase && i < 5000; i++) match.step([]);
      expect(match.phase).toBe(phase);
    };
    until('riding');
    Object.assign(match.round.riders[0]!, { x: 5990 });
    until('roundOver');
    expect(match.scores).toEqual([0, 1]);
    until('riding');
    expect(match.roundNumber).toBe(2);
    for (const r of match.round.riders) Object.assign(r, { x: 5990, heading: 0 });
    until('roundOver');
    expect(match.round.winner).toBeNull();
    expect(match.scores).toEqual([0, 1]);
  });

  it('is won by the first to three rounds', () => {
    for (const riders of [2, 3, 4]) {
      const { match, events } = playMatch(riders, riders);
      expect(match.phase).toBe('matchOver');
      expect(match.scores[match.winner!]).toBe(3);
      expect(match.scores.filter((s) => s === 3)).toHaveLength(1);
      expect(ofType(events, 'matchOver')).toHaveLength(1);
      expect(match.step([])).toEqual([]);
    }
  });

  it('plays out identically from the same seed', () => {
    const a = playMatch(7, 4);
    const b = playMatch(7, 4);
    expect(a.steps).toBe(b.steps);
    expect(a.events).toEqual(b.events);
  });
});
