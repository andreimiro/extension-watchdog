import {
  BROAD_HOST_PATTERNS,
  SENSITIVE_PERMISSIONS,
  type Feed,
  type FeedEntry,
  type FeedSignal,
  type Incident,
  type PublisherInfo,
  type StoreSnapshot,
} from '@watchdog/core';
import {
  EXTENSION_TITLE_SUFFIX,
  REMOVED_SENTENCE,
  RELISTED_SENTENCE,
} from './copy';

export type TimelineItem = { date: string; text: string };

export type ExtensionPageModel = {
  id: string;
  name: string;
  slug: string;
  path: string;
  title: string;
  description: string;
  publisher: PublisherInfo;
  users: number | null;
  rating: number | null;
  ratingCount: number | null;
  version: string | null;
  listed: boolean;
  lastChecked: string;
  timeline: TimelineItem[];
  permissions: { name: string; flag: 'broad' | 'sensitive' | null }[];
  incidents: { id: string; title: string; path: string }[];
};

export type IncidentPageModel = {
  path: string;
  title: string;
  date: string;
  summary: string;
  sourceUrls: string[];
  affected: { id: string; name: string; path: string | null }[];
};

const MIN_USERS = 10000;
const SLUG_MAX_LENGTH = 60;

/** `YYYY-MM-DD` from an ISO UTC timestamp. */
function day(iso: string): string {
  return iso.slice(0, 10);
}

export function slugify(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
  const slug = normalized.slice(0, SLUG_MAX_LENGTH).replace(/-+$/, '');
  return slug === '' ? 'extension' : slug;
}

export function extensionPath(id: string, name: string): string {
  return `/extensions/${id}/${slugify(name)}/`;
}

export function incidentPath(incidentId: string): string {
  return `/incidents/${incidentId}/`;
}

export function isEligible(entry: FeedEntry, feed: Feed): boolean {
  if ((entry.latest.users ?? 0) >= MIN_USERS) return true;
  return feed.incidents.some((incident) => incident.extensionIds.includes(entry.id));
}

function versionLabel(snapshot: StoreSnapshot): string {
  return snapshot.version ?? 'unknown';
}

function permissionsOf(snapshot: StoreSnapshot): string[] {
  return [...snapshot.permissions, ...snapshot.hostPermissions];
}

/** Newest first; within one date the generation order is kept. */
function newestFirst(items: TimelineItem[]): TimelineItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) =>
      a.item.date === b.item.date
        ? a.index - b.index
        : a.item.date < b.item.date
          ? 1
          : -1,
    )
    .map(({ item }) => item);
}

function signalItems(signal: FeedSignal): { date: string; text: string } {
  switch (signal.kind) {
    case 'owner_changed':
      return {
        date: day(signal.detectedAt),
        text: `The listed publisher changed from "${signal.from.name}" to "${signal.to.name}".`,
      };
    case 'permissions_added':
      return {
        date: day(signal.detectedAt),
        text: `Version ${signal.version} added: ${signal.added.join(', ')}.`,
      };
    case 'rating_drop':
      return {
        date: day(signal.detectedAt),
        text: `Recent reviews averaged ${signal.recentRating} stars against ${signal.listedRating} overall (${signal.recentCount} new ratings).`,
      };
    case 'removed_from_store':
      return { date: day(signal.detectedAt), text: REMOVED_SENTENCE };
  }
}

/**
 * Walks consecutive history snapshots newest-pair-first and emits one item per
 * observed change, dated at the snapshot that first showed the new state.
 */
