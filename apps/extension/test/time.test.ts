import { describe, it, expect } from 'vitest';
import { relativeTime } from '../src/ui/time';

const now = new Date('2026-12-16T12:00:00.000Z');

describe('relativeTime', () => {
  it('just now under a minute', () => {
    expect(relativeTime('2026-12-16T11:59:30.000Z', now)).toBe('just now');
  });

  it('minutes after the first minute', () => {
    expect(relativeTime('2026-12-16T11:55:00.000Z', now)).toBe('5m ago');
  });

  it('hours after the first hour', () => {
    expect(relativeTime('2026-12-16T09:00:00.000Z', now)).toBe('3h ago');
  });

  it('days after the first day', () => {
    expect(relativeTime('2026-12-14T12:00:00.000Z', now)).toBe('2d ago');
  });
});
