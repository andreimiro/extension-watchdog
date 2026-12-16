import { RATING_DROP_MIN_COUNT, RATING_DROP_MIN_DELTA, RATING_PRECISION } from './constants';

export type RatingPoint = { rating: number | null; count: number | null };

export type RecentRating = { rating: number; count: number; maxError: number };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * The store only shows a rounded average, so the average of the ratings added
 * since the previous snapshot is known only within a rounding error bound.
 */
export function recentRating(
  prev: RatingPoint,
  next: RatingPoint,
  precision = RATING_PRECISION,
): RecentRating | null {
  if (prev.rating === null || prev.count === null) return null;
  if (next.rating === null || next.count === null) return null;
  const count = next.count - prev.count;
  if (count <= 0) return null;
  const rating = clamp(
    (next.rating * next.count - prev.rating * prev.count) / count,
    1,
    5,
  );
  const maxError = ((prev.count + next.count) * precision / 2) / count;
  return { rating, count, maxError };
}

export function isRatingDrop(listed: number, recent: RecentRating): boolean {
  return (
    recent.count >= RATING_DROP_MIN_COUNT &&
    listed - recent.rating - recent.maxError >= RATING_DROP_MIN_DELTA
  );
}
