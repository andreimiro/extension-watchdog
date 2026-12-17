import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixtures } from '../test/fixtures/make-fixtures';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Builds the site from signed fixtures once, before `astro preview` serves it. */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const fixtureDir = await mkdtemp(path.join(tmpdir(), 'site-e2e-'));
  const { publicKeyHex } = await makeFixtures(fixtureDir);
  const result = spawnSync(process.execPath, ['node_modules/astro/astro.js', 'build'], {
    cwd: SITE_DIR,
    encoding: 'utf8',
    env: {
      ...process.env,
      SITE_URL: 'http://localhost:4390',
      SITE_FIXTURE_DIR: fixtureDir,
      FEED_PUBLIC_KEYS: publicKeyHex,
      SUPPORT_EMAIL: 'support@example.com',
      STORE_LISTING_URL: 'https://chromewebstore.google.com',
    },
  });
  if (result.status !== 0) {
    throw new Error(`Astro build failed:\n${result.stdout}\n${result.stderr}`);
  }
  return async () => {
    await rm(fixtureDir, { recursive: true, force: true });
  };
}
