import { beforeEach, expect, it, vi } from 'vitest';
import { BasicBot } from '../src/ai/basic-bot';
import { MatchScreen } from '../src/app/match-screen';
import type { AppContext, Screen } from '../src/app/screen';
import { padSeat, type Seat } from '../src/app/seats';
import { SettingsStore } from '../src/app/settings';
import { silence } from '../src/audio/sound';
import { Keyboard } from '../src/input/keyboard';
import { drawText } from '../src/render/lettering';
import { SIM } from '../src/sim/config';
import { bench } from './fake-gamepad';
import { field } from './helpers';

vi.mock('../src/render/renderer', () => ({
  MatchRenderer: class {
    handle() {}
    draw() {}
  },
}));
vi.mock('../src/render/cycle', () => ({ drawCycle() {} }));
vi.mock('../src/render/hud', () => ({ drawPanel() {} }));
vi.mock('../src/render/lettering', async (original) => ({
  ...(await original<object>()),
  drawText: vi.fn(),
}));

const rivalSeat: Seat = { human: false, createController: (seed) => new BasicBot(seed) };

beforeEach(() => vi.mocked(drawText).mockClear());

/** Takes any drawing call and does nothing. */
const ctx = new Proxy({}, { get: () => () => {}, set: () => true });

/** A person on gamepad 0 against a rival, or against a person on gamepad 1, past the countdown and riding. */
function ride(two = false, rivals = 1) {
  const b = bench();
  const go = vi.fn();
  const { fake, pad } = b.plug(0);
  const second = two ? b.plug(1) : undefined;
  const app: AppContext = {
    stage: {
      ctx,
      beginMenu: () => ({ width: 1600, height: 900 }),
    } as unknown as AppContext['stage'],
    keyboard: new Keyboard(new EventTarget() as unknown as Window),
    gamepads: b.gamepads,
    sound: silence,
    settings: new SettingsStore(null),
    go,
  };
  const screen = new MatchScreen(app, {
    arena: field,
    seats: [
      second ? padSeat(second.pad) : rivalSeat,
      padSeat(pad),
      ...new Array<Seat>(rivals - 1).fill(rivalSeat),
    ],
  });
  const match = screen.liveMatch!;
  /** What `main.ts` does each frame. */
  const frames = (n: number) => {
    for (let i = 0; i < n; i++) {
      for (const { action, pad } of b.poll()) (screen as Screen).action?.(action, pad);
      screen.frame(1 / 60);
    }
  };
  frames(Math.ceil(SIM.match.countdown * 60) + 5);
  const time = () => match.round.time;
  const said = () => {
    vi.mocked(drawText).mockClear();
    frames(1);
    return vi
      .mocked(drawText)
      .mock.calls.map((c) => c[1])
      .join(' ');
  };
  return { ...b, go, fake, other: second?.fake, screen, match, frames, time, said };
}

const SETTLE_FRAMES = 60;
/** Past the short count after a pause. */
const RESUME_FRAMES = Math.ceil(SIM.match.resume * 60) + 5;
const REJOIN_FRAMES = Math.ceil(SIM.match.rejoin * 60) + 2;

it('stops the match, names the rider, and carries on after a count', () => {
  const { slots, screen, frames, time, said, plug } = ride();
  expect(time()).toBeGreaterThan(0);
  slots[0] = null;
  expect(said()).toContain('Yellow: controller lost');
  const stopped = time();
  frames(200);
  expect(time()).toBe(stopped);
  expect(screen.paused).toBe(true);

  plug(0);
  expect(said()).toContain('Riding on in 3');
  expect(time()).toBe(stopped);
  expect(screen.paused).toBe(true);
  frames(REJOIN_FRAMES);
  expect(time()).toBeGreaterThan(stopped);
  expect(screen.paused).toBe(false);
});

it('stops again if it is lost during the count', () => {
  const { slots, frames, time, said, plug } = ride();
  slots[0] = null;
  frames(1);
  const stopped = time();
  plug(0);
  frames(10);
  slots[0] = null;
  expect(said()).toContain('controller lost');
  frames(REJOIN_FRAMES);
  expect(time()).toBe(stopped);
});

it('rides on without it when asked, and does not stop again for the same loss', () => {
  const { slots, screen, frames, time } = ride();
  slots[0] = null;
  frames(1);
  const stopped = time();
  // Too soon to be an answer.
  screen.key('KeyP');
  frames(RESUME_FRAMES);
  expect(time()).toBe(stopped);
  frames(SETTLE_FRAMES);
  screen.key('KeyP');
  frames(RESUME_FRAMES);
  expect(time()).toBeGreaterThan(stopped);
});

