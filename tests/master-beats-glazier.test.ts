import { describe, expect, it } from 'vitest';
import { RIVAL_LEVELS } from '../src/ai/levels';
import { EVERY_ARENA, rideRound } from './rivals';

const ROUNDS = 60;
const [EASIER, HARDER] = [RIVAL_LEVELS[1]!, RIVAL_LEVELS[2]!];
const total = [0, 0];

describe.each(EVERY_ARENA)('on $name', (arena) => {
  it(`${HARDER.name} beats ${EASIER.name}, and every round ends`, { timeout: 120_000 }, () => {
    const wins = [0, 0];
    for (let turn = 0; turn < ROUNDS; turn++) {
      const riders = [EASIER, HARDER].map((l, i) => l.createController(turn * 10 + i));
      const round = rideRound(arena, riders, turn);
      expect(round.over).toBe(true);
      if (round.winner === null) continue;
      wins[round.winner]!++;
      total[round.winner]!++;
    }
    expect(wins[1]).toBeGreaterThan(wins[0]!);
  });
});

// One arena is a small sample, so the size of the step is judged over all of them.
it(`${HARDER.name} is clearly better than ${EASIER.name} overall`, () => {
  expect(total[1]).toBeGreaterThan(total[0]! * 1.5);
});
