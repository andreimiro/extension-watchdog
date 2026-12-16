import { describe, it, expect } from 'vitest';
import { parseFeed, FeedParseError, HistoryFileSchema } from '../src/index';
import sampleFeed from '../fixtures/feed.sample.json';

function sample(): any {
  return structuredClone(sampleFeed);
}

function parseError(json: unknown): FeedParseError {
  try {
    parseFeed(json);
  } catch (err) {
    return err as FeedParseError;
  }
  throw new Error('expected parseFeed to throw');
}

describe('parseFeed', () => {
  it('parses the sample feed', () => {
    const feed = parseFeed(sample());
    expect(feed.entries.length).toBe(3);
    expect(feed.entries[0]?.signals[0]?.kind).toBe('owner_changed');
    expect(feed.incidents[0]?.severity).toBe('critical');
  });

  it('rejects a bad id with its path', () => {
    const json = sample();
    json.entries[0].id = 'z'.repeat(32);
    const err = parseError(json);
    expect(err).toBeInstanceOf(FeedParseError);
    expect(err.message).toContain('entries.0.id');
  });

  it('rejects other schema versions', () => {
    const json = sample();
    json.schemaVersion = 2;
    expect(parseError(json).message).toBe('Unsupported feed schemaVersion 2');
  });

  it('strips unknown keys', () => {
    const json = sample();
    json.entries[0].foo = 1;
    const feed = parseFeed(json);
    expect(feed.entries[0]).not.toHaveProperty('foo');
  });

  it('rejects unknown signal kinds', () => {
    const json = sample();
    json.entries[0].signals = [{ kind: 'incident', detectedAt: '2026-12-10T03:00:00.000Z' }];
    expect(parseError(json)).toBeInstanceOf(FeedParseError);
  });
});

describe('HistoryFileSchema', () => {
  it('parses a history file', () => {
    const history = HistoryFileSchema.parse({
      id: 'aaaabbbbccccddddeeeeffffgggghhhh',
      snapshots: [sample().entries[0].latest],
    });
    expect(history.snapshots.length).toBe(1);
  });
});
