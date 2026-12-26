import { RIVALS } from '../sim/config';
import type { Controller } from './controller';
import { Rival } from './rival';

export interface RivalLevel {
  id: keyof typeof RIVALS;
  name: string;
  /** One line for the menu. */
  about: string;
  createController(seed: number): Controller;
}

const level = (id: RivalLevel['id'], name: string, about: string): RivalLevel => ({
  id,
  name,
  about,
  createController: (seed) => new Rival(seed, RIVALS[id]),
});

/** Every difficulty level, easiest first. */
export const RIVAL_LEVELS: readonly RivalLevel[] = [
  level('apprentice', 'Apprentice', 'Keeps its distance and never picks a fight'),
  level('glazier', 'Glazier', 'Rides beside walls for speed and hunts in short bursts'),
  level('master', 'Master', 'Reads the whole floor and boxes you in'),
];

/** What someone new to the game meets. */
export const DEFAULT_LEVEL = RIVAL_LEVELS[0]!;
