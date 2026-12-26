import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Browsers refuse module scripts in a page opened from disk, so ship one classic script instead. */
const openFromDisk: Plugin = {
  name: 'open-from-disk',
  apply: 'build',
  enforce: 'post',
  transformIndexHtml: (html) =>
    html.replace('type="module" crossorigin', 'defer').replaceAll(' crossorigin', ''),
};

export default defineConfig({
  base: './',
  plugins: [openFromDisk],
  build: { target: 'es2023', rolldownOptions: { output: { format: 'iife' } } },
  test: { include: ['tests/**/*.test.ts'] },
});
