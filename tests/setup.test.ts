import { expect, it, vi } from 'vitest';
import { MatchScreen } from '../src/app/match-screen';
import type { AppContext } from '../src/app/screen';
import { SettingsStore } from '../src/app/settings';
import { SetupScreen } from '../src/app/setup-screen';
import { silence } from '../src/audio/sound';
import { Keyboard } from '../src/input/keyboard';
import { bench } from './fake-gamepad';

vi.mock('../src/render/renderer', () => ({ MatchRenderer: class {} }));

function setup() {
  const pads = bench();
  const settings = new SettingsStore(null);
  const go = vi.fn();
  const app = {
    keyboard: new Keyboard(new EventTarget() as unknown as Window),
    gamepads: pads.gamepads,
    sound: silence,
    settings,
    go,
  } as unknown as AppContext;
  return { app, go, settings, plug: (i: number) => pads.plug(i).pad };
}

it('gives a cycle to someone alone who picks up a gamepad', () => {
  const { app, settings, plug } = setup();
  new SetupScreen(app, plug(0));
  expect(settings.value.picks.slice(0, 2)).toEqual(['pad-0', 'rival-apprentice']);
});

it('adds a rider for each gamepad that joins, up to four, and never starts without one', () => {
  const { app, go, settings, plug } = setup();
  const all = [0, 1, 2, 3].map(plug);
  settings.set({ riders: 2, picks: ['keys-0', 'pad-0'] });
  const screen = new SetupScreen(app);
  screen.action('accept', all[1]);
  screen.action('accept', all[2]);
  expect(settings.value.riders).toBe(4);
  expect(settings.value.picks).toEqual(['keys-0', 'pad-0', 'pad-1', 'pad-2']);
  screen.action('accept', all[3]);
  screen.action('pause', all[3]);
  expect(go).not.toHaveBeenCalled();

  // The highlight is still on Start, for whoever already has a cycle.
  screen.action('accept', all[0]);
  expect(settings.value.picks).toEqual(['keys-0', 'pad-0', 'pad-1', 'pad-2']);
  expect(go.mock.calls[0]![0]).toBeInstanceOf(MatchScreen);
});

it('lets someone with only a gamepad hand their cycle to a rival and start', () => {
  const { app, go, settings, plug } = setup();
  const pad = plug(0);
  settings.set({ riders: 2, picks: ['pad-0', 'rival-master'] });
  const screen = new SetupScreen(app, pad);
  screen.action('down', pad);
  screen.action('down', pad);
  screen.action('right', pad);
  expect(settings.value.picks).toEqual(['rival-apprentice', 'rival-master']);
  screen.action('up', pad);
  screen.action('up', pad);
  screen.action('accept', pad);
  expect(settings.value.picks).toEqual(['rival-apprentice', 'rival-master']);
  expect(go.mock.calls[0]![0]).toBeInstanceOf(MatchScreen);
});

it('lets someone rejoin after another player gave their cycle away', () => {
  const { app, go, settings, plug } = setup();
  const [first, second] = [plug(0), plug(1)];
  settings.set({ riders: 2, picks: ['pad-0', 'pad-1'] });
  const screen = new SetupScreen(app, first);
  for (const a of ['up', 'up', 'right', 'down', 'down'] as const) screen.action(a, first);
  expect(settings.value.picks[1]).toMatch(/^rival-/);
  screen.action('accept', second);
  expect(settings.value.picks).toEqual(['pad-0', 'pad-1']);
  expect(go).not.toHaveBeenCalled();
});
