import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateKeyPair, signFeed } from '@watchdog/core';
import { loadFeed } from '../src/lib/feed-client';
import { feedCacheItem } from '../src/lib/storage';

const sampleJson = readFileSync(
  resolve(process.cwd(), '../../packages/core/fixtures/feed.sample.json'),
  'utf8',
);

let publicKeyHex = '';
let signedBytes: Uint8Array;
let signature = '';

beforeAll(async () => {
  const pair = await generateKeyPair();
  publicKeyHex = pair.publicKeyHex;
  signedBytes = new TextEncoder().encode(sampleJson);
  signature = await signFeed(signedBytes, pair.privateKeyHex);
});

type FetchMock = ReturnType<typeof vi.fn>;

function mockFetch(options: { bytes?: Uint8Array; signature?: string; reject?: boolean }): FetchMock {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (options.reject) throw new Error('network down');
    if (url.endsWith('/v1/feed.json')) {
      return new Response((options.bytes ?? signedBytes) as BodyInit, { status: 200 });
    }
    if (url.endsWith('/v1/feed.json.sig')) {
      return new Response(options.signature ?? signature, { status: 200 });
    }
    return new Response('not found', { status: 404 });
  });
  return fetchMock;
}

const baseUrl = 'https://f.example';

describe('loadFeed', () => {
  it('fetches, verifies and caches a fresh feed', async () => {
    const now = new Date('2026-12-10T12:00:00.000Z');
    const fetchMock = mockFetch({});
    const state = await loadFeed({ fetch: fetchMock as unknown as typeof fetch, baseUrl, publicKeys: [publicKeyHex], now });
    expect(state.status).toBe('ok');
    expect(state.error).toBeNull();
    expect(state.feed?.entries.length).toBe(3);
    expect(state.generatedAt).toBe('2026-12-10T03:00:00.000Z');
    expect(await feedCacheItem.getValue()).toEqual({
      feed: state.feed,
      fetchedAt: now.toISOString(),
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      `${baseUrl}/v1/feed.json`,
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      `${baseUrl}/v1/feed.json.sig`,
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('uses the cache without network within 12 hours', async () => {
    const first = new Date('2026-12-10T12:00:00.000Z');
    await loadFeed({
      fetch: mockFetch({}) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: first,
    });

    const later = new Date('2026-12-10T23:59:00.000Z');
    const fetchMock = mockFetch({});
    const state = await loadFeed({
      fetch: fetchMock as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: later,
    });
    expect(fetchMock).toHaveBeenCalledTimes(0);
    expect(state.status).toBe('ok');
    expect(state.feed?.entries.length).toBe(3);
  });

  it('keeps the cached feed, marks it stale and reports the error when the network fails', async () => {
    const first = new Date('2026-12-10T12:00:00.000Z');
    await loadFeed({
      fetch: mockFetch({}) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: first,
    });

    const later = new Date('2026-12-18T12:00:00.000Z');
    const state = await loadFeed({
      fetch: mockFetch({ reject: true }) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: later,
    });
    expect(state.status).toBe('stale');
    expect(state.error).toContain('network down');
    expect(state.feed?.entries.length).toBe(3);
    expect(await feedCacheItem.getValue()).not.toBeNull();
  });

  it('returns unavailable with no feed on a bad signature and no cache', async () => {
    const now = new Date('2026-12-10T12:00:00.000Z');
    const state = await loadFeed({
      fetch: mockFetch({ signature: 'AAAA' }) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now,
    });
    expect(state.status).toBe('unavailable');
    expect(state.feed).toBeNull();
    expect(state.error).not.toBeNull();
    expect(await feedCacheItem.getValue()).toBeNull();
  });

  it('keeps the cached feed on a bad signature', async () => {
    const first = new Date('2026-12-10T12:00:00.000Z');
    await loadFeed({
      fetch: mockFetch({}) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: first,
    });

    const later = new Date('2026-12-12T12:00:00.000Z');
    const state = await loadFeed({
      fetch: mockFetch({ signature: 'AAAA' }) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: later,
    });
    expect(state.status).toBe('ok');
    expect(state.feed?.entries.length).toBe(3);
    expect(state.error).not.toBeNull();
  });

  it('treats a non-2xx response as a failure', async () => {
    const now = new Date('2026-12-10T12:00:00.000Z');
    const fetchMock = vi.fn(async () => new Response('boom', { status: 500 }));
    const state = await loadFeed({
      fetch: fetchMock as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now,
    });
    expect(state.status).toBe('unavailable');
    expect(state.feed).toBeNull();
    expect(state.error).not.toBeNull();
  });

  it('gives up on a stalled download and keeps the cached feed', async () => {
    const first = new Date('2026-12-10T12:00:00.000Z');
    await loadFeed({
      fetch: mockFetch({}) as unknown as typeof fetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: first,
    });

    // A server that accepts the connection but never responds: only the abort
    // signal ends the request. Without a timeout a scan would hang forever.
    const hangingFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('timeout')));
      })) as unknown as typeof fetch;

    const later = new Date('2026-12-11T12:00:00.000Z');
    const state = await loadFeed({
      fetch: hangingFetch,
      baseUrl,
      publicKeys: [publicKeyHex],
      now: later,
      fetchTimeoutMs: 50,
    });
    expect(state.status).toBe('ok');
    expect(state.feed?.entries.length).toBe(3);
    expect(state.error).not.toBeNull();
  });
});
