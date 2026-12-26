import { Gamepads, type Pad } from '../src/input/gamepad';

/** A made-up gamepad. Tests change its fields as a person would move its sticks and buttons. */
export class FakeGamepad {
  connected = true;
  mapping = 'standard';
  axes = [0, 0, 0, 0];
  buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  shakes: GamepadEffectParameters[] = [];
  vibrationActuator = {
    playEffect: (_type: string, params: GamepadEffectParameters) => {
      this.shakes.push(params);
      return Promise.resolve('complete');
    },
  };

  constructor(
    public index: number,
    public id = 'Fake',
  ) {}

  press(button: number, value = 1): void {
    this.buttons[button] = { pressed: value > 0, touched: value > 0, value };
  }

  release(button: number): void {
    this.press(button, 0);
  }
}

/** The four places a browser has for gamepads, and a clock that moves one frame per poll. */
export function bench() {
  const slots: (FakeGamepad | null)[] = [null, null, null, null];
  const target = new EventTarget();
  const gamepads = new Gamepads(
    () => slots as unknown as (Gamepad | null)[],
    target as unknown as Window,
  );
  let now = 0;
  const poll = (ms = 16) => {
    now += ms;
    return gamepads.poll(now);
  };
  const plug = (index: number, id?: string): { fake: FakeGamepad; pad: Pad } => {
    const fake = new FakeGamepad(index, id);
    slots[index] = fake;
    poll();
    return { fake, pad: gamepads.pads.find((p) => p.index === index)! };
  };
  const unplug = (index: number) => {
    slots[index] = null;
    poll();
  };
  return { slots, target, gamepads, poll, plug, unplug };
}
