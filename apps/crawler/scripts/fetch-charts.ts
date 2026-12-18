// usage: node scripts/fetch-charts.ts [csvPath]
// Builds the tracked list (roadmap P2.1) from the Chrome Web Store's public
// category pages. One page per second with the crawler user agent, extracts
// extension ids, and merges them into the CSV: existing ids keep their order,
// new ids are appended, #-comment lines are preserved. Read-only and polite;
// the crawler itself later enriches each id with users from its own listing
// crawl, so the CSV stays one id per line (compatible with scripts/seed.ts).
import { readFileSync, writeFileSync } from 'node:fs';
import { CHART_PAGES, extractExtensionIds } from '../src/charts.ts';

const siteUrl = process.env.SITE_URL ?? 'https://watchdog.example';
const CRAWLER_UA = `ExtensionWatchdogCrawler/1.0 (+${siteUrl}/methodology)`;
const FETCH_INTERVAL_MS = 1000;

function readExistingIds(csvPath: string): { commentLines: string[]; ids: string[] } {
  let content = '';
  try {
    content = readFileSync(csvPath, 'utf8');
  } catch {
    return { commentLines: [], ids: [] };
  }
  const commentLines: string[] = [];
  const ids: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) commentLines.push(trimmed);
    else if (trimmed.length > 0) ids.push(trimmed);
  }
  return { commentLines, ids };
}

async function main(): Promise<void> {
  const csvPath = process.argv[2] ?? 'tracked.csv';
  const { commentLines, ids } = readExistingIds(csvPath);
  const seen = new Set(ids);

  for (const [index, url] of CHART_PAGES.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, FETCH_INTERVAL_MS));
    let html: string;
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': CRAWLER_UA },
        redirect: 'follow',
        signal: AbortSignal.timeout(15_000),
      });
      if (response.url.includes('consent.google.com')) {
        // Google's regional consent wall (EU networks). We do not bypass it:
        // the page is skipped and the production worker (non-EU colos)
        // collects it instead.
        console.warn(`skip ${url}: redirected to Google's consent wall from this network`);
        continue;
      }
      if (!response.ok) {
        console.error(`skip ${url}: store answered ${response.status}`);
        continue;
      }
      html = await response.text();
    } catch (err) {
      console.error(`skip ${url}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    const found = extractExtensionIds(html);
    let added = 0;
    for (const id of found) {
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      added += 1;
    }
    console.log(`${url}: ${found.length} ids on page, ${added} new (total ${ids.length})`);
  }

  const fetchedAt = new Date().toISOString().slice(0, 10);
  const header = commentLines.length > 0 ? commentLines : ['# Tracked Chrome Web Store ids (roadmap P2.1)'];
  writeFileSync(csvPath, `${[...header, `# extended ${fetchedAt} from public category charts`].join('\n')}\n${ids.join('\n')}\n`, 'utf8');
  console.log(`wrote ${ids.length} ids to ${csvPath}`);
}

await main();
