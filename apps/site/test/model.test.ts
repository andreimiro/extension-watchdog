import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import type { Feed, Incident, StoreSnapshot } from '@watchdog/core';
import { extensionPageModel, incidentPageModel, isEligible, slugify } from '../src/lib/model';
import { TAB_TIDY_HISTORY } from './fixtures/make-fixtures';

const feed = JSON.parse(
  await readFile(
    new URL('../../../packages/core/fixtures/feed.sample.json', import.meta.url),
    'utf8',
  ),
) as Feed;
const tabTidy = feed.entries[0]!;
const colorPicker = feed.entries[1]!;
const oldCoupons = feed.entries[2]!;

describe('slugify', () => {
  it('slugs a plain name', () => {
    expect(slugify('Tab Tidy')).toBe('tab-tidy');
  });

  it('strips accents and symbols', () => {
    expect(slugify('Ünïcode 😀 Tööl')).toBe('unicode-tool');
  });

  it('falls back when nothing remains', () => {
    expect(slugify('😀')).toBe('extension');
  });
});

describe('isEligible', () => {
  it('requires at least 10,000 users', () => {
    const small = { ...tabTidy, latest: { ...tabTidy.latest, users: 9999 } };
    expect(isEligible(small, feed)).toBe(false);
    const atLimit = { ...tabTidy, latest: { ...tabTidy.latest, users: 10000 } };
    expect(isEligible(atLimit, feed)).toBe(true);
  });

  it('accepts an entry named in an incident even below the user limit', () => {
    const small = { ...tabTidy, latest: { ...tabTidy.latest, users: 9999 } };
    const incidents: Incident[] = [
      { ...feed.incidents[0]!, extensionIds: [tabTidy.id] },
    ];
    expect(isEligible(small, { ...feed, incidents })).toBe(true);
  });
});

describe('extensionPageModel', () => {
  it('carries the latest snapshot facts', () => {
    const model = extensionPageModel(tabTidy, undefined, feed.incidents);
    expect(model.title).toBe('Is Tab Tidy safe? Ownership, permission and rating history');
    expect(model.description).toBe(
      'Dated facts about Tab Tidy: who publishes it, what it can access, and how that changed. Last checked 2026-12-10.',
    );
    expect(model.lastChecked).toBe('2026-12-10');
    expect(model.publisher.name).toBe('New Owner LLC');
    expect(model.users).toBe(250000);
    expect(model.rating).toBe(4.1);
    expect(model.ratingCount).toBe(3200);
    expect(model.version).toBe('2.4.0');
    expect(model.listed).toBe(true);
    expect(model.slug).toBe('tab-tidy');
    expect(model.path).toBe(`/extensions/${tabTidy.id}/tab-tidy/`);
  });

  it('builds the timeline from feed signals when there is no history', () => {
    const model = extensionPageModel(tabTidy, undefined, []);
    expect(model.timeline.map((item) => item.text)).toEqual([
      'Version 2.4.0 added: cookies, <all_urls>.',
      'The listed publisher changed from "Jane Dev" to "New Owner LLC".',
    ]);
    expect(model.timeline.map((item) => item.date)).toEqual(['2026-11-25', '2026-11-20']);
  });

  it('builds the timeline from history without duplicating feed signals', () => {
    const history: StoreSnapshot[] = TAB_TIDY_HISTORY;
    const model = extensionPageModel(tabTidy, history, []);
    expect(model.timeline.map((item) => item.text)).toEqual([
      'The listed publisher changed from "Jane Dev" to "New Owner LLC".',
      'Version 2.4.0 added: cookies, <all_urls>.',
      'First seen by Watchdog (version 2.3.0).',
    ]);
    expect(model.timeline.map((item) => item.date)).toEqual(['2026-11-25', '2026-11-25', '2026-11-19']);
  });

  it('adds rating drops from the feed', () => {
    const model = extensionPageModel(colorPicker, undefined, []);
    expect(model.timeline[0]!.text).toBe(
      'Recent reviews averaged 2.1 stars against 4.4 overall (57 new ratings).',
    );
    expect(model.timeline[0]!.date).toBe('2026-12-01');
  });

  it('flags permissions and orders them broad, sensitive, then alphabetical', () => {
    const model = extensionPageModel(tabTidy, undefined, []);
    expect(model.permissions.map((permission) => permission.name)).toEqual([
      '<all_urls>',
      'cookies',
      'storage',
    ]);
    expect(model.permissions.map((permission) => permission.flag)).toEqual([
      'broad',
      'sensitive',
      null,
    ]);
  });

  it('models a removed extension with its incident', () => {
    const model = extensionPageModel(oldCoupons, undefined, feed.incidents);
    expect(model.listed).toBe(false);
    expect(model.timeline.map((item) => item.text)).toEqual([
      'No longer listed on the Chrome Web Store.',
    ]);
    expect(model.timeline.map((item) => item.date)).toEqual(['2026-12-05']);
    expect(model.incidents).toEqual([
      {
        id: '2026-12-coupon-affiliate-injection',
        title: 'Coupon extensions injected affiliate links',
        path: '/incidents/2026-12-coupon-affiliate-injection/',
      },
    ]);
  });
});

describe('incidentPageModel', () => {
  it('models an incident with its affected extensions', () => {
    const incident = incidentPageModel(feed.incidents[0]!, feed);
    expect(incident.title).toBe('Coupon extensions injected affiliate links');
    expect(incident.date).toBe('2026-12-06');
    expect(incident.path).toBe('/incidents/2026-12-coupon-affiliate-injection/');
    expect(incident.summary).toBe(
      'Researchers reported that several coupon extensions rewrote shopping links to earn affiliate commission.',
    );
    expect(incident.sourceUrls).toEqual(['https://example.com/coupon-report']);
    expect(incident.affected).toEqual([
      {
        id: oldCoupons.id,
        name: 'Old Coupons',
        path: `/extensions/${oldCoupons.id}/old-coupons/`,
      },
    ]);
  });
});
