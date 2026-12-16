import { describe, it, expect } from 'vitest';
import { diffPermissions, type LocalSnapshot } from '../src/index';

const ID = 'a'.repeat(32);
const DETECTED = '2026-12-10T12:00:00.000Z';

function local(overrides: Partial<LocalSnapshot>): LocalSnapshot {
  return {
    id: ID,
    name: 'Some Extension',
    version: '1.0.0',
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

describe('diffPermissions', () => {
  it('detects added permissions and hosts', () => {
    const prev = local({ version: '1.0.0', permissions: ['storage'], hostPermissions: [] });
    const next = local({
      version: '1.1.0',
      permissions: ['storage', 'cookies'],
      hostPermissions: ['<all_urls>'],
    });
    expect(diffPermissions(prev, next, DETECTED)).toEqual({
      extensionId: prev.id,
      fromVersion: '1.0.0',
      toVersion: '1.1.0',
      added: ['cookies'],
      addedHosts: ['<all_urls>'],
      detectedAt: DETECTED,
    });
  });

  it('ignores order and duplicates', () => {
    const prev = local({ permissions: ['storage', 'cookies'] });
    const next = local({ permissions: ['cookies', 'storage', 'storage'] });
    expect(diffPermissions(prev, next, DETECTED)).toBeNull();
  });

  it('ignores removals', () => {
    const prev = local({ permissions: ['storage', 'cookies'] });
    const next = local({ permissions: ['storage'] });
    expect(diffPermissions(prev, next, DETECTED)).toBeNull();
  });

  it('sorts additions', () => {
    const prev = local({ permissions: [] });
    const next = local({ permissions: ['tabs', 'cookies'] });
    expect(diffPermissions(prev, next, DETECTED)?.added).toEqual(['cookies', 'tabs']);
  });
});
