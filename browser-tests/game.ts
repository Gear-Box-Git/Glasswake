import { test as base, expect, type Page } from '@playwright/test';

export { expect };

const BUILT_PAGE = new URL('../dist/index.html', import.meta.url).href;

/** Drives the built game on a clock the test controls, so every run plays out the same. */
export class Game {
  constructor(readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.addInitScript(() => {
      let seed = 7;
      Math.random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      // Most PCs run sound at 48000 Hz, but a test machine without a sound card may not.
      window.AudioContext = class extends AudioContext {
        constructor(options?: AudioContextOptions) {
          super({ sampleRate: 48000, ...options });
        }
      };
      let now = 0;
      let waiting: FrameRequestCallback[] = [];
      performance.now = () => now;
      window.requestAnimationFrame = (f) => waiting.push(f);
      Object.assign(window, {
        advance(seconds: number, fps: number) {
          for (let i = Math.round(seconds * fps); i > 0; i--) {
            now += 1000 / fps;
            const due = waiting;
            waiting = [];
            for (const f of due) f(now);
          }
        },
      });
    });
    await this.page.goto(BUILT_PAGE);
    await this.advance(0.1);
  }

  /** Fewer frames a second gets through a long ride sooner. The simulation steps the same. */
  async advance(seconds: number, fps = 60): Promise<void> {
    await this.page.evaluate(
      ([s, f]) => (window as unknown as { advance(s: number, fps: number): void }).advance(s, f),
      [seconds, fps] as const,
    );
  }

  async hold(key: string, seconds: number): Promise<void> {
    await this.page.keyboard.down(key);
    await this.advance(seconds);
    await this.page.keyboard.up(key);
  }

  /** From the title to the moment four cycles start riding. The one place that knows the menus. */
  async startMatch(people = 1): Promise<void> {
    const picks = [0, 1, 2, 3].map((i) => (i < people ? `keys-${i}` : 'rival-apprentice'));
    // Saved as the last setup, so that the menus only need Play and Start.
    await this.page.evaluate(
      (saved) => {
        localStorage.setItem('glasswake', saved);
      },
      JSON.stringify({ riders: 4, picks }),
    );
    await this.page.reload();
    await this.advance(0.1);
    for (const _ of ['Play', 'Start']) {
      await this.page.keyboard.press('Enter');
      await this.advance(0.05);
    }
    await this.advance(2.5);
  }

  /** Everything on screen, for telling whether anything changed. */
  picture(): Promise<string> {
    return this.page.evaluate(() => document.querySelector('canvas')!.toDataURL());
  }

  /** The colour at a point on the 1600 x 900 stage, as #rrggbb. */
  colourAt(x: number, y: number): Promise<string> {
    return this.page.evaluate(
      ([sx, sy]) => {
        const canvas = document.querySelector('canvas')!;
        const { width, height } = canvas;
        const scale = Math.min(width / 1600, height / 900);
        const ctx = new OffscreenCanvas(1, 1).getContext('2d')!;
        const px = Math.round((width - 1600 * scale) / 2 + sx * scale);
        const py = Math.round((height - 900 * scale) / 2 + sy * scale);
        ctx.drawImage(canvas, px, py, 1, 1, 0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return `#${[r, g, b].map((v) => v!.toString(16).padStart(2, '0')).join('')}`;
      },
      [x, y] as const,
    );
  }

  /** How many pixels are exactly one of these colours, as a share of the 1600 x 900 stage. */
  coverage(colours: readonly string[]): Promise<number> {
    return this.page.evaluate((wanted) => {
      const canvas = document.querySelector('canvas')!;
      const { width, height } = canvas;
      // Read a copy: reading the game's own canvas makes the browser log a warning.
      const copy = new OffscreenCanvas(width, height);
      const ctx = copy.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(canvas, 0, 0);
      const { data } = ctx.getImageData(0, 0, width, height);
      const codes = new Set(wanted.map((c) => Number.parseInt(c.slice(1), 16)));
      let n = 0;
      for (let i = 0; i < data.length; i += 4)
        if (codes.has((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!)) n++;
      const scale = Math.min(width / 1600, height / 900);
      return n / (1600 * 900 * scale * scale);
    }, colours);
  }
}

/** A `game` that is open at the title. The test fails if the page logs an error or warning. */
export const test = base.extend<{ game: Game }>({
  game: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
    });
    const game = new Game(page);
    await game.open();
    await use(game);
    expect(problems).toEqual([]);
  },
});
