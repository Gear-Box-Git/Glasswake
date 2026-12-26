import { expect, it } from 'vitest';
import {
  bindKey,
  canBind,
  DEFAULTS,
  KEY_ROLES,
  readSettings,
  SettingsStore,
} from '../src/app/settings';
import { KEY_LAYOUTS } from '../src/input/keyboard';

function storage(saved: string | null = null) {
  let value = saved;
  return {
    getItem: () => value,
    setItem: (_: string, v: string) => {
      value = v;
    },
  };
}

it('remembers changes for the next session', () => {
  const place = storage();
  new SettingsStore(place).set({ music: 0.2, marks: true, riders: 3, picks: ['keys-1'] });
  const next = new SettingsStore(place).value;
  expect(next).toEqual({ ...DEFAULTS, music: 0.2, marks: true, riders: 3, picks: ['keys-1'] });
});

it('stores only what was chosen, so the rest follows its default', () => {
  const place = storage();
  new SettingsStore(place).set({ muted: true });
  expect(new SettingsStore(place, { ...DEFAULTS, reducedMotion: true }).value.reducedMotion).toBe(
    true,
  );
});

it('still works when nothing can be stored or read', () => {
  const forbid = () => {
    throw new Error('no');
  };
  const store = new SettingsStore({ getItem: forbid, setItem: forbid });
  store.set({ muted: true });
  expect(store.value.muted).toBe(true);
  expect(new SettingsStore(storage('{broken')).value).toEqual(DEFAULTS);
});

it('keeps the good parts of damaged settings', () => {
  const read = readSettings({ effects: 7, music: 0.1, muted: 'yes', riders: 9, picks: [1, 'a'] });
  expect(read).toEqual({ ...DEFAULTS, music: 0.1, picks: ['a'] });
  expect(readSettings({ keys: [null, null, null, null] }).keys).toBe(KEY_LAYOUTS);
  expect(readSettings({ keys: KEY_LAYOUTS.map(() => KEY_LAYOUTS[0]) }).keys).toBe(KEY_LAYOUTS);
});

it('swaps two keys, so that no key ever has two jobs', () => {
  const keys = bindKey(KEY_LAYOUTS, 0, 'left', 'ArrowUp');
  expect(keys[0]!.left).toBe('ArrowUp');
  expect(keys[1]!.pinch).toBe('KeyA');
  const codes = keys.flatMap((l) => KEY_ROLES.map((r) => l[r]));
  expect(new Set(codes).size).toBe(16);
  expect(bindKey(keys, 0, 'left', 'ArrowUp')).toEqual(keys);
});

it('refuses keys that pause or belong to the system', () => {
  for (const code of ['Escape', 'KeyP', 'F11', 'AltLeft', 'ControlRight', 'MetaLeft', ''])
    expect(canBind(code)).toBe(false);
  for (const code of ['KeyF', 'Space', 'Numpad4', 'ShiftLeft']) expect(canBind(code)).toBe(true);
});
