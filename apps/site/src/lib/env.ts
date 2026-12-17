import type { LoadSiteDataOptions } from './data';

/** Build-time configuration (Global Constraints of the safety site plan). */

export function siteSource(): LoadSiteDataOptions['source'] {
  const fixtureDir = process.env.SITE_FIXTURE_DIR;
  if (fixtureDir) return { kind: 'fixture', dir: fixtureDir };
  const baseUrl = process.env.FEED_BASE_URL;
  if (!baseUrl) {
    throw new Error('Set SITE_FIXTURE_DIR (tests, local dev) or FEED_BASE_URL (production)');
  }
  return { kind: 'remote', baseUrl };
}

export function feedPublicKeys(): string[] {
  const raw = process.env.FEED_PUBLIC_KEYS;
  if (!raw) throw new Error('FEED_PUBLIC_KEYS must be set at build time');
  return raw
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key !== '');
}

export function siteUrl(): string {
  const value = process.env.SITE_URL;
  if (!value) throw new Error('SITE_URL must be set at build time');
  return value;
}

export function supportEmail(): string {
  const value = process.env.SUPPORT_EMAIL;
  if (!value) throw new Error('SUPPORT_EMAIL must be set at build time');
  return value;
}

export function storeListingUrl(): string {
  const value = process.env.STORE_LISTING_URL;
  if (!value) throw new Error('STORE_LISTING_URL must be set at build time');
  return value;
}

const DEFAULT_GITHUB_URL = 'https://github.com/andreimiro/extension-watchdog';

export function githubUrl(): string {
  return process.env.GITHUB_URL ?? DEFAULT_GITHUB_URL;
}
