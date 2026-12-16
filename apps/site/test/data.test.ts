import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { StoreSnapshot } from '@watchdog/core';
import { loadSiteData } from '../src/lib/data';
import { makeFixtures } from './fixtures/make-fixtures';

const TAB_ID = 'aaaabbbbccccddddeeeeffffgggghhhh';

/**
 * Serves the fixture directory over a fake network: the feed files succeed and
 * history requests return the given status.
 */
function fetchFromDir(dir: string, historyStatus: number): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === 'https://feed.example/v1/feed.json') {
      const bytes = await readFile(path.join(dir, 'v1', 'feed.json'));
      return new Response(new Uint8Array(bytes), { status: 200 });
    }
    if (url === 'https://feed.example/v1/feed.json.sig') {
      const signature = await readFile(path.join(dir, 'v1', 'feed.json.sig'), 'utf8');
      return new Response(signature, { status: 200 });
    }
    if (url.startsWith('https://feed.example/v1/history/')) {
      return new Response(null, { status: historyStatus });
    }
    return new Response(null, { status: 404 });
  }) as typeof fetch;
}

describe('loadSiteData', () => {
  let dir: string;
  let publicKeyHex: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'site-data-'));
    ({ publicKeyHex } = await makeFixtures(dir));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('loads the signed fixture feed with 3 entries and history for Tab Tidy only', async () => {
    const data = await loadSiteData({
      source: { kind: 'fixture', dir },
      publicKeys: [publicKeyHex],
      fetch,
      eligibleOnly: () => true,
    });

    expect(data.feed.entries.map((entry) => entry.name)).toEqual([
      'Tab Tidy',
      'Color Picker Pro',
      'Old Coupons',
    ]);
    expect(data.feed.incidents).toHaveLength(1);
    expect([...data.history.keys()]).toEqual([TAB_ID]);
    const history = data.history.get(TAB_ID) as StoreSnapshot[];
    expect(history.map((snapshot) => snapshot.publisher.name)).toEqual([
      'Jane Dev',
      'New Owner LLC',
    ]);
  });

  it('rejects a tampered feed with the signature error', async () => {
    const feedPath = path.join(dir, 'v1', 'feed.json');
    const bytes = await readFile(feedPath);
    bytes[0] = bytes[0] === 0x7b ? 0x20 : 0x7b;
    await writeFile(feedPath, bytes);

    await expect(
      loadSiteData({
        source: { kind: 'fixture', dir },
        publicKeys: [publicKeyHex],
        fetch,
        eligibleOnly: () => true,
      }),
    ).rejects.toThrow('Feed signature verification failed');
  });

  it('remote source: a 404 history file leaves no map entry', async () => {
    const data = await loadSiteData({
      source: { kind: 'remote', baseUrl: 'https://feed.example' },
      publicKeys: [publicKeyHex],
      fetch: fetchFromDir(dir, 404),
      eligibleOnly: (entry) => entry.id === TAB_ID,
    });

    expect(data.feed.entries).toHaveLength(3);
    expect(data.history.size).toBe(0);
  });

  it('remote source: a 500 history file rejects', async () => {
    await expect(
      loadSiteData({
        source: { kind: 'remote', baseUrl: 'https://feed.example' },
        publicKeys: [publicKeyHex],
        fetch: fetchFromDir(dir, 500),
        eligibleOnly: (entry) => entry.id === TAB_ID,
      }),
    ).rejects.toThrow();
  });
});
