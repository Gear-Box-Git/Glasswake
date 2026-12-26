import { afterEach, expect, test, vi } from 'vitest';
import { fullScreenKey } from '../src/app/full-screen';

afterEach(() => vi.unstubAllGlobals());

test('F11 and Alt+Enter switch full screen, and nothing else does', () => {
  const requestFullscreen = vi.fn(async () => {});
  const exitFullscreen = vi.fn(async () => {});
  const page = { fullscreenElement: null as unknown, documentElement: { requestFullscreen } };
  vi.stubGlobal('document', { ...page, exitFullscreen });
  const press = (code: string, altKey = false, repeat = false) =>
    fullScreenKey({ code, altKey, repeat });

  expect(press('Enter')).toBe(false);
  expect(press('KeyA', true)).toBe(false);
  expect(requestFullscreen).not.toHaveBeenCalled();
  expect(press('F11')).toBe(true);
  expect(press('Enter', true)).toBe(true);
  expect(requestFullscreen).toHaveBeenCalledTimes(2);
  expect(press('F11', false, true)).toBe(true);
  expect(requestFullscreen).toHaveBeenCalledTimes(2);

  vi.stubGlobal('document', { ...page, fullscreenElement: {}, exitFullscreen });
  press('F11');
  expect(exitFullscreen).toHaveBeenCalledTimes(1);
});
