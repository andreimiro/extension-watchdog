export const FEED_SCHEMA_VERSION = 1;

export const EXTENSION_ID_RE = /^[a-p]{32}$/;

export const STORE_UPDATE_URL = 'https://clients2.google.com/service/update2/crx';

export const OWNER_CHANGE_WINDOW_DAYS = 180;
export const PERMISSION_CHANGE_WINDOW_DAYS = 90;
export const RATING_DROP_WINDOW_DAYS = 60;
export const RATING_DROP_MIN_DELTA = 1.0;
export const RATING_DROP_MIN_COUNT = 20;
export const RATING_PRECISION = 0.1;

/** Host patterns that grant access to every site (PRD 01 FR-E5). */
export const BROAD_HOST_PATTERNS: readonly string[] = [
  '<all_urls>',
  '*://*/*',
  'http://*/*',
  'https://*/*',
];

/** Permissions that expose sensitive browsing data or active behaviour (PRD 01 FR-E5). */
export const SENSITIVE_PERMISSIONS: readonly string[] = [
  'cookies',
  'debugger',
  'history',
  'webRequest',
  'webRequestBlocking',
  'declarativeNetRequestWithHostAccess',
  'proxy',
  'management',
  'nativeMessaging',
  'scripting',
  'tabs',
  'clipboardRead',
  'downloads',
  'privacy',
  'desktopCapture',
  'tabCapture',
  'pageCapture',
];

export const SEVERITY_ORDER = ['info', 'medium', 'high', 'critical'] as const;

export function storeUrl(id: string): string {
  return `https://chromewebstore.google.com/detail/${id}`;
}
