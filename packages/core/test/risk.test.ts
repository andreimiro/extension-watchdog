import { describe, it, expect } from 'vitest';
import {
  parseFeed,
  assess,
  overallStatus,
  findingKey,
  type Feed,
  type LocalSnapshot,
  type PermissionChange,
} from '../src/index';
import sampleFeed from '../fixtures/feed.sample.json';

const now = new Date('2026-12-10T12:00:00.000Z');
const feed: Feed = parseFeed(sampleFeed);

const TAB_TIDY = 'aaaabbbbccccddddeeeeffffgggghhhh';
const COLOR_PICKER = 'bbbbccccddddeeeeffffgggghhhhiiii';
const OLD_COUPONS = 'ccccddddeeeeffffgggghhhhiiiijjjj';

function local(overrides: Partial<LocalSnapshot>): LocalSnapshot {
  return {
    id: TAB_TIDY,
    name: 'Tab Tidy',
    version: '2.4.0',
    enabled: true,
    installType: 'normal',
    mayDisable: true,
    fromStore: true,
    permissions: [],
    hostPermissions: [],
    seenAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function entryFor(id: string) {
  return feed.entries.find((e) => e.id === id);
}

function assessOne(snapshot: LocalSnapshot, at = now, localChanges: PermissionChange[] = []) {
  return assess({ local: snapshot, entry: entryFor(snapshot.id), localChanges, incidents: feed.incidents, now: at });
}

describe('assess', () => {
  it('owner change plus feed permissions', () => {
    const findings = assessOne(local({ version: '2.4.0' }));
    expect(findings.length).toBe(1);
    const finding = findings[0]!;
    expect(finding.kind).toBe('owner_changed_with_permissions');
    expect(finding.severity).toBe('high');
    expect(finding.title).toBe('Publisher changed, then asked for more access');
    expect(finding.detail).toBe(
      'Listed publisher changed from "Jane Dev" to "New Owner LLC" on 2026-11-20. Version 2.4.0 added: cookies, <all_urls>.',
    );
    expect(finding.key).toBe(
      `${TAB_TIDY}:owner_changed_with_permissions:2026-11-20T03:00:00.000Z`,
    );
  });

  it('owner change alone', () => {
    const findings = assessOne(local({ version: '2.3.0' }));
    expect(findings.length).toBe(1);
    const finding = findings[0]!;
    expect(finding.kind).toBe('owner_changed');
    expect(finding.severity).toBe('medium');
    expect(finding.detail).toBe('Listed publisher changed from "Jane Dev" to "New Owner LLC" on 2026-11-20.');
  });

  it('window boundary', () => {
    const at180 = new Date('2027-05-19T03:00:00.000Z');
    const at181 = new Date('2027-05-20T03:00:00.000Z');
    expect(assessOne(local({ version: '2.3.0' }), at180).map((f) => f.kind)).toEqual(['owner_changed']);
    expect(assessOne(local({ version: '2.3.0' }), at181)).toEqual([]);
  });

  it('rating drop', () => {
    const findings = assessOne(local({ id: COLOR_PICKER, name: 'Color Picker Pro', version: '5.0.1' }));
    expect(findings.length).toBe(1);
    const finding = findings[0]!;
    expect(finding.kind).toBe('rating_drop');
    expect(finding.severity).toBe('medium');
    expect(finding.detail).toBe('Recent reviews average 2.1 stars, versus 4.4 overall (57 new ratings).');
  });

  it('removed plus incident', () => {
    const findings = assessOne(local({ id: OLD_COUPONS, name: 'Old Coupons', version: '1.9.0' }));
    expect(findings.map((f) => f.kind)).toEqual(['incident', 'removed_from_store']);
    const [incident, removed] = findings;
    expect(incident!.severity).toBe('critical');
    expect(incident!.title).toBe('Coupon extensions injected affiliate links');
    expect(incident!.detail).toBe(
      'Researchers reported that several coupon extensions rewrote shopping links to earn affiliate commission.',
    );
    expect(removed!.severity).toBe('high');
    expect(removed!.detail).toBe('No longer listed on the Chrome Web Store as of 2026-12-05.');
  });

  it('local sensitive change without feed', () => {
    const change: PermissionChange = {
      extensionId: TAB_TIDY,
      fromVersion: '1.0.0',
      toVersion: '1.1.0',
      added: ['tabs'],
      addedHosts: [],
      detectedAt: '2026-12-09T00:00:00.000Z',
    };
    const findings = assess({ local: local({}), entry: undefined, localChanges: [change], incidents: [], now });
    expect(findings.length).toBe(1);
    expect(findings[0]!.kind).toBe('permissions_expanded_sensitive');
    expect(findings[0]!.severity).toBe('medium');
    expect(findings[0]!.detail).toBe('Version 1.1.0 added: tabs.');

    const benign = assess({
      local: local({}),
      entry: undefined,
      localChanges: [{ ...change, added: ['alarms'] }],
      incidents: [],
      now,
    });
    expect(benign.length).toBe(1);
    expect(benign[0]!.kind).toBe('permissions_changed');
    expect(benign[0]!.severity).toBe('info');
  });

  it('not from store', () => {
    const sideload = assess({ local: local({ fromStore: false, installType: 'sideload' }), entry: undefined, localChanges: [], incidents: [], now });
    expect(sideload.length).toBe(1);
    expect(sideload[0]!.kind).toBe('not_from_store');
    expect(sideload[0]!.severity).toBe('info');
    expect(sideload[0]!.detail).toBe('Installed from outside the Chrome Web Store (sideload).');

    const admin = assess({ local: local({ fromStore: false, installType: 'admin' }), entry: undefined, localChanges: [], incidents: [], now });
    expect(admin).toEqual([]);
  });
});

describe('findingKey', () => {
  it('joins id, kind and detectedAt', () => {
    expect(findingKey('abc', 'rating_drop', '2026-12-01T00:00:00.000Z')).toBe(
      'abc:rating_drop:2026-12-01T00:00:00.000Z',
    );
  });
});

describe('overallStatus', () => {
  const base = {
    extensionId: TAB_TIDY,
    extensionName: 'Tab Tidy',
    title: 't',
    detail: 'd',
    detectedAt: '2026-12-01T00:00:00.000Z',
    storeUrl: 'https://chromewebstore.google.com/detail/x',
  };
  const info = { ...base, key: 'k-info', kind: 'permissions_changed' as const, severity: 'info' as const };
  const medium = { ...base, key: 'k-medium', kind: 'rating_drop' as const, severity: 'medium' as const };
  const critical = { ...base, key: 'k-critical', kind: 'incident' as const, severity: 'critical' as const };

  it('none is ok', () => {
    expect(overallStatus([], new Set())).toBe('ok');
  });
  it('takes the worst severity', () => {
    expect(overallStatus([info, medium], new Set())).toBe('medium');
  });
  it('ignores dismissed findings', () => {
    expect(overallStatus([critical, info], new Set([critical.key]))).toBe('info');
  });
});