function historyItems(history: StoreSnapshot[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (let i = history.length - 1; i >= 1; i -= 1) {
    const before = history[i - 1]!;
    const after = history[i]!;
    const date = day(after.capturedAt);

    if (before.publisher.name !== after.publisher.name) {
      items.push({
        date,
        text: `The listed publisher changed from "${before.publisher.name}" to "${after.publisher.name}".`,
      });
    }
    const added = permissionsOf(after).filter(
      (permission) => !permissionsOf(before).includes(permission),
    );
    if (added.length > 0) {
      items.push({ date, text: `Version ${versionLabel(after)} added: ${added.join(', ')}.` });
    }
    if (before.listed && !after.listed) {
      items.push({ date, text: REMOVED_SENTENCE });
    } else if (!before.listed && after.listed) {
      items.push({ date, text: RELISTED_SENTENCE });
    } else if (
      before.version !== after.version &&
      before.publisher.name === after.publisher.name &&
      added.length === 0
    ) {
      items.push({ date, text: `Version ${versionLabel(after)} seen.` });
    }
  }
  const first = history[0]!;
  items.push({
    date: day(first.capturedAt),
    text: `First seen by Watchdog (version ${versionLabel(first)}).`,
  });
  return items;
}

function permissionFlag(name: string): 'broad' | 'sensitive' | null {
  if (BROAD_HOST_PATTERNS.includes(name)) return 'broad';
  if (SENSITIVE_PERMISSIONS.includes(name)) return 'sensitive';
  return null;
}

function sortedPermissions(snapshot: StoreSnapshot): ExtensionPageModel['permissions'] {
  const names = [...new Set(permissionsOf(snapshot))];
  const flagged = names.map((name) => ({ name, flag: permissionFlag(name) }));
  const rank = (flag: 'broad' | 'sensitive' | null): number =>
    flag === 'broad' ? 0 : flag === 'sensitive' ? 1 : 2;
  return flagged
    .map((permission, index) => ({ permission, index }))
    .sort((a, b) => {
      const byFlag = rank(a.permission.flag) - rank(b.permission.flag);
      if (byFlag !== 0) return byFlag;
      if (a.permission.name !== b.permission.name) {
        return a.permission.name < b.permission.name ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map(({ permission }) => permission);
}

export function extensionPageModel(
  entry: FeedEntry,
  history: StoreSnapshot[] | undefined,
  incidents: Incident[],
): ExtensionPageModel {
  const relevantIncidents = incidents.filter((incident) =>
    incident.extensionIds.includes(entry.id),
  );

  let timeline: TimelineItem[];
  if (history && history.length > 0) {
    timeline = historyItems(history);
    for (const signal of entry.signals) {
      if (signal.kind === 'rating_drop') timeline.push(signalItems(signal));
    }
  } else {
    timeline = entry.signals.map(signalItems);
  }

  return {
    id: entry.id,
    name: entry.name,
    slug: slugify(entry.name),
    path: extensionPath(entry.id, entry.name),
    title: `Is ${entry.name} safe? ${EXTENSION_TITLE_SUFFIX}`,
    description: `Dated facts about ${entry.name}: who publishes it, what it can access, and how that changed. Last checked ${day(entry.latest.capturedAt)}.`,
    publisher: entry.latest.publisher,
    users: entry.latest.users,
    rating: entry.latest.rating,
    ratingCount: entry.latest.ratingCount,
    version: entry.latest.version,
    listed: entry.latest.listed,
    lastChecked: day(entry.latest.capturedAt),
    timeline: newestFirst(timeline),
    permissions: sortedPermissions(entry.latest),
    incidents: relevantIncidents.map((incident) => ({
      id: incident.id,
      title: incident.title,
      path: incidentPath(incident.id),
    })),
  };
}

export function incidentPageModel(incident: Incident, feed: Feed): IncidentPageModel {
  const affected = incident.extensionIds.map((id) => {
    const entry = feed.entries.find((candidate) => candidate.id === id);
    return {
      id,
      name: entry?.name ?? id,
      path: entry && isEligible(entry, feed) ? extensionPath(entry.id, entry.name) : null,
    };
  });
  return {
    path: incidentPath(incident.id),
    title: incident.title,
    date: day(incident.publishedAt),
    summary: incident.summary,
    sourceUrls: incident.sourceUrls,
    affected,
  };
}
