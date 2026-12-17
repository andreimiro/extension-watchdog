import { defineConfig, devices } from '@playwright/test';

// Ports around 4321 are squatted by dev/preview servers from other checkouts
// (astro auto-falls-back to 4322+), so the suite owns 4390. The global setup
// builds from fixtures and starts the preview server itself, so tests can only
// ever run against a build this run produced.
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
});
