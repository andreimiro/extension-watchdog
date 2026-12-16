import { describe, it, expect } from 'vitest';
import { buildManifest, readConfig } from '../src/config';

describe('buildManifest', () => {
  it('declares exactly the extension permissions', () => {
    expect(buildManifest().permissions).toEqual([
      'management',
      'storage',
      'alarms',
      'notifications',
      'sidePanel',
    ]);
  });

  it('has no host permissions and no content scripts', () => {
    const manifest = buildManifest();
    expect(manifest).not.toHaveProperty('host_permissions');
    expect(manifest).not.toHaveProperty('content_scripts');
  });

  it('declares the managed storage schema for team mode policy', () => {
    expect(buildManifest().storage).toEqual({ managed_schema: 'managed_schema.json' });
  });

  it('carries the product identity', () => {
    const manifest = buildManifest();
    expect(manifest.name).toBe('Extension Watchdog');
    expect(manifest.minimum_chrome_version).toBe('120');
    expect(manifest.action).toEqual({ default_title: 'Extension Watchdog' });
  });
});

describe('readConfig', () => {
  it('reads env values, trimming the base URL and splitting keys', () => {
    const config = readConfig({
      WXT_FEED_BASE_URL: 'https://f.example/',
      WXT_FEED_PUBLIC_KEYS: 'ab, cd',
      WXT_SUPPORT_EMAIL: 's@x.example',
      WXT_TEAM_API_BASE: 'https://t.example/',
    });
    expect(config).toEqual({
      feedBaseUrl: 'https://f.example',
      feedPublicKeys: ['ab', 'cd'],
      supportEmail: 's@x.example',
      teamApiBase: 'https://t.example',
    });
  });

  it('allows a missing team API base: team mode simply stays off', () => {
    const config = readConfig({
      WXT_FEED_BASE_URL: 'https://f.example',
      WXT_FEED_PUBLIC_KEYS: 'ab',
      WXT_SUPPORT_EMAIL: 's@x.example',
    });
    expect(config.teamApiBase).toBe('');
  });

  it('throws when the feed base URL is missing', () => {
    expect(() => readConfig({ WXT_FEED_PUBLIC_KEYS: 'ab', WXT_SUPPORT_EMAIL: 's@x.example' })).toThrow(
      'Missing WXT_FEED_BASE_URL',
    );
  });

  it('throws when the public keys are missing', () => {
    expect(() =>
      readConfig({ WXT_FEED_BASE_URL: 'https://f.example', WXT_SUPPORT_EMAIL: 's@x.example' }),
    ).toThrow('Missing WXT_FEED_PUBLIC_KEYS');
  });

  it('throws when the support email is missing', () => {
    expect(() =>
      readConfig({ WXT_FEED_BASE_URL: 'https://f.example', WXT_FEED_PUBLIC_KEYS: 'ab' }),
    ).toThrow('Missing WXT_SUPPORT_EMAIL');
  });
});
