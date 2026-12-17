import AxeBuilder from '@axe-core/playwright';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type TestInfo } from '@playwright/test';

/**
 * Landing page acceptance checks (docs/design/landing-hero.md section 9).
 * The global setup builds from signed fixtures and starts the preview
 * server itself, so tests can only ever run against a build this run made.
 */

const SITE_ORIGIN = 'http://localhost:4390';

const desktopOnly = (testInfo: TestInfo): void => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop metric');
};

const mobileOnly = (testInfo: TestInfo): void => {
  test.skip(testInfo.project.name !== 'mobile', 'mobile behavior');
};

/** Every "Ship" string from landing-hero.md section 2, plus section 7 copy. */
const SHIP_STRINGS = [
  'Extension Watchdog',
  'How it works',
  'What we check',
  'Extension database',
  'Pricing',
  'FAQ',
  'Add to Chrome',
  'Built for Chrome users',
  'Are your Chrome',
  'extensions safe?',
  'Extension Watchdog warns you when an extension you already use changes owner, gains new permissions, or gets pulled from the store, so you find out before it turns on you.',
  "Add to Chrome, it's free",
  'See how it works',
  'Your list never leaves your browser',
  'Checks daily',
  'Open source (MIT)',
  'Your extensions',
  '4 installed',
  'Last check: 2m ago',
  'AdBlock Lite',
  'Blocks ads & pop-ups',
  'No issues',
  'Grammar Helper',
  'Writing & grammar checks',
  'Dark Mode Pro',
  'Dark themes for any site',
  'Review',
  'Screenshot Pro',
  'Capture & annotate pages',
  '3 extensions',
  'No issues found',
  '1 owner change',
  'Caught this week',
  'Overall risk',
  'Medium',
  '1 extension worth a look',
  'Owner, permissions, ratings & store status checked',
  'Install',
  'Add Watchdog to Chrome. It reads your extension list on your device.',
  'Compare',
  'Every day it checks that list against a public, signed feed of store changes.',
  'Get warned',
  'If an extension changes owner, gains permissions or is pulled, you get a notification.',
  'Owner changes',
  'New permissions',
  'Rating drops',
  'Removals from the store',
  'Known incidents',
  'Personal',
  'Free, forever',
  'All checks, notifications, no account',
  'Teams',
  '$3 per device per month, first 3 devices free',
  'Coming soon',
  'A dashboard and alerts for every browser in your company.',
  'Does my extension list leave my computer?',
  'No. Watchdog downloads one public file and compares it on your device. Nothing about your browser is sent anywhere.',
  'Is it open source?',
  'Methodology',
  'Privacy',
  'Incidents',
  'GitHub',
] as const;

/** Mockup lines the product cannot back up (landing-hero.md sections 2 and 8). */
const FORBIDDEN = ['No install needed', 'trackers', '120,000', '/100', 'Marked Safe'] as const;

async function bodyText(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => document.body.textContent?.replace(/\s+/g, ' ').trim() ?? '');
}

