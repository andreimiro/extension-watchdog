import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixtures } from './fixtures/make-fixtures';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(SITE_DIR, 'dist-style');
const SITE_URL = 'https://watchdog.example';

/** A hex, rgb() or hsl() color literal (all colors must come from --ew- tokens). */
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
/** Script blocks (JSON-LD data) are excluded from the literal scan. */
const SCRIPT_BLOCK = /<script\b[^>]*>[\s\S]*?<\/script>|<script\b[^>]*\/>/g;

async function walkFiles(dir: string, test: (name: string) => boolean): Promise<string[]> {
  const out: string[] = [];
  async function walk(current: string): Promise<void> {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (test(entry.name)) out.push(full);
    }
  }
  await walk(dir);
  return out;
}

async function buildStyleTarget(): Promise<void> {
  const fixtureDir = await mkdtemp(path.join(tmpdir(), 'site-style-'));
  const { publicKeyHex } = await makeFixtures(fixtureDir);
  try {
    const result = spawnSync(
      process.execPath,
      ['node_modules/astro/astro.js', 'build', '--outDir', OUT_DIR],
      {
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
      },
    );
    if (result.status !== 0) {
      throw new Error(`Astro build failed:\n${result.stdout}\n${result.stderr}`);
    }
  } finally {
    await rm(fixtureDir, { recursive: true, force: true });
  }
}

async function listBuiltCss(): Promise<string[]> {
  const cssDir = path.join(OUT_DIR, '_astro');
  const files = await walkFiles(cssDir, (name) => name.endsWith('.css'));
  return Promise.all(files.map((file) => readFile(file, 'utf8')));
}

beforeAll(async () => {
  await rm(OUT_DIR, { recursive: true, force: true });
  await buildStyleTarget();
}, 180_000);

afterAll(async () => {
  await rm(OUT_DIR, { recursive: true, force: true });
});

describe('source files use only brand tokens for color', () => {
  it('no file under src contains a hex, rgb() or hsl() color literal', async () => {
    const sources = await walkFiles(path.join(SITE_DIR, 'src'), (name) =>
      /\.(astro|css|ts)$/.test(name),
    );
    expect(sources.length).toBeGreaterThan(0);

    for (const file of sources) {
      const raw = await readFile(file, 'utf8');
      const withoutScripts = raw.replace(SCRIPT_BLOCK, '');
      expect(withoutScripts, path.relative(SITE_DIR, file)).not.toMatch(COLOR_LITERAL);
    }
  });

  it('no source file links a remote stylesheet or font', async () => {
    const sources = await walkFiles(path.join(SITE_DIR, 'src'), (name) =>
      /\.(astro|css|ts)$/.test(name),
    );
    for (const file of sources) {
      const raw = (await readFile(file, 'utf8')).replace(SCRIPT_BLOCK, '');
      expect(raw, path.relative(SITE_DIR, file)).not.toMatch(
        /<link[^>]+rel="stylesheet"[^>]*http|@import\s+['"]?https?:|fonts\.googleapis|fonts\.gstatic/,
      );
    }
  });
});

describe('built assets bundle fonts locally', () => {
  it('built CSS references no remote url() or @import', async () => {
    const cssFiles = await listBuiltCss();
    expect(cssFiles.length).toBeGreaterThan(0);
    for (const css of cssFiles) {
      expect(css).not.toMatch(/url\(\s*['"]?https?:/);
      expect(css).not.toMatch(/@import\s+['"]?https?:/);
    }
  });

  it('the brand variable fonts are bundled as local woff2 files', async () => {
    const fonts = await walkFiles(path.join(OUT_DIR, '_astro'), (name) =>
      name.endsWith('.woff2'),
    );
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) {
      const info = await stat(font);
      expect(info.size, path.basename(font)).toBeGreaterThan(1000);
    }
  });

  it('the built landing page links no remote stylesheet', async () => {
    const html = await readFile(path.join(OUT_DIR, 'index.html'), 'utf8');
    expect(html).not.toMatch(/<link[^>]+rel="stylesheet"[^>]*https?:/);
    expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
  });
});

describe('the brand package drives the site look', () => {
  it('built CSS defines the ew- tokens and component classes', async () => {
    const css = (await listBuiltCss()).join('\n');
    expect(css).toContain('--ew-ink');
    expect(css).toContain('--ew-gradient-text');
    expect(css).toContain('.ew-btn--primary');
    expect(css).toContain('.ew-card');
    expect(css).toContain('.ew-row--warn');
    expect(css).toContain('@font-face');
  });

  it('the brand logo mark is inlined into the built landing page', async () => {
    const html = await readFile(path.join(OUT_DIR, 'index.html'), 'utf8');
    expect(html).toContain('M32 4 L54 12 V30');
  });
});
