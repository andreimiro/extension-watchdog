import { describe, it, expect } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { PermissionChange } from '@watchdog/core';
import {
  actedCountItem,
  changesItem,
  dismissedItem,
  feedCacheItem,
  findingsItem,
  installedAtItem,
  lastScanAtItem,
  notifiedItem,
  pruneChanges,
  ratingAskItem,
  settingsItem,
  snapshotsItem,
} from '../src/lib/storage';

describe('storage defaults', () => {
  it('reads back the documented defaults', async () => {
    expect(await snapshotsItem.getValue()).toEqual({});
    expect(await changesItem.getValue()).toEqual([]);
    expect(await findingsItem.getValue()).toEqual([]);
    expect(await dismissedItem.getValue()).toEqual([]);
    expect(await notifiedItem.getValue()).toEqual([]);
    expect(await feedCacheItem.getValue()).toBeNull();
    expect(await settingsItem.getValue()).toEqual({ notifications: true });
    expect(await installedAtItem.getValue()).toBeNull();
    expect(await actedCountItem.getValue()).toBe(0);
    expect(await ratingAskItem.getValue()).toEqual({ shownAt: null });
    expect(await lastScanAtItem.getValue()).toBeNull();
  });

  it('stores under the local area and round-trips values', async () => {
    await settingsItem.setValue({ notifications: false });
    expect(await settingsItem.getValue()).toEqual({ notifications: false });
    expect(await fakeBrowser.storage.local.get('settings')).toEqual({
      settings: { notifications: false },
    });

    await dismissedItem.setValue(['abc:owner_changed:2026-12-01T00:00:00.000Z']);
    expect(await dismissedItem.getValue()).toEqual(['abc:owner_changed:2026-12-01T00:00:00.000Z']);
  });
});

describe('pruneChanges', () => {
  const now = new Date('2026-12-16T12:00:00.000Z');
  const change = (detectedAt: string): PermissionChange => ({
    extensionId: 'aaaabbbbccccddddeeeeffffgggghhhh',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    added: ['tabs'],
    addedHosts: [],
    detectedAt,
  });

  it('drops a change detected 91 days ago and keeps one at exactly 90 days', () => {
    const exactly90 = change('2026-09-17T12:00:00.000Z');
    const days91 = change('2026-09-16T12:00:00.000Z');
    expect(pruneChanges([days91, exactly90], now)).toEqual([exactly90]);
  });

  it('keeps a recent change', () => {
    const recent = change('2026-12-15T12:00:00.000Z');
    expect(pruneChanges([recent], now)).toEqual([recent]);
  });
});