test.describe('landing acceptance (landing-hero.md section 9)', () => {
  test('1. text: every Ship string is present, no mockup claims', async ({ page }) => {
    await page.goto('/');
    const text = await bodyText(page);

    for (const ship of SHIP_STRINGS) {
      expect(text, ship).toContain(ship);
    }
    for (const forbidden of FORBIDDEN) {
      expect(text, forbidden).not.toContain(forbidden);
    }
    expect(text).toContain(`© ${new Date().getFullYear()} Extension Watchdog`);
  });

  test('2. order: header, chip, H1, lead, buttons, trust row top to bottom', async ({ page }) => {
    await page.goto('/');

    const y = async (selector: string): Promise<number> => {
      const box = await page.locator(selector).first().boundingBox();
      expect(box, selector).not.toBeNull();
      return box!.y;
    };

    const order = await Promise.all([
      y('.site-header'),
      y('.hero .ew-chip'),
      y('.hero h1'),
      y('.hero .hero__lead'),
      y('.hero .hero__actions'),
      y('.hero .hero__trust'),
    ]);
    for (let i = 1; i < order.length; i++) {
      expect(order[i], `step ${i}`).toBeGreaterThan(order[i - 1]!);
    }
  });

  test('3. columns: preview card right of the H1 at 1440px', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.goto('/');

    const h1 = await page.locator('.hero h1').boundingBox();
    const card = await page.locator('.hero .preview-card').boundingBox();
    expect(h1).not.toBeNull();
    expect(card).not.toBeNull();
    expect(card!.x).toBeGreaterThan(h1!.x + h1!.width);
  });

  test('3. columns: hero stacks with the preview card below the trust row at 390px', async ({
    page,
  }, testInfo) => {
    mobileOnly(testInfo);
    await page.goto('/');

    const trust = await page.locator('.hero .hero__trust').boundingBox();
    const card = await page.locator('.hero .preview-card').boundingBox();
    expect(trust).not.toBeNull();
    expect(card).not.toBeNull();
    expect(card!.y).toBeGreaterThan(trust!.y + trust!.height);
  });

  test('4. sizes and fonts: H1 60px, buttons 56px, brand families', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.goto('/');

    const h1 = page.locator('.hero h1');
    await expect(h1).toHaveCSS('font-size', '60px');
    await expect(h1).toHaveCSS('line-height', '63px');
    await expect(h1).toHaveCSS('font-family', /Plus Jakarta Sans Variable/);

    const lead = page.locator('.hero .hero__lead');
    await expect(lead).toHaveCSS('font-family', /Inter Variable/);

    const buttons = page.locator('.hero .hero__actions .ew-btn');
    await expect(buttons).toHaveCount(2);
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      expect(box?.height).toBe(56);
    }
  });

  test('4. sizes: H1 40px at 390px', async ({ page }, testInfo) => {
    mobileOnly(testInfo);
    await page.goto('/');
    await expect(page.locator('.hero h1')).toHaveCSS('font-size', '40px');
  });

  test('5. colors: ink H1 and exactly one warn row', async ({ page }) => {
    await page.goto('/');

    const h1Line1 = page.locator('.hero h1 span').first();
    await expect(h1Line1).toHaveCSS('color', 'rgb(10, 22, 64)');

    const rows = page.locator('.ew-row');
    const warnRows = await rows.evaluateAll((nodes) =>
      nodes.filter((node) => getComputedStyle(node).backgroundColor === 'rgb(254, 242, 226)'),
    );
    expect(warnRows.length).toBe(1);
    await expect(page.locator('.ew-row--warn')).toContainText('Dark Mode Pro');
  });

  test('6. fonts load locally', async ({ page }) => {
    const fontRequests: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'font' || request.url().includes('.woff')) {
        fontRequests.push(request.url());
      }
    });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    expect(fontRequests.length).toBeGreaterThan(0);
    for (const url of fontRequests) {
      expect(url, url).toContain(SITE_ORIGIN);
    }

    const displayLoaded = await page.evaluate(() =>
      document.fonts.check('800 60px "Plus Jakarta Sans Variable"'),
    );
    expect(displayLoaded).toBe(true);
    const bodyLoaded = await page.evaluate(() => document.fonts.check('400 18px "Inter Variable"'));
    expect(bodyLoaded).toBe(true);
  });

  test('7. accessibility: axe reports zero violations, one h1', async ({ page }) => {
    await page.goto('/');

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    const h1s = await page.locator('h1').count();
    expect(h1s).toBe(1);
  });

  test('8. no JavaScript beyond JSON-LD', async ({ page }) => {
    await page.goto('/');

    const foreignScripts = await page.evaluate(() =>
      [...document.querySelectorAll('script')].filter(
        (script) => script.getAttribute('type') !== 'application/ld+json',
      ),
    );
    expect(foreignScripts).toEqual([]);
  });

  test('9. saves the hero screenshot', async ({ page }, testInfo) => {
    const name = testInfo.project.name === 'desktop' ? 'hero-1440.png' : 'hero-390.png';
    await page.goto('/');
    await page.screenshot({ path: path.join('test-results', name), fullPage: false });
    expect(existsSync(path.join('test-results', name))).toBe(true);
  });

  test('wordmark links are plain ink text, not underlined', async ({ page }) => {
    await page.goto('/');
    const logo = page.locator('.site-header .ew-logo');
    await expect(logo).toHaveCSS('text-decoration-line', 'none');
    await expect(logo).toHaveCSS('color', 'rgb(10, 22, 64)');
  });

  test('FAQ summaries use the brand chevron, not the default marker', async ({ page }) => {
    await page.goto('/');
    const summaries = page.locator('.faq__item summary');
    await expect(summaries).toHaveCount(3);
    for (const summary of await summaries.all()) {
      await expect(summary).toHaveCSS('list-style-type', 'none');
      await expect(summary.locator('svg').last()).toBeVisible();
    }
  });
});

