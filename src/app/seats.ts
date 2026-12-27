import type { Controller } from '../ai/controller';
import { DEFAULT_LEVEL, RIVAL_LEVELS } from '../ai/levels';
import type { Pad } from '../input/gamepad';
import { layoutName } from '../input/key-names';
import { KeyboardController } from '../input/keyboard';
import { PadPlayer } from '../input/pad-player';
import type { AppContext } from './screen';

/** Who rides one cycle. Any mix of keyboards, gamepads and rivals is a list of these. */
export interface Seat {
  human: boolean;
  /** Set when a person rides with a gamepad. */
  pad?: PadPlayer;
  /** Called at the start of every match. `seed` differs for each seat and match. */
  createController(seed: number): Controller;
}

/** A person on a gamepad. Keep the seat for a rematch: it remembers a replaced gamepad. */
export function padSeat(pad: Pad): Seat {
  const player = new PadPlayer(pad);
  return { human: true, pad: player, createController: () => player };
}

/** One thing a rider can be set to in the setup menu. Its `id` is saved between sessions. */
export interface Choice {
  id: string;
  label: string;
  /** Something a person holds, so only one rider can have it. Rivals are not. */
  device: boolean;
  /** One line for the menu on what to expect. */
  about: string;
  seat: Seat;
}

const RIVALS = RIVAL_LEVELS.map(({ id, name, about, createController }): Choice => {
  return {
    id: `rival-${id}`,
    label: name,
    device: false,
    about,
    seat: { human: false, createController },
  };
});
const DEFAULT_RIVAL = `rival-${DEFAULT_LEVEL.id}`;

const keysId = (set: number) => `keys-${set}`;
export const padId = (pad: Pad) => `pad-${pad.index}`;

/** Someone alone on the first two sets of keys can use both, whichever hand they prefer. */
function setsFor(set: number, picks: readonly string[]): number[] {
  const other = 1 - set;
  return set < 2 && !picks.includes(keysId(other)) ? [set, other] : [set];
}

/** Everything a rider could be. `picks` are the riders' current choices. */
export function allChoices(
  app: Pick<AppContext, 'keyboard' | 'gamepads' | 'settings'>,
  picks: readonly string[],
): Choice[] {
  const { keyboard, gamepads, settings } = app;
  const people = settings.value.keys.map((_, set): Choice => {
    const sets = setsFor(set, picks);
    const layouts = () => sets.map((i) => settings.value.keys[i]!);
    const keys = layouts().map(layoutName).join(' or ');
    return {
      id: keysId(set),
      label: keys.length <= 26 ? keys : `Key set ${sets.map((i) => i + 1).join(' or ')}`,
      device: true,
      about: 'Keys are left, right, pinch, break',
      seat: { human: true, createController: () => new KeyboardController(keyboard, layouts) },
    };
  });
  const pads = gamepads.pads.map((pad): Choice => {
    return {
      id: padId(pad),
      label: `Controller ${pad.index + 1}`,
      device: true,
      about: 'Stick steers. Left hand pinches, right hand breaks',
      seat: padSeat(pad),
    };
  });
  return [...people, ...pads, ...RIVALS];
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
