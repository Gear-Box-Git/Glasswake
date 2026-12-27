import { expect, type Page, test } from '@playwright/test';
import { ARENAS } from '../src/sim/arenas';
import type { Scenes } from './pictures/scenes';

type SceneWindow = Window & { scenes: Scenes };

const scene = <T>(page: Page, play: (scenes: Scenes) => T): Promise<T> =>
  page.evaluate(`(${play})(window.scenes)`) as Promise<T>;

test.beforeEach(async ({ page }) => {
  await page.goto('http://localhost:5199/browser-tests/pictures/index.html');
  await page.waitForFunction(() => 'scenes' in (window as unknown as SceneWindow));
});

const clean = { hidden: [], ghosts: [] };

test('a shattered wall is gone from the screen and the rest still shows', async ({ page }) => {
  const seen = await scene(page, (s) => {
    s.start(1, 2);
    s.wallAhead(0, 1, 250);
    s.charge(0);
    // Ride well past the hole, since a cycle on top of it would hide what is left there.
    return [...s.straight(0, 0.5), ...s.straight(0, 2, 'brk')];
  });
  expect(seen).toContain('break');
  expect(seen).not.toContain('crash');
  expect(await scene(page, (s) => s.audit())).toEqual(clean);
});

test('a pinch leaves clear floor between two stretches of wall', async ({ page }) => {
  const seen = await scene(page, (s) => {
    s.start(1, 2);
    return [...s.straight(0, 1), ...s.straight(0, 1.4, 'pinch')];
  });
  expect(seen).toEqual(expect.arrayContaining(['pinchStart', 'pinchEnd']));
  expect(await scene(page, (s) => s.gapFilled(0))).toBe(false);
  expect(await scene(page, (s) => s.audit())).toEqual(clean);
  expect((await scene(page, (s) => s.drift())).changed).toBeLessThan(0.0005);
});

const crowds = ARENAS.map((a) => ({ id: a.id, name: a.name, marks: false }));
crowds.push({ ...crowds[0]!, name: `${crowds[0]!.name} with colour-blind marks`, marks: true });

for (const { id, name, marks } of crowds)
  test(`every wall shows in a crowded round with several Breaks on ${name}`, async ({ page }) => {
    await page.evaluate(
      ([arena, marked]) => (window as unknown as SceneWindow).scenes.crowded(arena, marked),
      [id, marks] as const,
    );
    expect(await scene(page, (s) => s.audit())).toEqual(clean);
    expect((await scene(page, (s) => s.drift())).changed).toBeLessThan(0.0005);
    if (marks) expect(await scene(page, (s) => s.unmarked())).toEqual([]);
  });

test('a crowded round draws quickly', async ({ page }) => {
  await scene(page, (s) => {
    s.crowded('workshop-roof');
  });
  const time = await scene(page, (s) => s.frameTime(120));
  test.info().annotations.push({ type: 'frame time', description: JSON.stringify(time) });
  // Test machines draw without a graphics card, so this only catches a frame that got far slower.
  expect(time.typical).toBeLessThan(33);
});
