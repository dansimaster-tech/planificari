import { defineConfig } from 'vitest/config'

// Kept separate from vite.config.ts: our tests are plain Node/TS logic
// tests (no React rendering, no Tailwind), so they don't need the app's
// build plugins — and pulling them in here caused a Plugin<> type clash
// between the project's own Vite version and the Vite version bundled
// inside Vitest's dependencies.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
