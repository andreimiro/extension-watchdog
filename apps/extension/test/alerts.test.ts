import { describe, it, expect } from 'vitest';
import type { Finding } from '@watchdog/core';
import { badgeFor, selectNotifications } from '../src/lib/alerts';

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    key: 'aaa:owner_changed:2026-12-01T00:00:00.000Z',
    extensionId: 'aaaabbbbccccddddeeeeffffgggghhhh',
    extensionName: 'Tab Tidy',
    kind: 'owner_changed',
    severity: 'high',
    title: 'Publisher changed',
    detail: 'Listed publisher changed from "A" to "B" on 2026-12-01.',
    detectedAt: '2026-12-01T00:00:00.000Z',
    storeUrl: 'https://chromewebstore.google.com/detail/aaaabbbbccccddddeeeeffffgggghhhh',
    ...overrides,
  };
}

describe('badgeFor', () => {
  it('counts distinct extensions, not findings', () => {
    const id = 'aaaabbbbccccddddeeeeffffgggghhhh';
    const badge = badgeFor(
      [
        finding({ key: 'k1', extensionId: id, severity: 'high' }),
        finding({ key: 'k2', extensionId: id, severity: 'critical' }),
      ],
      new Set(),
    );
    expect(badge).toEqual({ text: '1', color: '#B42318' });
  });

  it('is empty with no findings', () => {
    expect(badgeFor([], new Set()).text).toBe('');
  });

  it('ignores medium, info and dismissed findings', () => {
    const badge = badgeFor(
      [
        finding({ key: 'k1', severity: 'medium' }),
        finding({ key: 'k2', severity: 'info' }),
        finding({ key: 'k3', severity: 'high' }),
      ],
      new Set(['k3']),
    );
    expect(badge.text).toBe('');
  });

  it('counts two distinct extensions as 2', () => {
    const badge = badgeFor(
      [
        finding({ key: 'k1', extensionId: 'aaaabbbbccccddddeeeeffffgggghhhh' }),
        finding({ key: 'k2', extensionId: 'bbbbccccddddeeeeffffgggghhhhiiii' }),
      ],
      new Set(),
    );
    expect(badge.text).toBe('2');
  });
});

describe('selectNotifications', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');

  it('returns one notification per alert for 2 alerts', () => {
    const alerts = [
      finding({ key: 'k1', title: 'Publisher changed', detail: 'Detail one.' }),
      finding({ key: 'k2', title: 'Removed from the Chrome Web Store', detail: 'Detail two.' }),
    ];
    const specs = selectNotifications(alerts, now);
    expect(specs).toEqual([
      { id: 'k1', title: 'Publisher changed', message: 'Tab Tidy: Detail one.' },
      { id: 'k2', title: 'Removed from the Chrome Web Store', message: 'Tab Tidy: Detail two.' },
    ]);
  });

  it('returns 3 individual notifications at exactly the max', () => {
    const alerts = Array.from({ length: 3 }, (_, i) => finding({ key: `k${i}` }));
    expect(selectNotifications(alerts, now)).toHaveLength(3);
  });

  it('collapses 5 alerts across 5 extensions into one summary', () => {
    const alphabet = 'abcdefghijklmnop';
    const alerts = Array.from({ length: 5 }, (_, i) =>
      finding({ key: `k${i}`, extensionId: `${alphabet[i]!.repeat(32)}` }),
    );
    const specs = selectNotifications(alerts, now);
    expect(specs).toEqual([
      {
        id: `summary:${now.toISOString()}`,
        title: 'Extension Watchdog',
        message: '5 extensions need your attention.',
      },
    ]);
  });

  it('summary counts distinct extensions, singular form for one', () => {
    const alerts = Array.from({ length: 5 }, (_, i) => finding({ key: `k${i}`, extensionId: 'aaaabbbbccccddddeeeeffffgggghhhh' }));
    expect(selectNotifications(alerts, now)[0]!.message).toBe('1 extension needs your attention.');
  });

  it('returns nothing for no alerts', () => {
    expect(selectNotifications([], now)).toEqual([]);
  });
});
