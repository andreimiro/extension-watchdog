import type { PublisherInfo, StoreSnapshot } from '@watchdog/core';
import { describe, expect, it } from 'vitest';
import { detectSignals, samePublisher } from '../src/signals';

const NOW = new Date('2026-12-16T12:00:00.000Z');

function publisher(overrides: Partial<PublisherInfo> = {}): PublisherInfo {
  return { name: 'Jane Dev', website: 'https://janedev.example', email: 'jane@janedev.example', verified: true, ...overrides };
}

function snapshot(overrides: Partial<StoreSnapshot> = {}): StoreSnapshot {
  return {
    capturedAt: '2026-12-01T00:00:00.000Z',
    version: '1.0.0',
    publisher: publisher(),
    users: 1000,
    rating: 4.5,
    ratingCount: 100,
    featured: false,
    permissions: ['storage'],
    hostPermissions: [],
    listed: true,
    ...overrides,
  };
}

describe('samePublisher', () => {
  it('ignores case and extra whitespace in names', () => {
    expect(samePublisher(publisher({ name: 'Jane Dev ' }), publisher({ name: 'jane  dev' }))).toBe(true);
  });

  it('ignores www. and paths in websites', () => {
    expect(
      samePublisher(publisher({ website: 'https://www.janedev.example/about' }), publisher({ website: 'https://janedev.example' })),
    ).toBe(true);
  });

  it('treats a null email on one side as unchanged', () => {
    expect(samePublisher(publisher({ email: null }), publisher())).toBe(true);
  });

  it('detects a changed website host', () => {
    expect(samePublisher(publisher({ website: 'https://janedev.example' }), publisher({ website: 'https://acme.example' }))).toBe(false);
  });

  it('detects a changed email', () => {
    expect(samePublisher(publisher({ email: 'a@janedev.example' }), publisher({ email: 'b@janedev.example' }))).toBe(false);
  });
});

describe('detectSignals', () => {
  it('emits one owner_changed with from and to on a name change', () => {
    const prev = snapshot();
    const next = snapshot({ publisher: publisher({ name: 'Acme Ltd' }) });
    expect(detectSignals(prev, next, { ratingBaseline: null, lastRatingDropAt: null, now: NOW })).toEqual([
      {
        kind: 'owner_changed',
        detectedAt: NOW.toISOString(),
        from: prev.publisher,
        to: next.publisher,
      },
    ]);
  });

  it('emits permissions_added with permissions then hosts when a new version adds them', () => {
    const prev = snapshot({ version: '1.0', permissions: ['storage'], hostPermissions: [] });
    const next = snapshot({ version: '1.1', permissions: ['storage', 'cookies'], hostPermissions: ['<all_urls>'] });
    expect(detectSignals(prev, next, { ratingBaseline: null, lastRatingDropAt: null, now: NOW })).toEqual([
      {
        kind: 'permissions_added',
        detectedAt: NOW.toISOString(),
        version: '1.1',
        added: ['cookies', '<all_urls>'],
      },
    ]);
  });

  it('emits nothing when the version is unchanged but permissions differ', () => {
    const prev = snapshot({ version: '1.0', permissions: ['storage'] });
    const next = snapshot({ version: '1.0', permissions: ['storage', 'cookies'] });
    expect(detectSignals(prev, next, { ratingBaseline: null, lastRatingDropAt: null, now: NOW })).toEqual([]);
  });

  it('emits nothing without a previous snapshot', () => {
    expect(detectSignals(null, snapshot(), { ratingBaseline: null, lastRatingDropAt: null, now: NOW })).toEqual([]);
  });

  it('emits rating_drop when recent reviews collapsed', () => {
    const baseline = snapshot({ rating: 4.6, ratingCount: 200 });
    const next = snapshot({ rating: 3.9, ratingCount: 300 });
    expect(detectSignals(snapshot(), next, { ratingBaseline: baseline, lastRatingDropAt: null, now: NOW })).toEqual([
      {
        kind: 'rating_drop',
        detectedAt: NOW.toISOString(),
        recentRating: 2.5,
        listedRating: 3.9,
        recentCount: 100,
      },
    ]);
  });

  it('suppresses rating_drop within 30 days of the last one', () => {
    const baseline = snapshot({ rating: 4.6, ratingCount: 200 });
    const next = snapshot({ rating: 3.9, ratingCount: 300 });
    const lastRatingDropAt = new Date(NOW.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();
    expect(
      detectSignals(snapshot(), next, { ratingBaseline: baseline, lastRatingDropAt, now: NOW }),
    ).toEqual([]);
  });

  it('emits nothing when nothing changed', () => {
    const prev = snapshot();
    const next = snapshot({ capturedAt: NOW.toISOString() });
    expect(detectSignals(prev, next, { ratingBaseline: prev, lastRatingDropAt: null, now: NOW })).toEqual([]);
  });
});
