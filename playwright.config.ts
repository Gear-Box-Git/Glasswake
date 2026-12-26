import { defineConfig } from '@playwright/test';

/** `npm run test:browser` builds first: the game tests open `dist/index.html` from disk. */
export default defineConfig({
  testDir: 'browser-tests',
  outputDir: 'test-results',
  fullyParallel: true,
  // Test machines draw without a graphics card, and some are slow.
  timeout: 90_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { viewport: { width: 1280, height: 720 }, screenshot: 'only-on-failure' },
  webServer: {
    command: 'npx vite --port 5199 --strictPort --bypass-lock',
    url: 'http://localhost:5199/browser-tests/pictures/index.html',
  },
});
