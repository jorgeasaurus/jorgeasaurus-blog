import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    // The site is dark unless the reader's system asks for light; Playwright
    // emulates light by default, so the suite reads the dark interface unless
    // a test asks for light (tests/light-scheme.spec.ts).
    colorScheme: 'dark',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    timeout: 120_000,
  },
})
