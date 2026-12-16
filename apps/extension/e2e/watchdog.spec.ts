import { test, expect, chromium, type BrowserContext } from '@playwright/test';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { generateKeyPair, type Feed } from '@watchdog/core';
import { makeFixtureExtension, serveBrokenFeed, serveFeed, type FeedServer } from './helpers';

const run = promisify(execFile);

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

type Built = { dir: string; cleanup(): Promise<void> };

async function buildExtension(feedUrl: string, publicKeyHex: string): Promise<Built> {
  const env = {
    ...process.env,
    WXT_FEED_BASE_URL: feedUrl,
    WXT_FEED_PUBLIC_KEYS: publicKeyHex,
    WXT_SUPPORT_EMAIL: 'support@watchdog.example',
  };
  // Windows cannot spawn a .cmd shim without a shell, so run the CLI's JS entry with node.
  const wxt = resolve(ROOT, 'node_modules', 'wxt', 'bin', 'wxt.mjs');
  await run(process.execPath, [wxt, 'build'], { cwd: ROOT, env });
  // Copy the build out so a later build cannot change what this test launched.
  const outDir = await mkdtemp(join(tmpdir(), 'watchdog-build-'));
  const dir = join(outDir, 'chrome-mv3');
  await cp(join(ROOT, '.output', 'chrome-mv3'), dir, { recursive: true });
  return {
    dir,
    cleanup: () => rm(outDir, { recursive: true, force: true }),
  };
}

async function launch(extensionPath: string, fixturePath: string): Promise<{ context: BrowserContext; userDir: string }> {
  const userDir = await mkdtemp(join(tmpdir(), 'watchdog-profile-'));
  const context = await chromium.launchPersistentContext(userDir, {
    channel: 'chromium',
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath},${fixturePath}`,
      `--load-extension=${extensionPath},${fixturePath}`,
    ],
  });
  return { context, userDir };
}

async function watchdogId(context: BrowserContext): Promise<string> {
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  return new URL(worker.url()).host;
}

const TAB_TIDY_ID = 'aaaabbbbccccddddeeeeffffgggghhhh';

function feedWithOwnerChange(extensionId: string): Feed {
  return {
    schemaVersion: 1,
    generatedAt: '2026-12-16T03:00:00.000Z',
    entries: [
      {
        id: extensionId as Feed['entries'][number]['id'],
        name: 'Fixture Tab Tidy',
        latest: {
          capturedAt: '2026-12-16T02:00:00.000Z',
          version: '1.0.0',
          publisher: { name: 'New Owner LLC', website: null, email: null, verified: false },
          users: 100,
          rating: 4,
          ratingCount: 10,
          featured: false,
          permissions: [],
          hostPermissions: [],
          listed: true,
        },
        signals: [
          {
            kind: 'owner_changed',
            detectedAt: '2026-12-15T03:00:00.000Z',
            from: { name: 'Jane Dev', website: null, email: null, verified: true },
            to: { name: 'New Owner LLC', website: null, email: null, verified: false },
          },
        ],
      },
    ],
    incidents: [],
  };
}

test('matches a feed owner change to the installed fixture extension', async () => {
  const { privateKeyHex, publicKeyHex } = await generateKeyPair();
  const port = 4599;
  const fixture = await makeFixtureExtension(
    await mkdtemp(join(tmpdir(), 'watchdog-fixture-')),
    'Fixture Tab Tidy',
  );
  const feedServer: FeedServer = await serveFeed(port, feedWithOwnerChange(fixture.id), privateKeyHex);
  const built = await buildExtension(`http://127.0.0.1:${port}`, publicKeyHex);
  const { context, userDir } = await launch(built.dir, fixture.dir);
  try {
    const id = await watchdogId(context);
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/dashboard.html`);
    await expect(page.getByText('Fixture Tab Tidy')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Publisher changed', { exact: true })).toBeVisible();
  } finally {
    await context.close();
    await feedServer.close();
    await built.cleanup();
    await rm(fixture.dir, { recursive: true, force: true });
    await rm(userDir, { recursive: true, force: true });
  }
});

test('a bad feed signature shows the unavailable line and keeps local checks', async () => {
  const port = 4600;
  const fixture = await makeFixtureExtension(
    await mkdtemp(join(tmpdir(), 'watchdog-fixture-')),
    'Fixture Tab Tidy',
  );
  const feedServer = await serveBrokenFeed(port);
  const built = await buildExtension(`http://127.0.0.1:${port}`, 'ab'.repeat(32));
  const { context, userDir } = await launch(built.dir, fixture.dir);
  try {
    const id = await watchdogId(context);
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/dashboard.html`);
    await expect(page.getByText('Feed unavailable. Showing local checks only.')).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText('Fixture Tab Tidy')).toBeVisible();
    await expect(page.getByText('Not installed from the Chrome Web Store')).toBeVisible();
  } finally {
    await context.close();
    await feedServer.close();
    await built.cleanup();
    await rm(fixture.dir, { recursive: true, force: true });
    await rm(userDir, { recursive: true, force: true });
  }
});
