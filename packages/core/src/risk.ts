import { z } from 'zod';
import {
  BROAD_HOST_PATTERNS,
  OWNER_CHANGE_WINDOW_DAYS,
  PERMISSION_CHANGE_WINDOW_DAYS,
  RATING_DROP_WINDOW_DAYS,
  SENSITIVE_PERMISSIONS,
  SEVERITY_ORDER,
  storeUrl,
} from './constants';
import type { FeedEntry, FeedSignal, Incident } from './feed';
import type { LocalSnapshot, PermissionChange } from './local';

export type Severity = (typeof SEVERITY_ORDER)[number];

export const FINDING_KINDS = [
  'incident',
  'removed_from_store',
  'owner_changed_with_permissions',
  'owner_changed',
  'permissions_expanded_sensitive',
  'rating_drop',
  'permissions_changed',
  'not_from_store',
] as const;

export type FindingKind = (typeof FINDING_KINDS)[number];

export const FindingSchema = z.object({
  key: z.string(),
  extensionId: z.string(),
  extensionName: z.string(),
  kind: z.enum(FINDING_KINDS),
  severity: z.enum(SEVERITY_ORDER),
  title: z.string(),
  detail: z.string(),
  detectedAt: z.string(),
  storeUrl: z.string(),
});

export type Finding = z.infer<typeof FindingSchema>;

export type AssessInput = {
  local: LocalSnapshot;
  entry?: FeedEntry;
  localChanges: PermissionChange[];
  incidents: Incident[];
  now: Date;
};

export function findingKey(extensionId: string, kind: FindingKind, detectedAt: string): string {
  return `${extensionId}:${kind}:${detectedAt}`;
}

type OwnerChanged = Extract<FeedSignal, { kind: 'owner_changed' }>;
type PermissionsAdded = Extract<FeedSignal, { kind: 'permissions_added' }>;
type RatingDrop = Extract<FeedSignal, { kind: 'rating_drop' }>;
type RemovedFromStore = Extract<FeedSignal, { kind: 'removed_from_store' }>;

const DAY_MS = 86_400_000;

function within(now: Date, detectedAt: string, days: number): boolean {
  return now.getTime() - Date.parse(detectedAt) <= days * DAY_MS;
}

function latest<T extends { detectedAt: string }>(items: T[]): T | undefined {
  return [...items].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt))[0];
}

function unique(items: readonly string[]): string[] {
  return [...new Set(items)];
}

/** A permission addition from a feed signal or a local snapshot diff. */
type Addition = {
  version: string;
  additions: string[];
  detectedAt: string;
  suppressed: boolean;
};

function isSensitive(additions: readonly string[]): boolean {
  return additions.some(
    (item) => SENSITIVE_PERMISSIONS.includes(item) || BROAD_HOST_PATTERNS.includes(item),
  );
}

function severityRank(severity: Severity): number {
  return SEVERITY_ORDER.indexOf(severity);
}

