// usage: node scripts/seed.ts <csvPath>
// Reads one extension id per line (blank lines and #-comments ignored) and
// posts them to POST /admin/track in chunks of 500. Uses the CRAWLER_URL and
// ADMIN_TOKEN environment variables.
import { readFileSync } from 'node:fs';

async function main(): Promise<void> {
  const [csvPath] = process.argv.slice(2);
  const crawlerUrl = process.env.CRAWLER_URL;
  const token = process.env.ADMIN_TOKEN;
  if (!csvPath || !crawlerUrl || !token) {
    throw new Error('usage: node scripts/seed.ts <csvPath> (needs CRAWLER_URL and ADMIN_TOKEN env vars)');
  }
  const ids = readFileSync(csvPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const response = await fetch(`${crawlerUrl.replace(/\/$/, '')}/admin/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids: chunk }),
    });
    if (!response.ok) {
      throw new Error(`track failed: ${response.status} ${await response.text()}`);
    }
    const { added } = (await response.json()) as { added: number };
    console.log(`tracked ${added} new ids (${i + chunk.length}/${ids.length})`);
  }
}

await main();
