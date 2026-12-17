import { defineConfig, devices } from '@playwright/test';

// Ports around 4321 are squatted by dev/preview servers from other checkouts
// (astro auto-falls-back to 4322+), so the suite owns 4390 and never reuses
// an existing server: it can only test a build this run produced.
const PORT = 4390;
const URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: URL },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: `npx astro preview --port ${PORT}`,
    url: URL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
