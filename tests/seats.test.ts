import { expect, it } from 'vitest';
import { allChoices, freeChoices, repairPicks } from '../src/app/seats';
import { bindKey, SettingsStore } from '../src/app/settings';
import { KEY_LAYOUTS, Keyboard } from '../src/input/keyboard';
import { Round } from '../src/sim/round';
import { bench } from './fake-gamepad';
import { field } from './helpers';

const target = new EventTarget();
const keyboard = new Keyboard(target as unknown as Window);
const pads = bench();
const settings = new SettingsStore(null);
const app = { keyboard, gamepads: pads.gamepads, settings };
const choices = (picks: string[]) => allChoices(app, picks);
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

it('uses a key changed after the match began', () => {
  const seat = choices(['keys-0', 'keys-1']).find((c) => c.id === 'keys-0')!.seat;
  const rider = seat.createController(1);
  settings.set({ keys: bindKey(KEY_LAYOUTS, 0, 'left', 'KeyF') });
  target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyF' }));
  expect(rider.think(new Round(field, 2), 0).steer).toBe(-1);
});

it('offers each gamepad that is plugged in', () => {
  pads.plug(2);
  const all = choices([]);
  expect(all.find((c) => c.id === 'pad-2')).toMatchObject({ label: 'Controller 3', device: true });
  expect(repairPicks(['pad-2', 'pad-2'], 2, all)[0]).toBe('pad-2');
  pads.unplug(2);
  expect(repairPicks(['pad-2'], 2, choices([]))[0]).toBe('keys-0');
});
