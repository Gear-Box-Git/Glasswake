import type { Round } from '../sim/round';
import type { RiderInput } from '../sim/types';

/**
 * Anything that can ride a cycle. Called once per simulation step while a round is being ridden.
 * It may read the round freely but must not change it.
 */
export interface Controller {
  think(round: Round, riderId: number): RiderInput;
}
