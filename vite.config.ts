import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build also works when a desktop shell opens it from disk.
  base: './',
  build: { target: 'es2023' },
  test: { include: ['tests/**/*.test.ts'] },
});
