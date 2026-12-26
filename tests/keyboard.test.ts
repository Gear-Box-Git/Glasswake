import { expect, it } from 'vitest';
import { KEY_LAYOUTS, Keyboard, KeyboardController } from '../src/input/keyboard';

function setup() {
  const target = new EventTarget();
  const keyboard = new Keyboard(target as unknown as Window);
  const player = new KeyboardController(keyboard, () => [KEY_LAYOUTS[0]!]);
  const send = (type: string, code = '') =>
    target.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
  return { keyboard, player, send };
}

it('steers while a key is held, and cancels out when both are', () => {
  const { player, send } = setup();
  send('keydown', 'KeyA');
  expect(player.think().steer).toBe(-1);
  send('keydown', 'KeyD');
  expect(player.think().steer).toBe(0);
});

it('counts a tap that began and ended between two steps, once', () => {
  const { keyboard, player, send } = setup();
  send('keydown', 'KeyW');
  send('keyup', 'KeyW');
  expect(player.think().pinch).toBe(true);
  keyboard.endStep();
  expect(player.think().pinch).toBe(false);
});

it('lets go of everything when the window loses focus', () => {
  const { player, send } = setup();
  send('keydown', 'KeyD');
  send('blur');
  expect(player.think().steer).toBe(0);
});
