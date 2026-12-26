import { describe, expect, it } from 'vitest';
import { RIVAL_LEVELS } from '../src/ai/levels';
import { EVERY_ARENA, rideRound } from './rivals';

const ROUNDS = 40;
const [EASIER, HARDER] = [RIVAL_LEVELS[1]!, RIVAL_LEVELS[2]!];

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it(`${HARDER.name} beats ${EASIER.name}, and every round ends`, { timeout: 60_000 }, () => {
    const wins = [0, 0];
    for (let turn = 0; turn < ROUNDS; turn++) {
      const riders = [EASIER, HARDER].map((l, i) => l.createController(turn * 10 + i));
      const round = rideRound(arena, riders, turn);
      expect(round.over).toBe(true);
      if (round.winner !== null) wins[round.winner]!++;
    }
    expect(wins[1]).toBeGreaterThan(wins[0]! * 1.4);
  });
});
