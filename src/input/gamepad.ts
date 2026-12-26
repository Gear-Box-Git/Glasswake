import { SIM } from '../sim/config';
import { clamp } from '../sim/geometry';
import type { RiderInput } from '../sim/types';
import type { MenuAction } from './menu-action';

/** Button numbers of the web's "standard" layout, named by where they sit, not by their letters. */
const BUTTON = {
  bottom: 0,
  right: 1,
  left: 2,
  top: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  start: 9,
  padUp: 12,
  padDown: 13,
  padLeft: 14,
  padRight: 15,
} as const;

type Ride = 'left' | 'right' | 'pinch' | 'brk';
type Direction = 'up' | 'down' | 'left' | 'right';

/** The left hand pinches and the right hand breaks, whether on bumpers, triggers or face buttons. */
const RIDE: Readonly<Record<Ride, readonly number[]>> = {
  left: [BUTTON.padLeft],
  right: [BUTTON.padRight],
  pinch: [BUTTON.bottom, BUTTON.left, BUTTON.leftBumper, BUTTON.leftTrigger],
  brk: [BUTTON.right, BUTTON.top, BUTTON.rightBumper, BUTTON.rightTrigger],
};
const RIDES = Object.keys(RIDE) as Ride[];

const PRESSES: readonly (readonly [number, MenuAction])[] = [
  [BUTTON.bottom, 'accept'],
  [BUTTON.right, 'back'],
  [BUTTON.start, 'pause'],
];

const DIRECTIONS: readonly { name: Direction; button: number; axis: 0 | 1; sign: 1 | -1 }[] = [
  { name: 'up', button: BUTTON.padUp, axis: 1, sign: -1 },
  { name: 'down', button: BUTTON.padDown, axis: 1, sign: 1 },
  { name: 'left', button: BUTTON.padLeft, axis: 0, sign: -1 },
  { name: 'right', button: BUTTON.padRight, axis: 0, sign: 1 },
];

/** Each pair is where something switches on and where it lets go, so a shaky hand never flickers. */
const TRIGGER = { on: 0.4, off: 0.25 };
const MENU_STICK = { on: 0.6, off: 0.4 };
/** Milliseconds before a held direction repeats in a menu, and between repeats. */
const REPEAT = { first: 400, next: 120 };

/** Stick position to steering: nothing near the middle, then gentle, then full before the rim. */
export function stickToSteer(x: number): number {
  const { deadZone, full, curve } = SIM.stick;
  const push = clamp((Math.abs(x) - deadZone) / (full - deadZone), 0, 1);
  return push === 0 ? 0 : Math.sign(x) * push ** curve;
}

/** One gamepad, from being plugged in to being lost. Plugged in again, it is a new `Pad`. */
export class Pad {
  connected = true;
  /** When it was lost, on the same count as `arrived`. */
  left = Infinity;
  /** A button went down in the latest poll. */
  pressed = false;

  private raw: Gamepad;
  private held: boolean[] = [];
  private readonly down = new Set<Ride>();
  private readonly tapped = new Set<Ride>();
  /** Held since before riding (re)started, so ignored until let go. */
  private readonly muted = new Set<Ride>();
  private listening = true;
  private direction: Direction | null = null;
  private repeatAt = 0;

  constructor(
    raw: Gamepad,
    /** Counts up with every gamepad gained or lost, to tell which came first. */
    readonly arrived: number,
    private readonly mayRumble: () => boolean,
  ) {
    this.raw = raw;
  }

  get index(): number {
    return this.raw.index;
  }

  /** The maker's name for it. Two of the same model share one. */
  get id(): string {
    return this.raw.id;
  }

  /** Read the gamepad's state now and return what it asks of a menu. */
  update(raw: Gamepad, now: number, listening: boolean): MenuAction[] {
    this.raw = raw;
    this.listening = listening;
    const before = this.held;
    this.held = raw.buttons.map((b, i) => this.isHeld(b, i, before[i] ?? false));
    const fresh = (i: number) => this.held[i] === true && !before[i];
    this.pressed = listening && this.held.some((_, i) => fresh(i));

    for (const ride of RIDES) {
      if (!RIDE[ride].some((i) => this.held[i])) {
        this.down.delete(ride);
        this.muted.delete(ride);
      } else if (!this.down.has(ride)) {
        this.down.add(ride);
        this.tapped.add(ride);
      }
    }
    const direction = this.readDirection();
    const turned = direction !== this.direction;
    this.direction = direction;
    if (turned) this.repeatAt = now + REPEAT.first;
    if (!listening) {
      this.hush();
      return [];
    }

    const actions = PRESSES.filter(([i]) => fresh(i)).map(([, action]) => action);
    if (direction && turned) actions.push(direction);
    else if (direction && now >= this.repeatAt) {
      this.repeatAt = now + REPEAT.next;
      actions.push(direction);
    }
    return actions;
  }

