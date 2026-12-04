import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Three projects: browser code under src/ runs in jsdom; the local API (server/) and scripts/ run in Node; the
// shared model (shared/, imported by both) runs in Node too, where a stray DOM API would fail.
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: ['src/test/setup.ts'],
          // Above the 5 s findBy*/waitFor timeout set in src/test/setup.ts, so a UI that never appears fails with
          // Testing Library's message (what was looked for, the DOM) instead of a bare test timeout. The longest
          // app tests (Studio flows) take about 3 s on a saturated machine.
          testTimeout: 15_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'server',
          environment: 'node',
          include: ['server/**/*.test.mjs', 'scripts/**/*.test.mjs', 'electron/**/*.test.mjs'],
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'shared',
          environment: 'node',
          include: ['shared/**/*.test.{ts,mjs}'],
        },
      },
    ],
  },
});
