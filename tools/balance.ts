/**
 * Measures how fair each starting place is, by letting rivals ride many seeded rounds.
 *
 *   npm run balance -- [rounds] [arena id | all] [level]
 *
 * Wins are listed by starting place, not by rider. An even split is a fair arena. "Early" is the
 * share of riders out within 5 seconds, and "edge" the share of crashes into the edge or a block.
 */
import { RIVAL_LEVELS, type RivalLevel } from '../src/ai/levels';
import type { ArenaDef, RiderCount } from '../src/sim/arena';
import { ARENAS } from '../src/sim/arenas';
import { Round } from '../src/sim/round';
import { NO_INPUT } from '../src/sim/types';

declare const process: { argv: string[] };

const percent = (part: number, whole: number) =>
  `${Math.round((part / Math.max(1, whole)) * 100)}%`.padStart(4);

function measure(def: ArenaDef, riders: RiderCount, rounds: number, level: RivalLevel): string {
  const wins = new Array<number>(riders).fill(0);
  const times: number[] = [];
  let early = 0;
  let edge = 0;
  let draws = 0;
  let crashes = 0;
  for (let i = 0; i < rounds; i++) {
    // Move everyone round one place each time, so a rider's id cannot tilt the result.
    const order = wins.map((_, id) => (id + i) % riders);
    const round = new Round(def, riders, order);
    const rivals = order.map((_, id) => level.createController(i * 101 + id));
    while (!round.over) {
      const inputs = rivals.map((r, id) =>
        round.riders[id]!.alive ? r.think(round, id) : NO_INPUT,
      );
      for (const e of round.step(inputs)) {
        if (e.type !== 'crash') continue;
        crashes++;
        if (round.time < 5) early++;
        if (e.cause.kind === 'edge') edge++;
      }
    }
    if (round.winner === null) draws++;
    else wins[order[round.winner]!]!++;
    times.push(round.time);
  }
  times.sort((a, b) => a - b);
  const share = wins.map((w) => percent(w, rounds)).join(' ');
  const middle = times[Math.floor(rounds / 2)]!.toFixed(1).padStart(4);
  return [
    `${def.name.padEnd(14)} ${riders} riders  ${share.padEnd(20)} half end by ${middle} s`,
    `early ${percent(early, rounds * riders)}`,
    `edge ${percent(edge, crashes)}`,
    `draws ${percent(draws, rounds)}`,
  ].join('  ');
}

const [rounds = '300', only = 'all', levelId = 'glazier'] = process.argv.slice(2);
const level = RIVAL_LEVELS.find((l) => l.id === levelId);
if (!(Number(rounds) >= 1) || (only !== 'all' && !ARENAS.some((a) => a.id === only)) || !level) {
  const ids = (list: readonly { id: string }[]) => list.map((x) => x.id).join(' | ');
  throw new Error(`Use: npm run balance -- [rounds] [all | ${ids(ARENAS)}] [${ids(RIVAL_LEVELS)}]`);
}
for (const def of ARENAS)
  if (only === 'all' || def.id === only)
    for (const riders of [2, 3, 4] as const)
      console.log(measure(def, riders, Number(rounds), level));
