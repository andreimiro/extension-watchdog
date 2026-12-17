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

test('loads bundled fonts, keeps network to the feed, and screenshots both surfaces', async () => {
  const { privateKeyHex, publicKeyHex } = await generateKeyPair();
  const port = 4601;
  const fixture = await makeFixtureExtension(
    await mkdtemp(join(tmpdir(), 'watchdog-fixture-')),
    'Fixture Tab Tidy',
  );
  const feedServer: FeedServer = await serveFeed(port, feedWithOwnerChange(fixture.id), privateKeyHex);
  const built = await buildExtension(`http://127.0.0.1:${port}`, publicKeyHex);
  const { context, userDir } = await launch(built.dir, fixture.dir);
  const requests: string[] = [];
  context.on('request', (request) => requests.push(request.url()));
  try {
    const id = await watchdogId(context);
    const page = await context.newPage();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`chrome-extension://${id}/dashboard.html`);
    await expect(page.getByText('Your extensions')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Publisher changed', { exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('600 14px "Inter Variable"'))).toBe(true);

    // DOM checks: computed styles equal the design-system tokens
    // (extension type column, status mapping colors, gauge marker position).
    const riskWord = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.ew-app__risk-word');
      const style = el ? getComputedStyle(el) : null;
      return {
        text: el?.textContent ?? '(missing)',
        fontFamily: style?.fontFamily ?? '(missing)',
        fontSize: style?.fontSize ?? '(missing)',
        color: style?.color ?? '(missing)',
      };
    });
    expect(riskWord.text).toBe('Medium');
    expect(riskWord.fontFamily.startsWith('"Plus Jakarta Sans Variable"')).toBe(true);
    expect(riskWord.fontSize).toBe('20px');
    expect(riskWord.color).toBe('rgb(168, 112, 15)'); // --ew-warning-600
    expect(
      await page.evaluate(() => getComputedStyle(document.querySelector('.ew-app__card--warn')!).backgroundColor),
    ).toBe('rgb(254, 242, 226)'); // --ew-warning-50 on the whole flagged block
    // Gauge marker at 50%: Chromium resolves the percentage against the
    // 200px track, so the used position is 100px from the left edge.
    const gauge = await page.evaluate(() => ({
      pos: (document.querySelector('.ew-gauge') as HTMLElement | null)?.style.getPropertyValue(
        '--ew-gauge-pos',
      ),
      markerLeft: getComputedStyle(document.querySelector('.ew-gauge__marker')!).left,
      trackWidth: getComputedStyle(document.querySelector('.ew-gauge__track')!).width,
    }));
    expect(gauge.pos).toBe('50%');
    expect(gauge.trackWidth).toBe('200px');
    expect(gauge.markerLeft).toBe('100px');

    await page.screenshot({ path: 'test-results/dashboard.png' });

    const panel = await context.newPage();
    await panel.setViewportSize({ width: 380, height: 800 });
    await panel.goto(`chrome-extension://${id}/sidepanel.html`);
    await expect(panel.getByText('Your extensions')).toBeVisible({ timeout: 60_000 });
    await panel.evaluate(() => document.fonts.ready);
    expect(await panel.evaluate(() => document.fonts.check('600 14px "Inter Variable"'))).toBe(true);

    // The panel uses the extension type column: 11px pills in the body font.
    const pill = await panel.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.ew-pill');
      const style = el ? getComputedStyle(el) : null;
      return {
        fontSize: style?.fontSize ?? '(missing)',
        fontFamily: style?.fontFamily ?? '(missing)',
      };
    });
    expect(pill.fontSize).toBe('11px');
    expect(pill.fontFamily.startsWith('"Inter Variable"')).toBe(true);

    await panel.screenshot({ path: 'test-results/sidepanel.png' });

    // No network beyond the extension's own origin and the two feed files.
    // The page-level listener cannot see the service worker's fetches
    // (Playwright does not report extension SW requests on the context), so
    // the feed server's own request log is the authority for what the
    // background scan downloaded.
    const offenders = requests.filter(
      (url) =>
        !url.startsWith('chrome-extension://') && !url.startsWith(`http://127.0.0.1:${port}/v1/`),
    );
    expect(offenders).toEqual([]);
    const servedPaths = [...new Set(feedServer.paths())].sort();
    expect(servedPaths).toEqual(['/v1/feed.json', '/v1/feed.json.sig']);

    // The info bar opens from the keyboard too (Enter synthesizes the click
    // the controlled details handles).
    await panel.locator('.ew-infobar').press('Enter');
    await expect(panel.getByText('Notifications')).toBeVisible();
  } finally {
    await context.close();
    await feedServer.close();
    await built.cleanup();
    await rm(fixture.dir, { recursive: true, force: true });
    await rm(userDir, { recursive: true, force: true });
  }
});
