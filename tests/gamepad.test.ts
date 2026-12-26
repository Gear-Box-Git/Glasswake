import { describe, expect, it } from 'vitest';
import { Gamepads, stickToSteer } from '../src/input/gamepad';
import { PadPlayer, returnPads, rumble } from '../src/input/pad-player';
import { bench } from './fake-gamepad';

const BOTTOM = 0;
const RIGHT = 1;
const START = 9;
const DPAD_UP = 12;
const DPAD_LEFT = 14;

describe('steering', () => {
  it('ignores a stick resting off centre and reaches full before the rim', () => {
    expect(stickToSteer(0.1)).toBe(0);
    expect(stickToSteer(-0.1)).toBe(0);
    expect(stickToSteer(0.95)).toBe(1);
    expect(stickToSteer(-0.95)).toBe(-1);
  });

  it('grows without a jump, the same both ways', () => {
    let last = 0;
    for (let x = 0; x <= 1; x += 0.01) {
      const steer = stickToSteer(x);
      expect(steer - last).toBeGreaterThanOrEqual(0);
      expect(steer - last).toBeLessThan(0.03);
      expect(stickToSteer(-x)).toBeCloseTo(-steer);
      last = steer;
    }
  });

  it('takes the d-pad over the stick', () => {
    const { plug, poll } = bench();
    const { fake, pad } = plug(0);
    fake.axes[0] = 0.5;
    poll();
    expect(pad.ride().steer).toBeGreaterThan(0);
    fake.press(DPAD_LEFT);
    poll();
    expect(pad.ride().steer).toBe(-1);
  });
});

describe('Pinch and Break', () => {
  it.each([
    ['pinch', [0, 2, 4, 6]],
    ['brk', [1, 3, 5, 7]],
  ] as const)('%s works from every one of its buttons', (name, buttons) => {
    const { gamepads, plug, poll } = bench();
    const { fake, pad } = plug(0);
    for (const b of buttons) {
      fake.press(b);
      poll();
      expect(pad.ride()).toEqual({ steer: 0, pinch: name === 'pinch', brk: name === 'brk' });
      fake.release(b);
      poll();
      gamepads.endStep();
      expect(pad.ride()[name]).toBe(false);
    }
  });

  it('counts a tap that began and ended between two steps, once', () => {
    const { gamepads, plug, poll } = bench();
    const { fake, pad } = plug(0);
    fake.press(BOTTOM);
    poll();
    fake.release(BOTTOM);
    poll();
    expect(pad.ride().pinch).toBe(true);
    gamepads.endStep();
    expect(pad.ride().pinch).toBe(false);
  });

  it('does not press a trigger twice when it is held near the edge', () => {
    const { gamepads, plug, poll } = bench();
    const { fake, pad } = plug(0);
    const seen = [0.1, 0.45, 0.35, 0.42, 0.2].map((value) => {
      fake.press(6, value);
      poll();
      gamepads.endStep();
      return pad.ride().pinch;
    });
    expect(seen).toEqual([false, true, true, true, false]);
  });

  it('ignores a button held since a pause until it is pressed again', () => {
    const { gamepads, plug, poll } = bench();
    const { fake, pad } = plug(0);
    fake.press(BOTTOM);
    poll();
    gamepads.hush();
    poll();
    expect(pad.ride().pinch).toBe(false);
    fake.release(BOTTOM);
    poll();
    fake.press(BOTTOM);
    poll();
    expect(pad.ride().pinch).toBe(true);
  });
});

describe('menus', () => {
  it('sends each press once, starting with the press that reveals the gamepad', () => {
    const { slots, poll, plug } = bench();
    const { fake, pad } = plug(0);
    fake.press(BOTTOM);
    expect(poll()).toEqual([{ action: 'accept', pad }]);
    expect(poll()).toEqual([]);
    fake.press(RIGHT);
    fake.press(START);
    expect(poll().map((a) => a.action)).toEqual(['back', 'pause']);

    const late = plug(1).fake;
    slots[1] = null;
    poll();
    late.press(BOTTOM);
    slots[1] = late;
    expect(poll().map((a) => [a.action, a.pad.index])).toEqual([['accept', 1]]);
  });

  it('repeats a held direction after a wait', () => {
    const { plug, poll } = bench();
    const { fake } = plug(0);
    fake.press(DPAD_UP);
    expect(poll().map((a) => a.action)).toEqual(['up']);
    expect(poll(300)).toEqual([]);
    expect(poll(110).map((a) => a.action)).toEqual(['up']);
    expect(poll(50)).toEqual([]);
    expect(poll(80).map((a) => a.action)).toEqual(['up']);
  });

  it('moves once for one push of a shaky stick, along its main direction', () => {
    const { plug, poll } = bench();
    const { fake } = plug(0);
    const sent = [0.3, 0.65, 0.55, 0.62, 0.2, 0.7].flatMap((y) => {
      fake.axes = [0.4, y];
      return poll().map((a) => a.action);
    });
    expect(sent).toEqual(['down', 'down']);
  });
});

