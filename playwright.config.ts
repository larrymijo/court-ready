import { defineConfig, devices } from '@playwright/test';

import { basePath, PORT } from './e2e/build';

/**
 * Opens the built web app in a real browser before it is published. Build it first:
 * `npm run build:web`. CI does both (.github/workflows/ci.yml).
 */
export default defineConfig({
  testDir: 'e2e',
  // Jest looks for *.test and *.spec files; these are not for it.
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    ...devices['iPhone 13'],
    // An iPhone's size and touch, in the browser that is installed.
    defaultBrowserType: 'chromium',
    baseURL: `http://localhost:${PORT}${basePath()}/`,
    // Only the offline test wants the cache of a real visit.
    serviceWorkers: 'block',
    actionTimeout: 7_000,
    trace: 'retain-on-failure',
  },
  webServer: { command: 'node e2e/server.mjs', port: PORT, reuseExistingServer: !process.env.CI },
});