test.describe('hero metrics at 1440 (landing-hero.md section 4)', () => {
  test.beforeEach(({}, testInfo) => {
    desktopOnly(testInfo);
  });

  test('preview rows keep the compact row rhythm', async ({ page }) => {
    await page.goto('/');
    const rows = page.locator('.preview-card__rows .ew-row');
    await expect(rows).toHaveCount(4);
    for (const row of await rows.all()) {
      const box = await row.boundingBox();
      expect(box?.height, 'row height').toBeLessThanOrEqual(90);
    }
  });

  test('the info bar sits inside the preview card', async ({ page }) => {
    await page.goto('/');
    const inside = await page.evaluate(() => {
      const bar = document.querySelector('.ew-infobar');
      return bar ? bar.closest('.ew-card') !== null : false;
    });
    expect(inside).toBe(true);
  });

  test('floating card A clears the card header', async ({ page }) => {
    await page.goto('/');
    const cardA = page.locator('.hero-float--a');
    await expect(cardA).toHaveCSS('top', '-48px');

    const overlap = await page.evaluate(() => {
      const a = document.querySelector('.hero-float--a')!.getBoundingClientRect();
      const pill = document.querySelector('.preview-card .ew-card__header .ew-pill')!;
      const p = pill.getBoundingClientRect();
      return a.left < p.right && p.left < a.right && a.top < p.bottom && p.top < a.bottom;
    });
    expect(overlap).toBe(false);
  });

  test('floating card B anchors at the card corner, clear of the copy column', async ({ page }) => {
    await page.goto('/');
    const cardB = page.locator('.hero-float--b');
    await expect(cardB).toHaveCSS('left', '-40px');

    const geometry = await page.evaluate(() => {
      const b = document.querySelector('.hero-float--b')!.getBoundingClientRect();
      const bar = document.querySelector('.preview-card__infobar')!.getBoundingClientRect();
      const targets = [
        document.querySelector('.hero__actions')!,
        document.querySelector('.hero__trust')!,
        document.querySelector('.preview-card__risk-text')!,
      ];
      const hits = (t: DOMRect) =>
        b.left < t.right && t.left < b.right && b.top < t.bottom && t.top < b.bottom;
      return {
        overCopy: targets.some(hits),
        // "Below the info bar" (landing-hero.md): B's top never rises above it.
        belowInfobar: b.top >= bar.bottom,
        bTop: Math.round(b.top),
        infobarBottom: Math.round(bar.bottom),
      };
    });
    expect(geometry.overCopy).toBe(false);
    expect(geometry.belowInfobar, JSON.stringify(geometry)).toBe(true);
  });

  test('the risk footer sits 20px below the last preview row', async ({ page }) => {
    await page.goto('/');
    const spacing = await page.evaluate(() => {
      const rows = document.querySelectorAll('.preview-card__rows .ew-row');
      const risk = document.querySelector('.preview-card__risk');
      if (rows.length === 0 || !risk) return null;
      const last = rows[rows.length - 1]!.getBoundingClientRect();
      return risk.getBoundingClientRect().top - last.bottom;
    });
    expect(spacing).not.toBeNull();
    expect(spacing!).toBeGreaterThanOrEqual(19);
    expect(spacing!).toBeLessThanOrEqual(21);
  });

  test('sections use the corrected 64px padding', async ({ page }) => {
    await page.goto('/');
    const section = page.locator('#how-it-works');
    await expect(section).toHaveCSS('padding-top', '64px');
    await expect(section).toHaveCSS('padding-bottom', '64px');
  });

  test('trust labels fit on one line', async ({ page }) => {
    await page.goto('/');
    const labels = page.locator('.hero .hero__trust-label');
    await expect(labels).toHaveCount(3);
    for (const label of await labels.all()) {
      const box = await label.boundingBox();
      expect(box?.height, 'single line').toBeLessThanOrEqual(21);
    }
  });

  test('the two pricing cards style their prices identically, in ink', async ({ page }) => {
    await page.goto('/');
    const styles = await page.evaluate(() =>
      [...document.querySelectorAll('.landing-card__price')].map((node) => {
        const computed = getComputedStyle(node);
        return `${computed.fontSize}/${computed.fontWeight}/${computed.color}`;
      }),
    );
    expect(styles.length).toBe(2);
    expect(styles[0]).not.toBe('');
    expect(styles[0]).toBe(styles[1]);
    expect(styles[0]).toMatch(/rgb\(10, 22, 64\)/);
  });
});

