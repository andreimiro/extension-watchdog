// Same id shape as @watchdog/core's EXTENSION_ID_RE, inlined so plain-node
// scripts (scripts/fetch-charts.ts, no bundler resolution) can import this.
const ID_RE = /^[a-p]{32}$/;

/** Extracts Chrome Web Store extension ids from any raw HTML: every
 * /detail/<slug>/<id> or /detail/<id> link with a valid id, deduped, in
 * order of first appearance. Used by scripts/fetch-charts.ts on the
 * public category pages (roadmap P2.1's "top by users" charts). */
export function extractExtensionIds(html: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const re = /\/detail\/(?:[a-z0-9-]+\/)?([a-p]{32})(?![a-p])/g;
  for (const match of html.matchAll(re)) {
    const id = match[1]!;
    if (seen.has(id) || !ID_RE.test(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/** The public chart pages the tracked list is built from: the extensions
 * category hub plus its subcategories' popular sections. */
export const CHART_PAGES: string[] = [
  'https://chromewebstore.google.com/category/extensions',
  'https://chromewebstore.google.com/category/accessibility',
  'https://chromewebstore.google.com/category/blogging',
  'https://chromewebstore.google.com/category/developer-tools',
  'https://chromewebstore.google.com/category/fun',
  'https://chromewebstore.google.com/category/news-weather',
  'https://chromewebstore.google.com/category/photos',
  'https://chromewebstore.google.com/category/productivity',
  'https://chromewebstore.google.com/category/search-tools',
  'https://chromewebstore.google.com/category/shopping',
  'https://chromewebstore.google.com/category/social-communication',
  'https://chromewebstore.google.com/category/sports',
  'https://chromewebstore.google.com/category/tools',
];
