// usage: node scripts/capture-listing.ts <extensionId> <fixtureName>
// Saves the listing HTML and HTTP status sidecar to test/fixtures/listings/,
// fetching with the crawler user agent so the fixture matches production.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_URL = 'https://watchdog.example';
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'listings');

async function main(): Promise<void> {
  const [id, name] = process.argv.slice(2);
  if (!id || !name) {
    throw new Error('usage: node scripts/capture-listing.ts <extensionId> <fixtureName>');
  }
  const response = await fetch(`https://chromewebstore.google.com/detail/${id}`, {
    headers: { 'User-Agent': `ExtensionWatchdogCrawler/1.0 (+${SITE_URL}/methodology)` },
    redirect: 'follow',
  });
  const html = await response.text();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${name}.html`), html);
  writeFileSync(join(outDir, `${name}.status`), String(response.status));
  console.log(`${name}: status ${response.status}, ${html.length} bytes`);
}

await main();