export function assess(input: AssessInput): Finding[] {
  const { local, entry, localChanges, incidents, now } = input;
  const findings: Finding[] = [];
  const base = {
    extensionId: local.id,
    extensionName: local.name,
    storeUrl: storeUrl(local.id),
  };

  for (const incident of incidents) {
    if (!incident.extensionIds.includes(local.id)) continue;
    findings.push({
      ...base,
      key: findingKey(local.id, 'incident', incident.publishedAt),
      kind: 'incident',
      severity: incident.severity,
      title: incident.title,
      detail: incident.summary,
      detectedAt: incident.publishedAt,
    });
  }

  const signals = entry?.signals ?? [];

  if (entry && !entry.latest.listed) {
    const removed = latest(signals.filter((s): s is RemovedFromStore => s.kind === 'removed_from_store'));
    const detectedAt = removed?.detectedAt ?? entry.latest.capturedAt;
    findings.push({
      ...base,
      key: findingKey(local.id, 'removed_from_store', detectedAt),
      kind: 'removed_from_store',
      severity: 'high',
      title: 'Removed from the Chrome Web Store',
      detail: `No longer listed on the Chrome Web Store as of ${detectedAt.slice(0, 10)}.`,
      detectedAt,
    });
  }

  const owner = latest(
    signals.filter(
      (s): s is OwnerChanged =>
        s.kind === 'owner_changed' && within(now, s.detectedAt, OWNER_CHANGE_WINDOW_DAYS),
    ),
  );

  const localVersions = new Set(localChanges.map((change) => change.toVersion));
  const additions: Addition[] = [
    ...localChanges
      .filter((change) => within(now, change.detectedAt, PERMISSION_CHANGE_WINDOW_DAYS))
      .map((change) => ({
        version: change.toVersion,
        additions: unique([...change.added, ...change.addedHosts]),
        detectedAt: change.detectedAt,
        suppressed: false,
      })),
    ...signals
      .filter(
        (s): s is PermissionsAdded =>
          s.kind === 'permissions_added' &&
          s.version === local.version &&
          !localVersions.has(s.version) &&
          within(now, s.detectedAt, PERMISSION_CHANGE_WINDOW_DAYS),
      )
      .map((signal) => ({
        version: signal.version,
        additions: unique(signal.added),
        detectedAt: signal.detectedAt,
        suppressed: false,
      })),
  ];

  if (owner) {
    const ownerSentence = `Listed publisher changed from "${owner.from.name}" to "${owner.to.name}" on ${owner.detectedAt.slice(0, 10)}.`;
    const qualifying = additions
      .filter((addition) => addition.detectedAt >= owner.detectedAt)
      .sort((a, b) => a.detectedAt.localeCompare(b.detectedAt))[0];
    if (qualifying) {
      qualifying.suppressed = true;
      findings.push({
        ...base,
        key: findingKey(local.id, 'owner_changed_with_permissions', owner.detectedAt),
        kind: 'owner_changed_with_permissions',
        severity: 'high',
        title: 'Publisher changed, then asked for more access',
        detail: `${ownerSentence} Version ${qualifying.version} added: ${qualifying.additions.join(', ')}.`,
        detectedAt: owner.detectedAt,
      });
    } else {
      findings.push({
        ...base,
        key: findingKey(local.id, 'owner_changed', owner.detectedAt),
        kind: 'owner_changed',
        severity: 'medium',
        title: 'Publisher changed',
        detail: ownerSentence,
        detectedAt: owner.detectedAt,
      });
    }
  }

  const ratingDrop = latest(
    signals.filter(
      (s): s is RatingDrop =>
        s.kind === 'rating_drop' && within(now, s.detectedAt, RATING_DROP_WINDOW_DAYS),
    ),
  );
  if (ratingDrop) {
    findings.push({
      ...base,
      key: findingKey(local.id, 'rating_drop', ratingDrop.detectedAt),
      kind: 'rating_drop',
      severity: 'medium',
      title: 'Recent reviews are much worse',
      detail: `Recent reviews average ${ratingDrop.recentRating.toFixed(1)} stars, versus ${ratingDrop.listedRating.toFixed(1)} overall (${ratingDrop.recentCount} new ratings).`,
      detectedAt: ratingDrop.detectedAt,
    });
  }

  for (const addition of additions) {
    if (addition.suppressed || addition.additions.length === 0) continue;
    const sensitive = isSensitive(addition.additions);
    const kind: FindingKind = sensitive ? 'permissions_expanded_sensitive' : 'permissions_changed';
    findings.push({
      ...base,
      key: findingKey(local.id, kind, addition.detectedAt),
      kind,
      severity: sensitive ? 'medium' : 'info',
      title: sensitive ? 'Gained access to more of your data' : 'Permissions changed',
      detail: `Version ${addition.version} added: ${addition.additions.join(', ')}.`,
      detectedAt: addition.detectedAt,
    });
  }

  if (!local.fromStore && local.installType !== 'admin') {
    findings.push({
      ...base,
      key: findingKey(local.id, 'not_from_store', local.seenAt),
      kind: 'not_from_store',
      severity: 'info',
      title: 'Not installed from the Chrome Web Store',
      detail: `Installed from outside the Chrome Web Store (${local.installType}).`,
      detectedAt: local.seenAt,
    });
  }

  return findings.sort((a, b) => {
    const bySeverity = severityRank(b.severity) - severityRank(a.severity);
    if (bySeverity !== 0) return bySeverity;
    return b.detectedAt.localeCompare(a.detectedAt);
  });
}

export function overallStatus(
  findings: Finding[],
  dismissed: ReadonlySet<string>,
): Severity | 'ok' {
  let worst: Severity | 'ok' = 'ok';
  for (const finding of findings) {
    if (dismissed.has(finding.key)) continue;
    if (worst === 'ok' || severityRank(finding.severity) > severityRank(worst)) {
      worst = finding.severity;
    }
  }
  return worst;
}
