import type { FeedState } from '../lib/feed-client';
import { strings } from './strings';

export function feedLine(feed: FeedState): string {
  if (feed.status === 'ok') {
    return strings.feed.ok((feed.generatedAt ?? '').slice(0, 10));
  }
  if (feed.status === 'stale') return strings.feed.stale;
  return strings.feed.unavailable;
}

export function FeedStatus({ feed }: { feed: FeedState }) {
  return (
    <p class={`feed-status feed-status--${feed.status}`} title={feed.error ?? undefined}>
      {feedLine(feed)}
    </p>
  );
}
