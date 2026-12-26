import { expect, it } from 'vitest';
import { allChoices, freeChoices, repairPicks } from '../src/app/seats';
import { KEY_LAYOUTS, Keyboard } from '../src/input/keyboard';
import { Round } from '../src/sim/round';
import { field } from './helpers';

const target = new EventTarget();
const keyboard = new Keyboard(target as unknown as Window);
const choices = (picks: string[]) => allChoices(keyboard, KEY_LAYOUTS, picks);
const all = choices([]);
const rival = all.find((c) => !c.device)!.id;

it('starts with one person and rivals', () => {
  expect(repairPicks([], 4, all)).toEqual(['keys-0', rival, rival, rival]);
});

it('never lets two riders share a device', () => {
  const picks = ['keys-0', 'keys-1', rival];
  const free = freeChoices(all, picks, 2).map((c) => c.id);
  expect(free).not.toContain('keys-0');
  expect(free).not.toContain('keys-1');
  expect(free).toContain(rival);
  expect(freeChoices(all, picks, 0).map((c) => c.id)).toContain('keys-0');
  expect(repairPicks(['keys-0', 'keys-0'], 2, all)).toEqual(['keys-0', 'keys-1']);
});

it('gives a person whose controller is gone something free, and leaves the others alone', () => {
  expect(repairPicks(['pad-0', 'keys-0', rival], 3, all)).toEqual(['keys-1', 'keys-0', rival]);
  expect(repairPicks(['keys-2', 'nonsense'], 2, all)).toEqual(['keys-2', rival]);
});

it('gives someone alone on the keyboard both main sets of keys, but not when two share', () => {
  const steer = (picks: string[], code: string) => {
    const seat = choices(picks).find((c) => c.id === 'keys-0')!.seat;
    const send = (type: string) => target.dispatchEvent(Object.assign(new Event(type), { code }));
    send('keydown');
    const input = seat.createController(1).think(new Round(field, 2), 0);
    send('keyup');
    keyboard.endStep();
    return input.steer;
  };
  expect(steer(['keys-0', rival], 'ArrowRight')).toBe(1);
  expect(steer(['keys-0', 'keys-1'], 'ArrowRight')).toBe(0);
  expect(steer(['keys-0', 'keys-1'], 'KeyD')).toBe(1);
});
