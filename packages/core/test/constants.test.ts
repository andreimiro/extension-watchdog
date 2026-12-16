import { describe, it, expect } from 'vitest';
import { FEED_SCHEMA_VERSION, EXTENSION_ID_RE, storeUrl, SEVERITY_ORDER } from '../src/index';

describe('constants', () => {
  it('pins the schema version and id format', () => {
    expect(FEED_SCHEMA_VERSION).toBe(1);
    expect(EXTENSION_ID_RE.test('a'.repeat(32))).toBe(true);
    expect(EXTENSION_ID_RE.test('q'.repeat(32))).toBe(false);
    expect(EXTENSION_ID_RE.test('a'.repeat(31))).toBe(false);
  });
  it('builds store urls and orders severities', () => {
    expect(storeUrl('a'.repeat(32))).toBe(`https://chromewebstore.google.com/detail/${'a'.repeat(32)}`);
    expect(SEVERITY_ORDER).toEqual(['info', 'medium', 'high', 'critical']);
  });
});
