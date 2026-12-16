import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateKeyPair, signFeed, type HistoryFile } from '@watchdog/core';

export const TAB_TIDY_ID = 'aaaabbbbccccddddeeeeffffgggghhhh';

const SAMPLE_FEED_URL = new URL('../../../../packages/core/fixtures/feed.sample.json', import.meta.url);

/** The Tab Tidy history: Jane Dev's 2.3.0, then the new owner's 2.4.0 adding cookies and <all_urls>. */
export const TAB_TIDY_HISTORY: HistoryFile['snapshots'] = [
  {
    capturedAt: '2026-11-19T03:00:00.000Z',
    version: '2.3.0',
    publisher: {
      name: 'Jane Dev',
      website: 'https://janedev.example',
      email: 'jane@janedev.example',
      verified: true,
    },
    users: 250000,
    rating: 4.3,
    ratingCount: 3100,
    featured: false,
    permissions: ['storage'],
    hostPermissions: [],
    listed: true,
  },
  {
    capturedAt: '2026-11-25T03:00:00.000Z',
    version: '2.4.0',
    publisher: {
      name: 'New Owner LLC',
      website: 'https://newowner.example',
      email: 'ops@newowner.example',
      verified: false,
    },
    users: 250000,
    rating: 4.1,
    ratingCount: 3200,
    featured: false,
    permissions: ['storage', 'cookies'],
    hostPermissions: ['<all_urls>'],
    listed: true,
  },
];

/**
 * Writes the core sample feed, signed with a fresh key, plus a two-snapshot
 * history file for Tab Tidy, laid out like the public feed URLs:
 * {dir}/v1/feed.json, {dir}/v1/feed.json.sig, {dir}/v1/history/{id}.json.
 */
export async function makeFixtures(dir: string): Promise<{ publicKeyHex: string }> {
  const feed = new Uint8Array(await readFile(SAMPLE_FEED_URL));
  const { privateKeyHex, publicKeyHex } = await generateKeyPair();
  const signature = await signFeed(feed, privateKeyHex);

  const history: HistoryFile = {
    id: TAB_TIDY_ID,
    snapshots: TAB_TIDY_HISTORY,
  };

  await mkdir(path.join(dir, 'v1', 'history'), { recursive: true });
  await writeFile(path.join(dir, 'v1', 'feed.json'), feed);
  await writeFile(path.join(dir, 'v1', 'feed.json.sig'), signature);
  await writeFile(
    path.join(dir, 'v1', 'history', `${TAB_TIDY_ID}.json`),
    JSON.stringify(history),
  );

  return { publicKeyHex };
}
