import { storage } from 'wxt/utils/storage';
import type { Feed, Finding, LocalSnapshot, PermissionChange } from '@watchdog/core';
import type { TeamState } from '../team/team-client';

export type FeedCache = { feed: Feed; fetchedAt: string } | null;
export type Settings = { notifications: boolean };
export type RatingAsk = { shownAt: string | null };

export const teamItem = storage.defineItem<TeamState | null>('local:team', { fallback: null });

export const snapshotsItem = storage.defineItem<Record<string, LocalSnapshot>>('local:snapshots', {
  fallback: {},
});
export const changesItem = storage.defineItem<PermissionChange[]>('local:changes', { fallback: [] });
export const findingsItem = storage.defineItem<Finding[]>('local:findings', { fallback: [] });
export const dismissedItem = storage.defineItem<string[]>('local:dismissed', { fallback: [] });
export const notifiedItem = storage.defineItem<string[]>('local:notified', { fallback: [] });
export const feedCacheItem = storage.defineItem<FeedCache>('local:feedCache', { fallback: null });
export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: { notifications: true },
});
export const installedAtItem = storage.defineItem<string | null>('local:installedAt', {
  fallback: null,
});
export const actedCountItem = storage.defineItem<number>('local:actedCount', { fallback: 0 });
export const ratingAskItem = storage.defineItem<RatingAsk>('local:ratingAsk', {
  fallback: { shownAt: null },
});
export const lastScanAtItem = storage.defineItem<string | null>('local:lastScanAt', {
  fallback: null,
});

const CHANGE_RETENTION_DAYS = 90;
const DAY_MS = 86_400_000;

export function pruneChanges(changes: PermissionChange[], now: Date): PermissionChange[] {
  const cutoff = now.getTime() - CHANGE_RETENTION_DAYS * DAY_MS;
  return changes.filter((change) => Date.parse(change.detectedAt) >= cutoff);
}
