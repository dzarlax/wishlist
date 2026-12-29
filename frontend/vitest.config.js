import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte({ hot: !process.env.VITEST })],
  resolve: {
    conditions: ['browser'],
  },
  test: {
    environment: 'jsdom',
    // Node 25+ defines its own localStorage global, which hides the jsdom one.
    execArgv: ['--no-experimental-webstorage'],
    globals: true,
    setupFiles: ['./tests/setup.js'],
  },
});
