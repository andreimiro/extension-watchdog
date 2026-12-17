import type { FeedState } from '../lib/feed-client';
import { strings } from './strings';

/** The info bar text for a feed state (PRD 01 FR-E9). */
export function feedLine(feed: FeedState): string {
  if (feed.status === 'ok') {
    return strings.feed.ok((feed.generatedAt ?? '').slice(0, 10));
  }
  if (feed.status === 'stale') return strings.feed.stale;
  return strings.feed.unavailable;
}
