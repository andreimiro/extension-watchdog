import { describe, it, expect } from 'vitest';
import { recentRating, isRatingDrop } from '../src/index';

describe('recentRating', () => {
  it('computes the recent average', () => {
    const r = recentRating({ rating: 4.5, count: 1000 }, { rating: 4.2, count: 1100 });
    expect(r).not.toBeNull();
    expect(r!.rating).toBeCloseTo(1.2);
    expect(r!.count).toBe(100);
    // ((1000 + 1100) * 0.1 / 2) / 100
    expect(r!.maxError).toBeCloseTo(1.05);
  });

  it('returns null when the count does not grow', () => {
    expect(recentRating({ rating: 4.5, count: 1000 }, { rating: 4.4, count: 1000 })).toBeNull();
    expect(recentRating({ rating: 4.5, count: 1000 }, { rating: 4.4, count: 990 })).toBeNull();
    expect(recentRating({ rating: null, count: 1000 }, { rating: 4.4, count: 1100 })).toBeNull();
  });

  it('noise is not a drop', () => {
    const r = recentRating({ rating: 4.5, count: 1000 }, { rating: 4.4, count: 1001 })!;
    expect(r.maxError).toBeCloseTo(100.05);
    expect(isRatingDrop(4.4, r)).toBe(false);
  });

  it('small real drop is rejected', () => {
    const r = recentRating({ rating: 4.6, count: 200 }, { rating: 4.2, count: 300 })!;
    expect(r.rating).toBeCloseTo(3.4);
    expect(r.maxError).toBeCloseTo(0.25);
    expect(isRatingDrop(4.2, r)).toBe(false);
  });

  it('large real drop is accepted', () => {
    const r = recentRating({ rating: 4.6, count: 200 }, { rating: 3.9, count: 300 })!;
    expect(r.rating).toBeCloseTo(2.5);
    expect(isRatingDrop(3.9, r)).toBe(true);
  });

  it('too few new ratings', () => {
    const r = recentRating({ rating: 4.6, count: 200 }, { rating: 4.0, count: 210 })!;
    expect(isRatingDrop(4.0, r)).toBe(false);
  });
});