it('stays paused if it was paused before the gamepad was lost', () => {
  const { slots, screen, frames, time, plug } = ride();
  screen.key('KeyP');
  const stopped = time();
  slots[0] = null;
  frames(5);
  plug(0);
  frames(REJOIN_FRAMES);
  expect(time()).toBe(stopped);
  screen.key('KeyP');
  frames(RESUME_FRAMES);
  expect(time()).toBeGreaterThan(stopped);
});

it('gives a spare to the waiting player without its press also pausing or pinching', () => {
  const { slots, frames, match, said, plug } = ride();
  const spare = plug(1).fake;
  frames(1);
  slots[0] = null;
  frames(1);
  spare.press(9);
  spare.press(0);
  expect(said()).toContain('Riding on in 3');
  const rider = match.round.riders[1]!;
  frames(REJOIN_FRAMES);
  expect(rider.pinchLeft).toBe(0);
  spare.release(0);
  frames(1);
  spare.press(0);
  frames(1);
  expect(rider.pinchLeft).toBeGreaterThan(0);
});

it('pauses and rides on with Start, without pinching on the way out', () => {
  const { fake, frames, time, match } = ride();
  fake.press(9);
  frames(1);
  const stopped = time();
  fake.release(9);
  frames(SETTLE_FRAMES);
  expect(time()).toBe(stopped);
  fake.press(0);
  fake.press(9);
  frames(RESUME_FRAMES);
  expect(time()).toBeGreaterThan(stopped);
  expect(match.round.riders[1]!.pinchLeft).toBe(0);
});

it('does not take Break for riding on just after someone else paused', () => {
  const { fake, frames, plug, time } = ride();
  const other = plug(1).fake;
  fake.press(9);
  frames(1);
  const stopped = time();
  other.press(1);
  frames(RESUME_FRAMES);
  expect(time()).toBe(stopped);
  other.release(1);
  frames(SETTLE_FRAMES);
  other.press(1);
  frames(RESUME_FRAMES);
  expect(time()).toBeGreaterThan(stopped);
});

it('does not take Pinch for a rematch as the match ends, however often it is pressed', () => {
  const { go, fake, frames, match } = ride();
  match.scores[0] = match.target - 1;
  match.round.riders[1]!.x = 0;
  frames(1);
  expect(match.phase).toBe('matchOver');
  for (let i = 0; i < 15; i++) {
    fake.press(0);
    frames(5);
    fake.release(0);
    frames(5);
  }
  expect(go).not.toHaveBeenCalled();
  frames(SETTLE_FRAMES);
  fake.press(0);
  frames(1);
  expect(go).toHaveBeenCalledTimes(1);
});

it('speeds up a round left to rivals, but not for a press meant for the ride', () => {
  const { fake, frames, match, time } = ride(false, 2);
  match.round.riders[1]!.x = 0;
  frames(1);
  expect(match.phase).toBe('riding');
  const passed = () => {
    const before = time();
    frames(6);
    return time() - before;
  };
  fake.press(0);
  expect(passed()).toBeCloseTo(0.1, 1);
  fake.release(0);
  frames(SETTLE_FRAMES);
  fake.press(0);
  expect(passed()).toBeGreaterThan(0.4);
});

it.each([0, 5])('leaves nobody behind when Start comes %i frames after a loss', (late) => {
  const { slots, frames, time, said, other } = ride(true);
  slots[0] = null;
  frames(late);
  const stopped = time();
  other!.press(9);
  frames(5);
  expect(time()).toBe(stopped);
  expect(said()).toContain('controller lost');
  other!.release(9);
  frames(SETTLE_FRAMES);
  other!.press(9);
  frames(RESUME_FRAMES);
  expect(time()).toBeGreaterThan(stopped);
});

it('waits for an answer if everyone went to another window to fix a controller', () => {
  const { slots, screen, frames, time, said, plug } = ride();
  slots[0] = null;
  frames(1);
  const stopped = time();
  screen.blur();
  plug(0);
  expect(said()).toContain('Paused');
  frames(REJOIN_FRAMES);
  expect(time()).toBe(stopped);
});

it('shows the results menu to others while someone still holds their stick over', () => {
  const { go, fake, screen, frames, match } = ride();
  match.scores[0] = match.target - 1;
  match.round.riders[1]!.x = 0;
  fake.axes[0] = 1;
  frames(150);
  expect(go).not.toHaveBeenCalled();
  screen.action('accept');
  expect(go).toHaveBeenCalledTimes(1);
});
