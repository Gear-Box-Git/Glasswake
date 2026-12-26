import { BasicBot } from '../ai/basic-bot';
import type { Controller } from '../ai/controller';
import { layoutName } from '../input/key-names';
import { type Keyboard, KeyboardController, type KeyLayout } from '../input/keyboard';

/** Who rides one cycle. Any mix of keyboards, gamepads and rivals is a list of these. */
export interface Seat {
  human: boolean;
  /** Called at the start of every match. `seed` differs for each seat and match. */
  createController(seed: number): Controller;
}

/** One thing a rider can be set to in the setup menu. Its `id` is saved between sessions. */
export interface Choice {
  id: string;
  label: string;
  /** Something a person holds, so only one rider can have it. Rivals are not. */
  device: boolean;
  seat: Seat;
}

const RIVALS: readonly Choice[] = [
  {
    id: 'rival-basic',
    label: 'Rival',
    device: false,
    seat: { human: false, createController: (seed) => new BasicBot(seed) },
  },
];
const DEFAULT_RIVAL = RIVALS[0]!.id;

const keysId = (set: number) => `keys-${set}`;

/** Someone alone on the first two sets of keys can use both, whichever hand they prefer. */
function setsFor(set: number, picks: readonly string[]): number[] {
  const other = 1 - set;
  return set < 2 && !picks.includes(keysId(other)) ? [set, other] : [set];
}

/** Everything a rider could be. `picks` are the riders' current choices. */
export function allChoices(
  keyboard: Keyboard,
  keys: readonly KeyLayout[],
  picks: readonly string[],
): Choice[] {
  const people = keys.map((_, set): Choice => {
    const layouts = setsFor(set, picks).map((i) => keys[i]!);
    return {
      id: keysId(set),
      label: layouts.map(layoutName).join(' or '),
      device: true,
      seat: { human: true, createController: () => new KeyboardController(keyboard, layouts) },
    };
  });
  return [...people, ...RIVALS];
}

type Option = Pick<Choice, 'id' | 'device'>;

/** What rider `slot` may switch to: anything but a device another rider holds. */
export const freeChoices = <T extends Option>(
  all: readonly T[],
  picks: readonly string[],
  slot: number,
): T[] => all.filter((c) => !c.device || picks.every((p, i) => i === slot || p !== c.id));

/**
 * Turn saved picks into one valid pick for each rider. A device that is gone or already taken is
 * swapped for a free one if that rider was a person, so nobody is quietly replaced by a rival.
 */
export function repairPicks(
  saved: readonly string[],
  riders: number,
  all: readonly Option[],
): string[] {
  const wanted = saved.length ? saved : [keysId(0)];
  const picks: string[] = new Array(riders).fill('');
  const free = (slot: number) => freeChoices(all, picks, slot);
  // Riders whose pick still works keep it. Only then do the others take what is left.
  for (let i = 0; i < riders; i++) picks[i] = free(i).find((c) => c.id === wanted[i])?.id ?? '';
  for (let i = 0; i < riders; i++) {
    if (picks[i]) continue;
    const person = /^(keys|pad)-/.test(wanted[i] ?? '');
    picks[i] = (person && free(i).find((c) => c.device)?.id) || DEFAULT_RIVAL;
  }
  return picks;
}
