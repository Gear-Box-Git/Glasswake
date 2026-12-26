import { canDraw } from '../render/lettering';
import type { KeyLayout } from './keyboard';

const NAMES: Readonly<Record<string, string>> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -',
  NumpadMultiply: 'Num x',
  NumpadDivide: 'Num /',
  NumpadDecimal: 'Num .',
  NumpadEnter: 'Num Ent',
  Backspace: 'Bksp',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Insert: 'Ins',
  Delete: 'Del',
  ShiftLeft: 'L Shift',
  ShiftRight: 'R Shift',
};

let printed: ReadonlyMap<string, string> = new Map();

/** Ask the browser what is printed on this keyboard, so an AZERTY player sees Q and not A. */
export async function loadKeyNames(): Promise<void> {
  const { keyboard } = navigator as Navigator & {
    keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> };
  };
  try {
    printed = (await keyboard?.getLayoutMap?.()) ?? printed;
  } catch {
    // The plain names still work.
  }
}

/** A short name for a key, using only characters the lettering has. */
export function keyName(code: string): string {
  const local = code.startsWith('Numpad') ? undefined : printed.get(code);
  const letter = local?.toUpperCase().trim();
  if (letter?.length === 1 && canDraw(letter)) return letter;
  return (
    NAMES[code] ??
    code
      .replace(/^(Key|Digit)/, '')
      .replace(/^Numpad/, 'Num ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
  );
}

/** One set of keys in the order left, right, pinch, break. */
export function layoutName(l: KeyLayout): string {
  const names = [l.left, l.right, l.pinch, l.brk].map(keyName);
  const pad = names.every((n) => n.startsWith('Num '));
  return pad ? `Num ${names.map((n) => n.slice(4)).join(' ')}` : names.join(' ');
}