describe('several gamepads', () => {
  it('keeps four apart', () => {
    const { plug, poll } = bench();
    const all = [0, 1, 2, 3].map((i) => plug(i));
    all.forEach(({ fake }, i) => {
      fake.axes[0] = i % 2 ? 1 : -1;
    });
    all[2]!.fake.press(BOTTOM);
    poll();
    expect(all.map(({ pad }) => pad.ride().steer)).toEqual([-1, 1, -1, 1]);
    expect(all.map(({ pad }) => pad.ride().pinch)).toEqual([false, false, true, false]);
  });

  it('listens to nothing while another window has focus', () => {
    const { target, plug, poll } = bench();
    const { fake, pad } = plug(0);
    target.dispatchEvent(new Event('blur'));
    fake.press(BOTTOM);
    fake.axes[0] = 1;
    expect(poll()).toEqual([]);
    expect(pad.ride()).toEqual({ steer: 0, pinch: false, brk: false });
    target.dispatchEvent(new Event('focus'));
    expect(poll()).toEqual([]);
    expect(pad.ride()).toEqual({ steer: 1, pinch: false, brk: false });
  });

  it('copes with a browser that forbids gamepads', () => {
    const gamepads = new Gamepads(
      () => {
        throw new Error('forbidden');
      },
      new EventTarget() as unknown as Window,
    );
    expect(gamepads.poll(0)).toEqual([]);
  });
});

describe('losing a gamepad', () => {
  it('stops steering, and one plugged in later is its player’s at once', () => {
    const { gamepads, plug, unplug } = bench();
    const { fake, pad } = plug(0);
    fake.axes[0] = 1;
    const player = new PadPlayer(pad);
    unplug(0);
    expect(player.lost).toBe(true);
    expect(player.think().steer).toBe(0);
    const again = plug(2, 'Another model').pad;
    expect(returnPads([player], gamepads.pads)).toEqual([again]);
    expect(player.pad).toBe(again);
  });

  it('takes over a spare that was already plugged in only when it is pressed', () => {
    const { gamepads, plug, unplug, poll } = bench();
    const player = new PadPlayer(plug(0).pad);
    const spare = plug(1);
    unplug(0);
    expect(returnPads([player], gamepads.pads)).toEqual([]);
    spare.fake.press(BOTTOM);
    poll();
    expect(returnPads([player], gamepads.pads)).toEqual([spare.pad]);
  });

  it('never takes a gamepad from another player', () => {
    const { gamepads, plug, unplug, poll } = bench();
    const one = new PadPlayer(plug(0).pad);
    const second = plug(1);
    const two = new PadPlayer(second.pad);
    unplug(0);
    second.fake.press(BOTTOM);
    poll();
    expect(returnPads([one, two], gamepads.pads)).toEqual([]);
  });

  it('gives two lost gamepads back to the right players when the models differ', () => {
    const { gamepads, plug, unplug, poll } = bench();
    const one = new PadPlayer(plug(0, 'A').pad);
    const two = new PadPlayer(plug(1, 'B').pad);
    unplug(0);
    unplug(1);
    const b = plug(0, 'B');
    expect(returnPads([one, two], gamepads.pads)).toEqual([]);
    b.fake.press(BOTTOM);
    poll();
    returnPads([one, two], gamepads.pads);
    expect(two.pad).toBe(b.pad);
    const a = plug(1, 'A');
    returnPads([one, two], gamepads.pads);
    expect(one.pad).toBe(a.pad);
  });
});

describe('rumble', () => {
  it('shakes only the rider it happened to, and only when switched on', () => {
    const { gamepads, plug } = bench();
    const a = plug(0);
    const b = plug(1);
    const players = [undefined, new PadPlayer(a.pad), new PadPlayer(b.pad)];
    const crash = { type: 'crash', rider: 2, x: 0, y: 0, cause: { kind: 'edge' } } as const;
    rumble([crash, { ...crash, rider: 0 }], players);
    expect([a.fake.shakes.length, b.fake.shakes.length]).toEqual([0, 1]);
    gamepads.rumble = false;
    rumble([crash], players);
    expect(b.fake.shakes.length).toBe(1);
  });

  it('survives gamepads that cannot shake', () => {
    const { plug } = bench();
    const { fake, pad } = plug(0);
    Object.assign(fake, { vibrationActuator: null });
    expect(() => pad.shake(1, 1, 100)).not.toThrow();
  });
});
