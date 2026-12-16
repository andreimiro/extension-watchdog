import {
  isRatingDrop,
  recentRating,
  type FeedSignal,
  type PublisherInfo,
  type StoreSnapshot,
} from '@watchdog/core';

const DAY_MS = 24 * 60 * 60 * 1000;
const RATING_DROP_SUPPRESSION_DAYS = 30;

export function normalizePublisherName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Lowercased host without a leading `www.`; tolerates bare hosts like "adguard.com". */
export function websiteHost(website: string): string {
  try {
    return new URL(website).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return website.toLowerCase().replace(/^www\./, '').replace(/\/+$/, '');
  }
}

/**
 * True when no publisher field that both sides have differs. A field that is
 * null on one side is not compared: gaining or losing a website is not an
 * owner change.
 */
export function samePublisher(a: PublisherInfo, b: PublisherInfo): boolean {
  const nameChanged =
    normalizePublisherName(a.name) !== normalizePublisherName(b.name);
  const websiteChanged =
    a.website !== null && b.website !== null && websiteHost(a.website) !== websiteHost(b.website);
  const emailChanged =
    a.email !== null && b.email !== null && a.email.toLowerCase() !== b.email.toLowerCase();
  return !nameChanged && !websiteChanged && !emailChanged;
}

export type SignalContext = {
  ratingBaseline: StoreSnapshot | null;
  lastRatingDropAt: string | null;
  now: Date;
};

/**
 * Compares a new snapshot with the previous one. Never emits
 * `removed_from_store`; the crawl owns that signal.
 */
export function detectSignals(
  prev: StoreSnapshot | null,
  next: StoreSnapshot,
  ctx: SignalContext,
): FeedSignal[] {
  if (!prev) return [];
  const detectedAt = ctx.now.toISOString();
  const signals: FeedSignal[] = [];

  if (!samePublisher(prev.publisher, next.publisher)) {
    signals.push({ kind: 'owner_changed', detectedAt, from: prev.publisher, to: next.publisher });
  }

  if (prev.version !== next.version && typeof next.version === 'string') {
    const prevPermissions = new Set(prev.permissions);
    const addedPermissions = [...new Set(next.permissions)]
      .filter((p) => !prevPermissions.has(p))
      .sort();
    const prevHosts = new Set(prev.hostPermissions);
    const addedHosts = [...new Set(next.hostPermissions)]
      .filter((h) => !prevHosts.has(h))
      .sort();
    const added = [...addedPermissions, ...addedHosts];
    if (added.length > 0) {
      signals.push({ kind: 'permissions_added', detectedAt, version: next.version, added });
    }
  }

  const baseline = ctx.ratingBaseline;
  const recent =
    baseline !== null && next.rating !== null && next.ratingCount !== null
      ? recentRating(
          { rating: baseline.rating, count: baseline.ratingCount },
          { rating: next.rating, count: next.ratingCount },
        )
      : null;
  const suppressed =
    ctx.lastRatingDropAt !== null &&
    ctx.now.getTime() - Date.parse(ctx.lastRatingDropAt) < RATING_DROP_SUPPRESSION_DAYS * DAY_MS;
  if (recent && next.rating !== null && !suppressed && isRatingDrop(next.rating, recent)) {
    signals.push({
      kind: 'rating_drop',
      detectedAt,
      recentRating: Math.round(recent.rating * 10) / 10,
      listedRating: next.rating,
      recentCount: recent.count,
    });
  }

  return signals;
}
