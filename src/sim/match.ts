import type { ArenaDef } from './arena';
import { SIM } from './config';
import { Rng } from './rng';
import { Round } from './round';
import type { GameEvent, RiderInput } from './types';

export interface MatchOptions {
  arena: ArenaDef;
  riders: number;
  seed: number;
  /** Round wins needed. Defaults to 3. */
  target?: number;
}

export type MatchPhase = 'countdown' | 'riding' | 'roundOver' | 'matchOver';

/** A run of rounds, up to the first rider to win enough of them. A drawn round scores nothing. */
export class Match {
  readonly scores: number[];
  readonly target: number;
  round: Round;
  roundNumber = 1;
  phase: MatchPhase = 'countdown';
  /** Seconds left in the countdown, or in the pause after a round. */
  timer: number = SIM.match.countdown;
  winner: number | null = null;

  private readonly rng: Rng;

  constructor(readonly options: MatchOptions) {
    this.target = options.target ?? SIM.match.target;
    this.scores = new Array(options.riders).fill(0);
    this.rng = new Rng(options.seed);
    this.round = this.newRound();
  }

  /** Riders swap starting places every round, so nobody is stuck with a worse one. */
  private newRound(): Round {
    const { arena, riders } = this.options;
    const order = Array.from({ length: riders }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    return new Round(arena, riders, order);
  }

  /** Advance by exactly `SIM.dt`. */
  step(inputs: readonly RiderInput[]): GameEvent[] {
    if (this.phase === 'matchOver') return [];
    if (this.phase === 'riding') {
      const events = this.round.step(inputs);
      if (this.round.over) this.endRound(events);
      return events;
    }
    this.timer = Math.max(0, this.timer - SIM.dt);
    if (this.timer > 0) return [];
    if (this.phase === 'countdown') {
      this.phase = 'riding';
      return [{ type: 'roundStart', round: this.roundNumber }];
    }
    this.round = this.newRound();
    this.roundNumber++;
    this.phase = 'countdown';
    this.timer = SIM.match.countdown;
    return [];
  }

  private endRound(events: GameEvent[]): void {
    const { winner } = this.round;
    if (winner !== null && ++this.scores[winner]! >= this.target) {
      this.phase = 'matchOver';
      this.winner = winner;
      events.push({ type: 'matchOver', winner });
      return;
    }
    this.phase = 'roundOver';
    this.timer = SIM.match.roundOver;
  }
}
