/**
 * Measures how fair each starting place is, by letting rivals ride many seeded rounds.
 *
 *   npm run balance -- [rounds] [arena id]
 *
 * Wins are listed by starting place, not by rider. An even split is a fair arena.
 */
import { BasicBot } from '../src/ai/basic-bot';
import type { Controller } from '../src/ai/controller';
import type { ArenaDef, RiderCount } from '../src/sim/arena';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';
import { Rng } from '../src/sim/rng';
import { Round } from '../src/sim/round';
import type { RiderInput } from '../src/sim/types';

declare const process: { argv: string[] };

/** A rival that swerves now and then. Left alone, rivals ride nearly the same round every time. */
class Swerver implements Controller {
  private readonly bot: BasicBot;
  private readonly rng: Rng;
  private left: number;
  private swerve = 0;

  constructor(seed: number) {
    this.bot = new BasicBot(seed);
    this.rng = new Rng(seed ^ 0x5eed);
    this.left = this.rng.range(0.2, 1.2);
  }

  think(round: Round, riderId: number): RiderInput {
    const input = this.bot.think(round, riderId);
    this.left -= SIM.dt;
    if (this.left <= 0) {
      const calm = this.swerve !== 0;
      this.swerve = calm ? 0 : this.rng.range(-1, 1);
      this.left = calm ? this.rng.range(0.5, 2.5) : this.rng.range(0.1, 0.35);
    }
    return { ...input, steer: Math.max(-1, Math.min(1, input.steer + this.swerve)) };
  }
}

function measure(def: ArenaDef, riders: RiderCount, rounds: number): string {
  const wins = new Array<number>(riders).fill(0);
  const times: number[] = [];
  let draws = 0;
  for (let i = 0; i < rounds; i++) {
    // Move everyone round one place each time, so a rider's id cannot tilt the result.
    const order = wins.map((_, id) => (id + i) % riders);
    const round = new Round(def, riders, order);
    const rivals = order.map((_, id) => new Swerver(i * 101 + id));
    while (!round.over) round.step(rivals.map((r, id) => r.think(round, id)));
    if (round.winner === null) draws++;
    else wins[order[round.winner]!]!++;
    times.push(round.time);
  }
  times.sort((a, b) => a - b);
  const share = wins.map((w) => `${Math.round((w / rounds) * 100)}%`.padStart(4)).join(' ');
  const middle = times[Math.floor(rounds / 2)]!.toFixed(1);
  return `${def.name.padEnd(14)} ${riders} riders  ${share.padEnd(20)} draws ${draws}, half the rounds end by ${middle} s`;
}

const [rounds = '300', only] = process.argv.slice(2);
if (!(Number(rounds) >= 1) || (only && !ARENAS.some((a) => a.id === only)))
  throw new Error(`Use: npm run balance -- [rounds] [${ARENAS.map((a) => a.id).join(' | ')}]`);
for (const def of ARENAS)
  if (!only || def.id === only)
    for (const riders of [2, 3, 4] as const) console.log(measure(def, riders, Number(rounds)));
