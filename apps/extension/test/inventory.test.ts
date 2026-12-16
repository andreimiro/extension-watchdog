import { describe, it, expect, vi } from 'vitest';
import { STORE_UPDATE_URL } from '@watchdog/core';
import { readInventory, toLocalSnapshot, type ManagementInfo } from '../src/lib/inventory';

const seenAt = '2026-12-10T12:00:00.000Z';

function info(overrides: Partial<ManagementInfo> = {}): ManagementInfo {
  return {
    id: 'aaaabbbbccccddddeeeeffffgggghhhh',
    name: 'Tab Tidy',
    version: '2.4.0',
    enabled: true,
    type: 'extension',
    installType: 'normal',
    updateUrl: STORE_UPDATE_URL,
    permissions: ['storage'],
    hostPermissions: [],
    mayDisable: true,
    ...overrides,
  };
}

describe('toLocalSnapshot', () => {
  it('marks a Chrome Web Store install as fromStore', () => {
    expect(toLocalSnapshot(info({ updateUrl: `${STORE_UPDATE_URL}` }), seenAt).fromStore).toBe(true);
  });

  it('marks a missing updateUrl as not from the store', () => {
    expect(toLocalSnapshot(info({ updateUrl: undefined }), seenAt).fromStore).toBe(false);
  });

  it('maps an unknown installType to other', () => {
    expect(toLocalSnapshot(info({ installType: 'weird' }), seenAt).installType).toBe('other');
  });

  it('keeps the known install types and copies the fields', () => {
    const snapshot = toLocalSnapshot(
      info({ installType: 'sideload', permissions: ['tabs'], hostPermissions: ['https://a.example/*'] }),
      seenAt,
    );
    expect(snapshot).toEqual({
      id: 'aaaabbbbccccddddeeeeffffgggghhhh',
      name: 'Tab Tidy',
      version: '2.4.0',
      enabled: true,
      installType: 'sideload',
      mayDisable: true,
      fromStore: true,
      permissions: ['tabs'],
      hostPermissions: ['https://a.example/*'],
      seenAt,
    });
    expect(toLocalSnapshot(info({ installType: 'admin' }), seenAt).installType).toBe('admin');
    expect(toLocalSnapshot(info({ installType: 'development' }), seenAt).installType).toBe('development');
  });

  it('does not treat a lookalike update URL as the store', () => {
    expect(
      toLocalSnapshot(info({ updateUrl: 'https://clients2.google.com.evil.example/service/update2/crx' }), seenAt)
        .fromStore,
    ).toBe(false);
  });
});

describe('readInventory', () => {
  const selfId = 'ppppoooooonnnnmmmmllllkkkkjjjjiiii';

  it('drops itself, themes and hosted apps, keeps extensions, sorted by name', async () => {
    const getAll = vi.fn().mockResolvedValue([
      info({ id: selfId, name: 'Extension Watchdog' }),
      info({ id: 'bbb', name: 'Zeta', type: 'extension' }),
      info({ id: 'ccc', name: 'A theme', type: 'theme' }),
      info({ id: 'ddd', name: 'An app', type: 'hosted_app' }),
      info({ id: 'eee', name: 'Alpha', type: 'extension' }),
    ]);
    const snapshots = await readInventory(getAll, selfId, seenAt);
    expect(snapshots.map((s) => s.name)).toEqual(['Alpha', 'Zeta']);
    expect(snapshots.map((s) => s.id)).toEqual(['eee', 'bbb']);
  });

  it('calls getAll once', async () => {
    const getAll = vi.fn().mockResolvedValue([]);
    await readInventory(getAll, selfId, seenAt);
    expect(getAll).toHaveBeenCalledTimes(1);
  });
});
