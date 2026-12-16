import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { STORE_UPDATE_URL, generateKeyPair, signFeed } from '@watchdog/core';
import type { AppConfig } from '../src/config';
import type { ManagementInfo } from '../src/lib/inventory';
import { runScan, type ScanDeps } from '../src/lib/scan';
import {
  dismissedItem,
  findingsItem,
  lastScanAtItem,
  notifiedItem,
  snapshotsItem,
} from '../src/lib/storage';

const TAB_TIDY = 'aaaabbbbccccddddeeeeffffgggghhhh';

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

const now = () => new Date('2026-12-10T12:00:00.000Z');

const config: AppConfig = {
  feedBaseUrl: 'https://f.example',
  feedPublicKeys: [],
  supportEmail: 'support@watchdog.example',
  teamApiBase: '',
};

function feedFetch() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/v1/feed.json')) return new Response(signedBytes as BodyInit, { status: 200 });
    if (url.endsWith('/v1/feed.json.sig')) return new Response(signature, { status: 200 });
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;
}

function info(overrides: Partial<ManagementInfo> = {}): ManagementInfo {
  return {
    id: 'eeeebbbbccccddddeeeeffffgggghhhh',
    name: 'Some Extension',
    version: '1.0.0',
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

function deps(getAll: () => Promise<ManagementInfo[]>): ScanDeps {
  return {
    getAll,
    selfId: 'ppppoooooonnnnmmmmllllkkkkjjjjiiii',
    fetch: feedFetch(),
    config: { ...config, feedPublicKeys: [publicKeyHex] },
    now,
  };
}

function idFor(index: number): string {
  const alphabet = 'abcdefghijklmnop';
  const suffix = index.toString().padStart(4, '0').split('').map((digit) => alphabet[Number(digit)]).join('');
  return `bbbbbbbbbbbbbbbbbbbbbbbbbbbb${suffix}`.slice(0, 32);
}

describe('runScan', () => {
  it('first run is a silent baseline', async () => {
    const inventory = Array.from({ length: 40 }, (_, i) =>
      info({ id: idFor(i), name: `Extension ${String(i).padStart(2, '0')}` }),
    );
    inventory[0] = info({ id: TAB_TIDY, name: 'Tab Tidy', version: '2.4.0', permissions: ['storage'] });

    const result = await runScan(deps(async () => inventory));

    expect(result.firstRun).toBe(true);
    expect(result.newAlerts).toEqual([]);
    expect(
      result.findings.some(
        (f) => f.extensionId === TAB_TIDY && f.kind === 'owner_changed_with_permissions',
      ),
    ).toBe(true);
    expect(await lastScanAtItem.getValue()).toBe('2026-12-10T12:00:00.000Z');
  });

  it('detects a local permission change on the next scan', async () => {
    const id = idFor(1);
    let inventory = [info({ id, name: 'Grower', version: '1.0.0', permissions: ['storage'] })];
    await runScan(deps(async () => inventory));

    inventory = [info({ id, name: 'Grower', version: '1.1.0', permissions: ['storage', 'tabs'] })];
    const result = await runScan(deps(async () => inventory));

    const finding = result.findings.find((f) => f.extensionId === id);
    expect(finding?.kind).toBe('permissions_expanded_sensitive');
    expect(finding?.detail).toBe('Version 1.1.0 added: tabs.');
    expect(result.firstRun).toBe(false);
    // Medium findings never become alerts; only high and critical do.
    expect(result.newAlerts.map((f) => f.key)).not.toContain(finding!.key);
  });

  it('uninstall clears state and a reinstall starts a new baseline', async () => {
    await runScan(deps(async () => [info({ id: TAB_TIDY, name: 'Tab Tidy', version: '2.4.0' })]));
    const firstFindings = await findingsItem.getValue();
    const tabKey = firstFindings.find((f) => f.extensionId === TAB_TIDY)!.key;
    await notifiedItem.setValue([tabKey]);
    await dismissedItem.setValue([tabKey]);

    await runScan(deps(async () => []));

    expect((await snapshotsItem.getValue())[TAB_TIDY]).toBeUndefined();
    expect((await findingsItem.getValue()).some((f) => f.extensionId === TAB_TIDY)).toBe(false);
    expect((await notifiedItem.getValue()).some((key) => key.startsWith(TAB_TIDY))).toBe(false);
    expect((await dismissedItem.getValue()).some((key) => key.startsWith(TAB_TIDY))).toBe(false);

    const reinstall = await runScan(
      deps(async () => [
        info({ id: TAB_TIDY, name: 'Tab Tidy', version: '2.4.0', permissions: ['storage', 'tabs', 'cookies'] }),
      ]),
    );
    const permissionFindings = reinstall.findings.filter(
      (f) => f.extensionId === TAB_TIDY && f.kind.startsWith('permissions'),
    );
    expect(permissionFindings).toEqual([]);
  });

  it('newAlerts excludes notified and dismissed keys', async () => {
    const inventory = [info({ id: TAB_TIDY, name: 'Tab Tidy', version: '2.4.0' })];
    await runScan(deps(async () => inventory));

    const second = await runScan(deps(async () => inventory));
    const key = second.newAlerts.find((f) => f.extensionId === TAB_TIDY)!.key;
    expect(key.length).toBeGreaterThan(0);

    await notifiedItem.setValue([key]);
    const notified = await runScan(deps(async () => inventory));
    expect(notified.newAlerts.map((f) => f.key)).not.toContain(key);

    await notifiedItem.setValue([]);
    await dismissedItem.setValue([key]);
    const dismissed = await runScan(deps(async () => inventory));
    expect(dismissed.newAlerts.map((f) => f.key)).not.toContain(key);
  });

  it('concurrent calls share one scan', async () => {
    const getAll = vi.fn(async () => [info({ id: TAB_TIDY, name: 'Tab Tidy', version: '2.4.0' })]);
    await Promise.all([runScan(deps(getAll)), runScan(deps(getAll))]);
    expect(getAll).toHaveBeenCalledTimes(1);
  });
});