test.describe('mobile header and card at 390px', () => {
  test.beforeEach(({}, testInfo) => {
    mobileOnly(testInfo);
  });

  test('shows the wordmark and moves the CTA into the menu', async ({ page }) => {
    await page.goto('/');

    const wordmark = page.locator('.site-header .ew-logo__wordmark');
    const wordmarkBox = await wordmark.boundingBox();
    expect(wordmarkBox?.height ?? 0).toBeGreaterThan(0);

    await expect(page.locator('.site-header__cta')).toBeHidden();
    await expect(page.locator('.site-menu__nav')).toContainText('Add to Chrome');
  });

  test('the preview card title fits on one line, clear of the pill', async ({ page }) => {
    await page.goto('/');
    const title = page.locator('.preview-card .ew-card__header > div > :first-child');
    const box = await title.boundingBox();
    expect(box?.height, 'single line').toBeLessThanOrEqual(21);

    const intersection = await page.evaluate(() => {
      const title = document
        .querySelector('.preview-card .ew-card__header > div > :first-child')!
        .getBoundingClientRect();
      const pill = document
        .querySelector('.preview-card .ew-card__header > :nth-child(3)')!
        .getBoundingClientRect();
      return {
        hit: title.left < pill.right && pill.left < title.right && title.top < pill.bottom && pill.top < title.bottom,
        title: [title.left, title.top, title.right, title.bottom].map((v) => Math.round(v)),
        pill: [pill.left, pill.top, pill.right, pill.bottom].map((v) => Math.round(v)),
      };
    });
    expect(intersection.hit, JSON.stringify(intersection)).toBe(false);
  });

  test('the risk gauge stacks only below the 420px stacking point', async ({ page }) => {
    await page.goto('/');
    const risk = page.locator('.preview-card__risk');

    // 390px viewport: the panel is under 420px, gauge under the text.
    await expect(risk).toHaveCSS('flex-direction', 'column');
    const stackedWidth = (await page.locator('.preview-card__gauge').boundingBox())?.width;
    expect(stackedWidth).toBeGreaterThan(250);

    // 600px viewport: the panel is wider than 420px, gauge back beside the text.
    await page.setViewportSize({ width: 600, height: 900 });
    await expect(risk).toHaveCSS('flex-direction', 'row');
  });
});

test.describe('no horizontal overflow', () => {
  test('nothing overflows at the project viewport and at 500px/1024px', async ({ page }, testInfo) => {
    await page.goto('/');

    const width = testInfo.project.use.viewport?.width ?? 1440;
    let scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);

    if (testInfo.project.name === 'mobile') {
      await page.setViewportSize({ width: 500, height: 900 });
    } else {
      await page.setViewportSize({ width: 1024, height: 900 });
    }
    const secondWidth = testInfo.project.name === 'mobile' ? 500 : 1024;
    scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(secondWidth);
  });
});

