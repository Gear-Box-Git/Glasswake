import { COLOURS, PLAYERS } from '../src/render/palette';
import { ARENAS } from '../src/sim/arenas';
import { expect, test } from './game';

const glass = PLAYERS.flatMap((p) => p.glass);

test('opens from disk and shows the title', async ({ game }) => {
  expect(await game.coverage(['#ffffff'])).toBeGreaterThan(0.005);
});

test('the menus lead a new player to a match, and choices are remembered', async ({ game }) => {
  const { page } = game;
  const press = async (...keys: string[]) => {
    for (const key of keys) {
      await page.keyboard.press(key);
      await game.advance(0.05);
    }
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('glasswake') ?? '{}'));
  // How to play and back.
  await press('ArrowDown');
  const title = await game.picture();
  await press('Enter');
  expect(await game.picture()).not.toBe(title);
  await press('Escape');
  // Settings, and colour-blind marks on.
  await press('ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'Escape');
  expect((await saved()).marks).toBe(true);
  // Play, then up from Start to the arena and the last rider.
  await press('ArrowUp', 'ArrowUp', 'Enter', 'ArrowUp', 'ArrowRight', 'ArrowUp', 'ArrowRight');
  const chosen = await saved();
  expect(chosen.arena).toBe(ARENAS[1]!.id);
  expect(chosen.picks[3]).not.toBe('rival-apprentice');

  // After a restart, stepping on from the chosen arena shows that it was read back.
  await page.reload();
  await game.advance(0.1);
  await press('Enter', 'ArrowUp', 'ArrowRight');
  expect((await saved()).arena).toBe(ARENAS[2]!.id);
  await press('ArrowLeft', 'ArrowDown', 'Enter');
  await game.advance(2.5);
  const early = await Promise.all(PLAYERS.map((p) => game.coverage(p.glass)));
  await game.advance(1);
  for (const [i, p] of PLAYERS.entries())
    expect(await game.coverage(p.glass), p.name).toBeGreaterThan(early[i]! * 1.05);
  // The match has the chosen arena, whose middle is a solid block, and the marks, which go with
  // two shades of glass instead of three.
  expect(await game.colourAt(800, 450)).toBe(COLOURS.outside);
  expect(await game.coverage(PLAYERS.map((p) => p.glass[1]))).toBe(0);
});

test('a match starts and every rider lays a wall', async ({ game }) => {
  await game.startMatch();
  const before = await Promise.all(PLAYERS.map((p) => game.coverage(p.glass)));
  await game.advance(1);
  for (const [i, p] of PLAYERS.entries())
    expect(await game.coverage(p.glass), p.name).toBeGreaterThan(before[i]! + 0.0005);
});

test('the first press opens the sound and the menus carry on', async ({ game }) => {
  // The sounds are ready by now, so this press starts the sound at once.
  await game.page.keyboard.press('ArrowDown');
  await game.advance(0.1);
  const moved = await game.picture();
  await game.page.keyboard.press('ArrowUp');
  await game.advance(0.1);
  expect(await game.picture()).not.toBe(moved);
});

test('steering changes the ride', async ({ game }) => {
  await game.startMatch(4);
  await game.advance(0.5);
  const straight = await game.picture();
  await game.startMatch(4);
  await game.hold('KeyD', 0.5);
  expect(await game.picture()).not.toBe(straight);
});

test('pausing stops the ride and resuming carries on', async ({ game }) => {
  await game.startMatch();
  await game.advance(1);
  await game.page.keyboard.press('KeyP');
  await game.advance(0.1);
  const paused = await game.picture();
  await game.advance(2);
  expect(await game.picture()).toBe(paused);
  await game.page.keyboard.press('KeyP');
  // The menu is gone, and a short count comes before riding on.
  await game.advance(0.1);
  const before = await game.coverage(glass);
  await game.advance(1.5);
  expect(await game.coverage(glass)).toBeGreaterThan(before);
});

test('losing focus pauses', async ({ game }) => {
  await game.startMatch();
  await game.advance(1);
  await game.page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await game.advance(0.1);
  const paused = await game.picture();
  await game.advance(1);
  expect(await game.picture()).toBe(paused);
});

test('resizing mid-round keeps the walls', async ({ game }) => {
  const eachWall = async () => {
    const shares: number[] = [];
    for (const p of PLAYERS) shares.push(await game.coverage(p.glass));
    return shares;
  };
  await game.startMatch();
  await game.advance(3);
  // Ride on again at once: the count holds everything still, with no menu over the walls.
  await game.page.keyboard.press('KeyP');
  await game.page.keyboard.press('KeyP');
  await game.advance(0.05);
  const before = await eachWall();
  for (const size of [
    { width: 900, height: 900 },
    { width: 1920, height: 700 },
  ]) {
    await game.page.setViewportSize(size);
    await game.advance(0.05);
    // Thinner walls have a larger share of soft edge, which is not counted, so expect some loss.
    for (const [i, share] of (await eachWall()).entries())
      expect(share / before[i]!, PLAYERS[i]!.name).toBeGreaterThan(0.5);
  }
  // Every wall has been painted afresh by now, so the first size must look just as it did.
  await game.page.setViewportSize({ width: 1280, height: 720 });
  await game.advance(0.05);
  expect(await eachWall()).toEqual(before);
});

test('a whole match of rivals plays to a result, then starts again', async ({ game }) => {
  await game.startMatch(0);
  await game.advance(1);
  expect(await game.coverage(glass)).toBeGreaterThan(0.002);
  let last = '';
  let finished = false;
  // The result is the only thing that holds still while nobody has paused.
  for (let i = 0; i < 60 && !finished; i++) {
    await game.advance(5, 12);
    const now = await game.picture();
    finished = now === last;
    last = now;
  }
  expect(finished).toBe(true);
  await game.page.keyboard.press('Enter');
  await game.advance(3);
  expect(await game.picture()).not.toBe(last);
});