  private isHeld(b: GamepadButton, i: number, was: boolean): boolean {
    // Only the standard layout promises a d-pad here. Elsewhere these can be anything.
    if (i >= BUTTON.padUp && this.raw.mapping !== 'standard') return false;
    if (i !== BUTTON.leftTrigger && i !== BUTTON.rightTrigger) return b.pressed;
    return b.value >= (was ? TRIGGER.off : TRIGGER.on);
  }

  private readDirection(): Direction | null {
    const pressed = DIRECTIONS.find((d) => this.held[d.button]);
    if (pressed) return pressed.name;
    const push = (d: (typeof DIRECTIONS)[number]) => (this.raw.axes[d.axis] ?? 0) * d.sign;
    const current = DIRECTIONS.find((d) => d.name === this.direction);
    if (current && push(current) >= MENU_STICK.off) return current.name;
    const most = DIRECTIONS.reduce((a, b) => (push(b) > push(a) ? b : a));
    return push(most) >= MENU_STICK.on ? most.name : null;
  }

  /** What its rider is asking for. A lost gamepad asks for nothing. */
  ride(): RiderInput {
    if (!this.connected || !this.listening) return { steer: 0, pinch: false, brk: false };
    const on = (ride: Ride) =>
      this.tapped.has(ride) || (this.down.has(ride) && !this.muted.has(ride));
    const pad = Number(on('right')) - Number(on('left'));
    return {
      steer: pad || stickToSteer(this.raw.axes[0] ?? 0),
      pinch: on('pinch'),
      brk: on('brk'),
    };
  }

  /** Forget taps. Called once a simulation step has seen them. */
  endStep(): void {
    this.tapped.clear();
  }

  /** Forget taps, and ignore Pinch and Break until they are let go and pressed again. */
  hush(): void {
    this.tapped.clear();
    for (const ride of ['pinch', 'brk'] as const) if (this.down.has(ride)) this.muted.add(ride);
  }

  lose(when: number): void {
    this.connected = false;
    this.pressed = false;
    this.left = when;
  }

  /** `heavy` and `light` are the strengths of the two motors, 0 to 1. */
  shake(heavy: number, light: number, duration: number): void {
    if (!this.connected || !this.mayRumble()) return;
    // Missing in some browsers and on some gamepads, and it may refuse. The ride goes on regardless.
    this.raw.vibrationActuator
      ?.playEffect?.('dual-rumble', { duration, strongMagnitude: heavy, weakMagnitude: light })
      .catch(() => {});
  }
}

export interface PadAction {
  action: MenuAction;
  pad: Pad;
}

/** Every gamepad plugged in. Browsers only show one once a button on it has been pressed. */
export class Gamepads {
  /** Whether crashes and Break shake the gamepad. */
  rumble = true;
  private connected: Pad[] = [];
  private changes = 0;
  private focused = true;

  constructor(
    private readonly read: () => readonly (Gamepad | null)[],
    target: Pick<Window, 'addEventListener'>,
  ) {
    // Gamepads report to pages that do not have focus. Someone may be using another program.
    target.addEventListener('blur', () => {
      this.focused = false;
    });
    target.addEventListener('focus', () => {
      this.focused = true;
    });
  }

  /** The gamepads connected right now. */
  get pads(): readonly Pad[] {
    return this.connected;
  }

  /** Read every gamepad. Called once per frame, with the time in milliseconds. */
  poll(now: number): PadAction[] {
    const raws = this.readAll();
    this.connected = this.connected.filter((pad) => {
      const same = raws.some((r) => r.index === pad.index && r.id === pad.id);
      if (!same) pad.lose(++this.changes);
      return same;
    });
    return raws.flatMap((raw) => {
      let pad = this.connected.find((p) => p.index === raw.index);
      if (!pad) {
        pad = new Pad(raw, ++this.changes, () => this.rumble);
        this.connected.push(pad);
      }
      const from = pad;
      return pad.update(raw, now, this.focused).map((action) => ({ action, pad: from }));
    });
  }

  private readAll(): Gamepad[] {
    try {
      return this.read().filter((r): r is Gamepad => r?.connected === true);
    } catch {
      // A page inside another page may be forbidden from using gamepads.
      return [];
    }
  }

  endStep(): void {
    for (const pad of this.connected) pad.endStep();
  }

  hush(): void {
    for (const pad of this.connected) pad.hush();
  }
}