test.describe('layout invariants across pages', () => {
  test('the footer is pinned to the viewport bottom on a short page', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.goto('/incidents/');

    const footerBottom = await page.evaluate(() => {
      const footer = document.querySelector('.site-footer');
      return footer ? footer.getBoundingClientRect().bottom : 0;
    });
    expect(footerBottom).toBeGreaterThanOrEqual(900);
  });

  test('the incident page keeps a visible gap between every block', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.goto('/incidents/2026-12-coupon-affiliate-injection/');

    const gaps = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll('.page > *')].map((node) => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom };
      });
      return blocks
        .slice(1)
        .map((block, index) => block.top - blocks[index]!.bottom)
        .filter((gap) => gap > -1);
    });
    expect(gaps.length).toBeGreaterThan(3);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(16);
    }
  });

  test('row links use the brand link treatment, not the browser default', async ({ page }) => {
    await page.goto('/incidents/2026-12-coupon-affiliate-injection/');
    const link = page.locator('.page__rows .ew-row a').first();
    await expect(link).toBeVisible();
    await expect(link).toHaveCSS('color', 'rgb(10, 22, 64)');
    await expect(link).toHaveCSS('text-decoration-line', 'none');
  });
});

test.describe('responsive below 768px (landing-hero.md section 5)', () => {
  test.beforeEach(({}, testInfo) => {
    mobileOnly(testInfo);
  });

  test('hero buttons are full width and stacked', async ({ page }) => {
    await page.goto('/');
    const buttons = page.locator('.hero .hero__actions .ew-btn');
    await expect(buttons).toHaveCount(2);

    const boxes = [];
    for (const button of await buttons.all()) {
      boxes.push(await button.boundingBox());
    }
    expect(boxes[0]).not.toBeNull();
    expect(boxes[1]).not.toBeNull();
    expect(boxes[1]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height);
    expect(boxes[0]!.x).toBe(boxes[1]!.x);
    expect(boxes[0]!.width).toBe(boxes[1]!.width);
    expect(boxes[0]!.width).toBeGreaterThan(300);
  });

  test('trust items sit on separate lines', async ({ page }) => {
    await page.goto('/');
    const items = page.locator('.hero .hero__trust .hero__trust-item');
    await expect(items).toHaveCount(3);

    const ys = [];
    for (const item of await items.all()) {
      ys.push((await item.boundingBox())?.y);
    }
    expect(ys[0]).toBeDefined();
    expect(ys[1]!).toBeGreaterThan(ys[0]!);
    expect(ys[2]!).toBeGreaterThan(ys[1]!);
  });

  test('floating cards, dot grids and sparkles are hidden', async ({ page }) => {
    await page.goto('/');
    for (const selector of ['.ew-float', '.ew-dots', '.ew-sparkle']) {
      const count = await page.locator(selector).count();
      expect(count, selector).toBeGreaterThan(0);
      for (const node of await page.locator(selector).all()) {
        await expect(node, selector).toBeHidden();
      }
    }
  });
});

test.describe('extension page (built from fixtures)', () => {
  test('renders the Tab Tidy facts page and saves a screenshot', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    const { TAB_TIDY_ID } = await import('../test/fixtures/make-fixtures');
    await page.goto(`/extensions/${TAB_TIDY_ID}/tab-tidy/`);
    await expect(page.locator('h1')).toContainText('Is Tab Tidy safe?');
    await expect(page.locator('.ew-row--warn')).toHaveCount(0);
    await expect(page.locator('.ew-pill--danger')).toContainText('Every website');
    await page.screenshot({ path: path.join('test-results', 'extension-1440.png'), fullPage: false });
    expect(existsSync(path.join('test-results', 'extension-1440.png'))).toBe(true);
  });
});
