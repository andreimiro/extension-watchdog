import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixtures } from '../test/fixtures/make-fixtures';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4390;
const URL = `http://localhost:${PORT}`;

/**
 * Builds the site from signed fixtures, then starts the preview server itself.
 * Playwright's webServer starts before globalSetup, so a config-level server
 * would race the build on a clean checkout (no dist/ yet); owning the server
 * here guarantees tests only ever run against a build this run produced.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const fixtureDir = await mkdtemp(path.join(tmpdir(), 'site-e2e-'));
  const { publicKeyHex } = await makeFixtures(fixtureDir);
  const build = spawnSync(process.execPath, ['node_modules/astro/astro.js', 'build'], {
    cwd: SITE_DIR,
    encoding: 'utf8',
    env: {
      ...process.env,
      SITE_URL: URL,
      SITE_FIXTURE_DIR: fixtureDir,
      FEED_PUBLIC_KEYS: publicKeyHex,
      SUPPORT_EMAIL: 'support@example.com',
      STORE_LISTING_URL: 'https://chromewebstore.google.com',
    },
  });
  if (build.status !== 0) {
    await rm(fixtureDir, { recursive: true, force: true });
    throw new Error(`Astro build failed:\n${build.stdout}\n${build.stderr}`);
  }

  const server = spawn(
    process.execPath,
    ['node_modules/astro/astro.js', 'preview', '--port', String(PORT)],
    { cwd: SITE_DIR, stdio: 'ignore' },
  );

  const teardown = await waitForServer(server, fixtureDir);
  return teardown;
}

async function waitForServer(
  server: ChildProcess,
  fixtureDir: string,
): Promise<() => Promise<void>> {
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (server.exitCode !== null) {
      await rm(fixtureDir, { recursive: true, force: true });
      throw new Error(`Preview server exited early with code ${server.exitCode}`);
    }
    try {
      const response = await fetch(URL);
      if (response.ok) {
        return async () => {
          server.kill();
          await rm(fixtureDir, { recursive: true, force: true });
        };
      }
    } catch {
      // Not up yet; keep polling until the deadline.
    }
    if (Date.now() > deadline) {
      server.kill();
      await rm(fixtureDir, { recursive: true, force: true });
      throw new Error(`Preview server did not answer on ${URL} within 60s`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
