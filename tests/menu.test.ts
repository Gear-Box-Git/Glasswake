import { expect, it } from 'vitest';
import { Menu } from '../src/app/menu';
import { silence } from '../src/audio/sound';
import { keyName, layoutName } from '../src/input/key-names';
import { KEY_LAYOUTS } from '../src/input/keyboard';
import { keyAction } from '../src/input/menu-action';
import { canDraw } from '../src/render/lettering';

function setup() {
  const log: string[] = [];
  const menu = new Menu(
    () => [
      { label: 'Play', choose: () => log.push('play') },
      { label: 'Level', change: (by) => log.push(`level ${by}`) },
      { label: 'Back', choose: () => log.push('back') },
    ],
    silence,
  );
  return { menu, log };
}

it('moves round the rows, chooses and changes', () => {
  const { menu, log } = setup();
  menu.action('accept');
  menu.action('left');
  menu.action('up');
  expect(menu.selected).toBe(2);
  menu.action('down');
  menu.action('down');
  menu.action('left');
  menu.action('right');
  menu.action('accept');
  expect(log).toEqual(['play', 'level -1', 'level 1', 'level 1']);
});

it('repeats held directions but never accept or back', () => {
  expect(keyAction('ArrowDown', true)).toBe('down');
  expect(keyAction('Enter', true)).toBeNull();
  expect(keyAction('Escape', true)).toBeNull();
  expect(keyAction('KeyX')).toBeNull();
});

it('names every key with characters that can be drawn', () => {
  expect(KEY_LAYOUTS.map(layoutName)).toEqual(['A D W S', '← → ↑ ↓', 'J L I K', 'Num 4 6 8 5']);
  for (const code of ['Semicolon', 'Backslash', 'ShiftRight', 'PageDown', 'NumpadAdd', 'Digit7'])
    expect(canDraw(keyName(code)), code).toBe(true);
});
