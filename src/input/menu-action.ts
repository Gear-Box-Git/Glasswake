/** What a menu understands. Keyboard, mouse and gamepads all turn into these. */
export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'pause';

const KEYS: Readonly<Record<string, MenuAction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
  Enter: 'accept',
  NumpadEnter: 'accept',
  Space: 'accept',
  Escape: 'back',
  Backspace: 'back',
};

/** The menu action for a key. Only directions repeat while a key is held. */
export function keyAction(code: string, repeat = false): MenuAction | null {
  const action = KEYS[code] ?? null;
  return repeat && (action === 'accept' || action === 'back') ? null : action;
}
