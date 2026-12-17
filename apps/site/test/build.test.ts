import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPair, signFeed, type Feed } from '@watchdog/core';
import { parse } from 'node-html-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixtures, TAB_TIDY_ID } from './fixtures/make-fixtures';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = 'https://watchdog.example';
const DUPLICATE_ID = 'pppppppppppppppppppppppppppppppp';
const BANNED = /\b(malware|malicious|scam|unsafe|dangerous)\b/i;

type BuildOptions = { fixtureDir: string; publicKeyHex: string; outDir?: string };

async function buildSite({ fixtureDir, publicKeyHex, outDir }: BuildOptions): Promise<void> {
  const args = outDir ? ['node_modules/astro/astro.js', 'build', '--outDir', outDir] : ['node_modules/astro/astro.js', 'build'];
  const result = spawnSync(process.execPath, args, {
    cwd: SITE_DIR,
    encoding: 'utf8',
    env: {
      ...process.env,
      SITE_URL,
      SITE_FIXTURE_DIR: fixtureDir,
      FEED_PUBLIC_KEYS: publicKeyHex,
      SUPPORT_EMAIL: 'support@watchdog.example',
      STORE_LISTING_URL: 'https://chromewebstore.google.com/detail/watchdog',
    },
  });
  if (result.status !== 0) {
    throw new Error(`Astro build failed:\n${result.stdout}\n${result.stderr}`);
  }
}

async function walkIndexFiles(dir: string, opts: { skipRootIndex?: boolean } = {}): Promise<string[]> {
  const out: string[] = [];
  async function walk(current: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.name === 'index.html') {
        if (opts.skipRootIndex && current === dir) continue;
        out.push(full);
      }
    }
  }
  await walk(dir);
  return out;
}

async function readPage(...segments: string[]): Promise<string> {
  return readFile(path.join(SITE_DIR, 'dist', ...segments), 'utf8');
}

