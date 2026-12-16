import {
  assess,
  diffPermissions,
  type Finding,
  type LocalSnapshot,
  type PermissionChange,
} from '@watchdog/core';
import type { AppConfig } from '../config';
import { loadFeed, type FeedState } from './feed-client';
import { readInventory, type ManagementInfo } from './inventory';
import {
  changesItem,
  dismissedItem,
  findingsItem,
  installedAtItem,
  lastScanAtItem,
  notifiedItem,
  pruneChanges,
  snapshotsItem,
} from './storage';

export type ScanDeps = {
  getAll: () => Promise<ManagementInfo[]>;
  selfId: string;
  fetch: typeof fetch;
  config: AppConfig;
  now: () => Date;
};

export type ScanResult = {
  snapshots: LocalSnapshot[];
  findings: Finding[];
  newAlerts: Finding[];
  firstRun: boolean;
  feed: FeedState;
};

function extensionIdOf(key: string): string {
  return key.slice(0, key.indexOf(':'));
}

function keepInstalled<T extends { extensionId: string }>(items: T[], current: Set<string>): T[] {
  return items.filter((item) => current.has(item.extensionId));
}

async function doScan(deps: ScanDeps): Promise<ScanResult> {
  const now = deps.now();
  const scannedAt = now.toISOString();
  const snapshots = await readInventory(deps.getAll, deps.selfId, scannedAt);
  const currentIds = new Set(snapshots.map((snapshot) => snapshot.id));

  const stored = await snapshotsItem.getValue();
  const lastScanAt = await lastScanAtItem.getValue();
  const firstRun = Object.keys(stored).length === 0 && lastScanAt === null;

  const detected: PermissionChange[] = [];
  for (const snapshot of snapshots) {
    const previous = stored[snapshot.id];
    if (!previous) continue;
    const change = diffPermissions(previous, snapshot, scannedAt);
    if (change) detected.push(change);
  }

  const storedChanges = await changesItem.getValue();
  const storedFindings = await findingsItem.getValue();
  const dismissed = (await dismissedItem.getValue()).filter((key) => currentIds.has(extensionIdOf(key)));
  const notified = (await notifiedItem.getValue()).filter((key) => currentIds.has(extensionIdOf(key)));

  const nextSnapshots = Object.fromEntries(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const changes = pruneChanges([...keepInstalled(storedChanges, currentIds), ...detected], now);

  const feed = await loadFeed({
    fetch: deps.fetch,
    baseUrl: deps.config.feedBaseUrl,
    publicKeys: deps.config.feedPublicKeys,
    now,
  });

  const incidents = feed.feed?.incidents ?? [];
  const findings: Finding[] = [];
  for (const snapshot of snapshots) {
    const entry = feed.feed?.entries.find((candidate) => candidate.id === snapshot.id);
    const localChanges = changes.filter((change) => change.extensionId === snapshot.id);
    findings.push(...assess({ local: snapshot, entry, localChanges, incidents, now }));
  }

  const dismissedSet = new Set(dismissed);
  const notifiedSet = new Set(notified);
  const newAlerts = firstRun
    ? []
    : findings.filter(
        (finding) =>
          (finding.severity === 'high' || finding.severity === 'critical') &&
          !dismissedSet.has(finding.key) &&
          !notifiedSet.has(finding.key),
      );

  await Promise.all([
    snapshotsItem.setValue(nextSnapshots),
    changesItem.setValue(changes),
    findingsItem.setValue(findings),
    dismissedItem.setValue(dismissed),
    notifiedItem.setValue(notified),
    lastScanAtItem.setValue(scannedAt),
    ...(firstRun ? [installedAtItem.setValue(scannedAt)] : []),
  ]);

  return { snapshots, findings, newAlerts, firstRun, feed };
}

let inFlight: Promise<ScanResult> | null = null;

/** Only one scan runs at a time; concurrent callers share the in-flight scan. */
export function runScan(deps: ScanDeps): Promise<ScanResult> {
  if (inFlight) return inFlight;
  inFlight = doScan(deps).finally(() => {
    inFlight = null;
  });
  return inFlight;
}
