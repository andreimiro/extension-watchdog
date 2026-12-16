import { describe, expect, it } from 'vitest';
import type { ParsedListing } from '../src/listing';
import { parseListing } from '../src/listing';
import noEmailExpected from './fixtures/listings/no-email.expected.json';
import noEmailHtml from './fixtures/listings/no-email.html?raw';
import removedExpected from './fixtures/listings/removed.expected.json';
import removedHtml from './fixtures/listings/removed.html?raw';
import removedStatus from './fixtures/listings/removed.status?raw';
import smallExpected from './fixtures/listings/small.expected.json';
import smallHtml from './fixtures/listings/small.html?raw';
import verifiedFeaturedExpected from './fixtures/listings/verified-featured.expected.json';
import verifiedFeaturedHtml from './fixtures/listings/verified-featured.html?raw';

describe('parseListing', () => {
  it('parses the verified-featured fixture', () => {
    expect(parseListing(verifiedFeaturedHtml)).toEqual(verifiedFeaturedExpected);
  });

  it('parses the no-email fixture (a minimal publisher record)', () => {
    expect(parseListing(noEmailHtml)).toEqual(noEmailExpected);
  });

  it('parses the small fixture (under 1,000 users, no ratings)', () => {
    expect(parseListing(smallHtml)).toEqual(smallExpected);
  });

  it('marks the removed fixture as not available even though it answers 200', () => {
    expect(removedStatus.trim()).toBe('200');
    expect(parseListing(removedHtml)).toEqual(removedExpected);
  });

  it('returns all-null fields for an empty page without throwing', () => {
    expect(parseListing('<html></html>')).toEqual({
      notAvailable: false,
      name: null,
      publisher: null,
      users: null,
      rating: null,
      ratingCount: null,
      featured: false,
      version: null,
    });
  });

  it('handles a publisher without an email (synthetic chunk)', () => {
    // Every live listing sampled in December 2026 carries a contact email
    // (the store requires one), so this shape is exercised synthetically.
    const item: unknown[] = [
      'aaaaaaaaaaaaaaaaaaaaaaaa',
      'icon-url',
      'Some Extension',
      4.321,
      120,
      'icon2-url',
      'A description.',
      'https://dev.example/',
      null,
      null,
      null,
      ['productivity/tools', null, 5],
      null,
      null,
      500,
      null,
      null,
      [0, 0],
      'manifest-placeholder',
      'Some Extension',
    ];
    const publisherBlock: unknown[] = [
      null,
      null,
      null,
      null,
      null,
      'Dev Name',
      null,
      null,
      null,
      null,
      'publisher-id',
    ];
    const detail: unknown[] = [
      item,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      publisherBlock,
      null,
      null,
      '1.2.3',
    ];
    while (detail.length < 40) detail.push(null);
    const html = `<html><script>AF_initDataCallback({key: 'ds:0', data:${JSON.stringify(detail)}});</script></html>`;
    const expected: ParsedListing = {
      notAvailable: false,
      name: 'Some Extension',
      publisher: {
        name: 'Dev Name',
        website: 'https://dev.example/',
        email: null,
        verified: false,
      },
      users: 500,
      rating: 4.3,
      ratingCount: 120,
      featured: false,
      version: '1.2.3',
    };
    expect(parseListing(html)).toEqual(expected);
  });
});