describe('astro build against fixtures', () => {
  let fixtureDir: string;
  let publicKeyHex: string;

  beforeAll(async () => {
    fixtureDir = await mkdtemp(path.join(tmpdir(), 'site-build-'));
    ({ publicKeyHex } = await makeFixtures(fixtureDir));
    await buildSite({ fixtureDir, publicKeyHex });
  }, 180_000);

  afterAll(async () => {
    await rm(fixtureDir, { recursive: true, force: true });
    await rm(path.join(SITE_DIR, 'dist-dupe'), { recursive: true, force: true });
  });

  it('builds the Tab Tidy page with its history, title and canonical URL', async () => {
    const html = await readPage('extensions', TAB_TIDY_ID, 'tab-tidy', 'index.html');
    const doc = parse(html);

    expect(doc.querySelector('title')?.text).toBe(
      'Is Tab Tidy safe? Ownership, permission and rating history',
    );
    expect(doc.text).toContain('The listed publisher changed from "Jane Dev" to "New Owner LLC".');
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      `${SITE_URL}/extensions/${TAB_TIDY_ID}/tab-tidy/`,
    );
  });

  it('builds the Old Coupons page with its removal fact', async () => {
    const html = await readPage(
      'extensions',
      'ccccddddeeeeffffgggghhhhiiiijjjj',
      'old-coupons',
      'index.html',
    );
    const doc = parse(html);

    expect(doc.text).toContain('No longer listed on the Chrome Web Store.');
  });

  it('builds the incident page listing Old Coupons', async () => {
    const html = await readPage('incidents', '2026-12-coupon-affiliate-injection', 'index.html');
    const doc = parse(html);

    expect(doc.text).toContain('Old Coupons');
    expect(doc.text).toContain('Coupon extensions injected affiliate links');
    expect(
      doc.querySelector(`a[href="/extensions/ccccddddeeeeffffgggghhhhiiiijjjj/old-coupons/"]`),
    ).not.toBeNull();
  });

  it('keeps our own words factual on every extension page', async () => {
    const pages = await walkIndexFiles(path.join(SITE_DIR, 'dist', 'extensions'), {
      skipRootIndex: true,
    });
    expect(pages.length).toBe(3);

    for (const file of pages) {
      const doc = parse(await readFile(file, 'utf8'));
      for (const quoted of doc.querySelectorAll('[data-quote]')) quoted.remove();
      expect(doc.text, path.basename(path.dirname(path.dirname(file)))).not.toMatch(BANNED);
    }

    const database = await readPage('extensions', 'index.html');
    for (const quoted of parse(database).querySelectorAll('[data-quote]')) quoted.remove();
    expect(parse(database).text).not.toMatch(BANNED);
  });

  it('ships no client-side JavaScript on any page', async () => {
    const pages = await walkIndexFiles(path.join(SITE_DIR, 'dist'));
    expect(pages.length).toBeGreaterThanOrEqual(5);

    for (const file of pages) {
      const doc = parse(await readFile(file, 'utf8'));
      const scripts = doc.querySelectorAll('script');
      for (const script of scripts) {
        expect(script.getAttribute('type')).toBe('application/ld+json');
      }
    }
  });

  it('builds the landing page with the management-permission explanation', async () => {
    const html = await readPage('index.html');
    const doc = parse(html);

    expect(doc.text).toContain(
      'Chrome shows "Manage your apps, extensions, and themes" because Watchdog needs to read which extensions you have. It never changes them unless you click Disable.',
    );
  });

  it('builds the landing page per the design spec sections', async () => {
    const html = await readPage('index.html');
    const doc = parse(html);
    // Parsed HTML keeps raw newlines between the H1 spans; normalize like a
    // browser does before comparing visible strings.
    const text = doc.text.replace(/\s+/g, ' ');

    for (const id of ['how-it-works', 'what-we-check', 'pricing', 'faq']) {
      expect(doc.querySelector(`#${id}`), id).not.toBeNull();
    }
    expect(text).toContain('Are your Chrome');
    expect(text).toContain('extensions safe?');
    expect(doc.text).toContain('Built for Chrome users');
    expect(doc.text).toContain('Add to Chrome, it');
    expect(doc.text).toContain('See how it works');
    expect(doc.text).toContain('Your extensions');
    expect(text).toContain('Overall risk');
    expect(text).toContain('Medium');
    expect(text).toContain('1 extension worth a look');
    expect(text).toContain('Owner, permissions, ratings & store status checked');

    for (const forbidden of [
      'No install needed',
      'trackers',
      '120,000',
      '/100',
      'Marked Safe',
    ]) {
      expect(text, forbidden).not.toContain(forbidden);
    }
  });

  it('puts the info bar inside the preview card', async () => {
    const html = await readPage('index.html');
    const doc = parse(html);

    expect(doc.querySelector('.ew-card .ew-infobar')).not.toBeNull();
    expect(doc.querySelector('.ew-infobar + .ew-card')).toBeNull();
  });

  it('renders inner-page card titles per the type table, not 40px H2s', async () => {
    // Data pages: every section is a card with a card-header title.
    const cardPages: string[][] = [
      ['extensions', TAB_TIDY_ID, 'tab-tidy', 'index.html'],
      ['incidents', '2026-12-coupon-affiliate-injection', 'index.html'],
    ];
    for (const segments of cardPages) {
      const doc = parse(await readPage(...segments));
      const label = segments.join('/');
      expect(doc.querySelectorAll('h2').length, label).toBe(0);
      expect(doc.querySelectorAll('.ew-card__header').length, label).toBeGreaterThan(0);
    }
    // Prose pages: subheads inside the card are h3-sized, never 40px h2s.
    for (const page of ['methodology/index.html', 'privacy/index.html']) {
      const doc = parse(await readPage(page));
      expect(doc.querySelectorAll('h2').length, page).toBe(0);
      expect(doc.querySelectorAll('h3').length, page).toBeGreaterThan(0);
    }
  });

  it('builds the extension database page', async () => {
    const html = await readPage('extensions', 'index.html');
    const doc = parse(html);

    expect(doc.querySelector('h1')?.text).toBe('Extension database');
    expect(doc.querySelector(`a[href="/extensions/${TAB_TIDY_ID}/tab-tidy/"]`)).not.toBeNull();
    expect(doc.text).toContain('Old Coupons');
    expect(doc.text).toContain('Not listed');
  });

  it('renders exactly one header naming Extension Watchdog on every page', async () => {
    const pages = await walkIndexFiles(path.join(SITE_DIR, 'dist'));

    for (const file of pages) {
      const doc = parse(await readFile(file, 'utf8'));
      const headers = doc.querySelectorAll('header');
      expect(headers.length, file).toBe(1);
      expect(headers[0]!.text, file).toContain('Extension Watchdog');
    }
  });

  it('builds the methodology page with the crawler User-Agent', async () => {
    const html = await readPage('methodology', 'index.html');
    const doc = parse(html);

    expect(doc.text).toContain('ExtensionWatchdogCrawler/1.0');
    expect(doc.text).toContain('review it within 2 business days');
  });

  it('builds the privacy page', async () => {
    const html = await readPage('privacy', 'index.html');
    const doc = parse(html);

    expect(doc.querySelector('title')?.text.length ?? 0).toBeGreaterThan(0);
    expect(doc.text).toContain('never leaves your device');
  });

  it('builds a sitemap that lists the Tab Tidy page', async () => {
    const index = await readFile(path.join(SITE_DIR, 'dist', 'sitemap-index.xml'), 'utf8');
    expect(index).toContain('sitemap-0.xml');

    const sitemap = await readFile(path.join(SITE_DIR, 'dist', 'sitemap-0.xml'), 'utf8');
    expect(sitemap).toContain(`${SITE_URL}/extensions/${TAB_TIDY_ID}/tab-tidy/`);
    expect(sitemap).toContain(`${SITE_URL}/extensions/`);
    expect(sitemap).toContain(`${SITE_URL}/`);
  });

  it('builds safely when an extension name contains script-breaking markup', async () => {
    const sample = JSON.parse(
      await readFile(
        new URL('../../../packages/core/fixtures/feed.sample.json', import.meta.url),
        'utf8',
      ),
    ) as Feed;
    const hostileId = 'llllllllllllllllllllllllllllllll';
    const hostileName = 'Picker </script><script>alert(1)</script>';
    sample.entries = [
      ...sample.entries,
      {
        ...sample.entries[1]!,
        id: hostileId,
        name: hostileName,
        latest: { ...sample.entries[1]!.latest, users: 15000 },
      },
    ];

    const hostileDir = await mkdtemp(path.join(tmpdir(), 'site-hostile-'));
    const { privateKeyHex, publicKeyHex: hostileKey } = await generateKeyPair();
    const bytes = new TextEncoder().encode(JSON.stringify(sample));
    await mkdir(path.join(hostileDir, 'v1'), { recursive: true });
    await writeFile(path.join(hostileDir, 'v1', 'feed.json'), bytes);
    await writeFile(path.join(hostileDir, 'v1', 'feed.json.sig'), await signFeed(bytes, privateKeyHex));

    try {
      const outDir = path.join(hostileDir, 'dist');
      await buildSite({ fixtureDir: hostileDir, publicKeyHex: hostileKey, outDir });
      const pages = await walkIndexFiles(path.join(outDir, 'extensions'), {
        skipRootIndex: true,
      });
      expect(pages.length).toBe(4);

      const hostilePage = await readFile(
        path.join(outDir, 'extensions', hostileId, 'picker-script-script-alert-1-script', 'index.html'),
        'utf8',
      );
      const doc = parse(hostilePage);
      expect(doc.querySelector('title')?.text).toContain('Picker');
      for (const script of doc.querySelectorAll('script')) {
        expect(script.getAttribute('type')).toBe('application/ld+json');
      }
      for (const file of pages) {
        const html = await readFile(file, 'utf8');
        expect(html, file).not.toMatch(/<\/script>\s*<script/i);
      }
    } finally {
      await rm(hostileDir, { recursive: true, force: true });
    }
  }, 180_000);

  it('quotes feed-derived names so our own words stay factual', async () => {
    const sample = JSON.parse(
      await readFile(
        new URL('../../../packages/core/fixtures/feed.sample.json', import.meta.url),
        'utf8',
      ),
    ) as Feed;
    const hostileId = 'mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm';
    const hostileName = 'Scam Guard Pro';
    sample.entries = [
      ...sample.entries,
      {
        ...sample.entries[1]!,
        id: hostileId,
        name: hostileName,
        latest: { ...sample.entries[1]!.latest, users: 15000 },
      },
    ];
    sample.incidents = sample.incidents.map((incident) => ({
      ...incident,
      extensionIds: [...incident.extensionIds, hostileId],
    }));

    const wordsDir = await mkdtemp(path.join(tmpdir(), 'site-words-'));
    const { privateKeyHex, publicKeyHex: wordsKey } = await generateKeyPair();
    const bytes = new TextEncoder().encode(JSON.stringify(sample));
    await mkdir(path.join(wordsDir, 'v1'), { recursive: true });
    await writeFile(path.join(wordsDir, 'v1', 'feed.json'), bytes);
    await writeFile(path.join(wordsDir, 'v1', 'feed.json.sig'), await signFeed(bytes, privateKeyHex));

    try {
      const outDir = path.join(wordsDir, 'dist');
      await buildSite({ fixtureDir: wordsDir, publicKeyHex: wordsKey, outDir });

      const database = parse(
        await readFile(path.join(outDir, 'extensions', 'index.html'), 'utf8'),
      );
      for (const quoted of database.querySelectorAll('[data-quote]')) quoted.remove();
      expect(database.text).not.toMatch(BANNED);

      const incident = parse(
        await readFile(
          path.join(outDir, 'incidents', '2026-12-coupon-affiliate-injection', 'index.html'),
          'utf8',
        ),
      );
      for (const quoted of incident.querySelectorAll('[data-quote]')) quoted.remove();
      expect(incident.text).not.toMatch(BANNED);

      const detail = parse(
        await readFile(
          path.join(outDir, 'extensions', hostileId, 'scam-guard-pro', 'index.html'),
          'utf8',
        ),
      );
      const h1 = detail.querySelector('h1');
      expect(h1).not.toBeNull();
      expect(h1!.text).toContain(hostileName);
      for (const quoted of h1!.querySelectorAll('[data-quote]')) quoted.remove();
      expect(h1!.text).not.toMatch(BANNED);
    } finally {
      await rm(wordsDir, { recursive: true, force: true });
    }
  }, 180_000);

  it('builds distinct paths for two extensions sharing a name', async () => {
    const sample = JSON.parse(
      await readFile(
        new URL('../../../packages/core/fixtures/feed.sample.json', import.meta.url),
        'utf8',
      ),
    ) as Feed;
    sample.entries = [
      ...sample.entries,
      { ...sample.entries[0]!, id: DUPLICATE_ID, latest: { ...sample.entries[0]!.latest, users: 15000 } },
    ];

    const dupeDir = await mkdtemp(path.join(tmpdir(), 'site-dupe-'));
    const { privateKeyHex, publicKeyHex: dupeKey } = await generateKeyPair();
    const bytes = new TextEncoder().encode(JSON.stringify(sample));
    await mkdir(path.join(dupeDir, 'v1'), { recursive: true });
    await writeFile(path.join(dupeDir, 'v1', 'feed.json'), bytes);
    await writeFile(path.join(dupeDir, 'v1', 'feed.json.sig'), await signFeed(bytes, privateKeyHex));

    try {
      await buildSite({ fixtureDir: dupeDir, publicKeyHex: dupeKey, outDir: 'dist-dupe' });
      const original = await readFile(
        path.join(SITE_DIR, 'dist-dupe', 'extensions', TAB_TIDY_ID, 'tab-tidy', 'index.html'),
        'utf8',
      );
      const duplicate = await readFile(
        path.join(SITE_DIR, 'dist-dupe', 'extensions', DUPLICATE_ID, 'tab-tidy', 'index.html'),
        'utf8',
      );
      expect(original).toContain(`Is Tab Tidy safe?`);
      expect(duplicate).toContain('Is Tab Tidy safe?');
      expect(parse(original).querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
        `${SITE_URL}/extensions/${TAB_TIDY_ID}/tab-tidy/`,
      );
      expect(parse(duplicate).querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
        `${SITE_URL}/extensions/${DUPLICATE_ID}/tab-tidy/`,
      );
    } finally {
      await rm(dupeDir, { recursive: true, force: true });
    }
  }, 180_000);
});
