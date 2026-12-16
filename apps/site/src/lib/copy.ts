/**
 * Fixed page copy. Every sentence here must respect the facts-only copy rules:
 * our own words never call a third-party extension malware, malicious, a scam,
 * unsafe or dangerous.
 */
export const EXTENSION_TITLE_SUFFIX = 'Ownership, permission and rating history';

export const REMOVED_SENTENCE = 'No longer listed on the Chrome Web Store.';
export const RELISTED_SENTENCE = 'Listed again on the Chrome Web Store.';

export const CTA_TEXT = 'Get alerted if this changes';
export const CORRECTION_NOTICE =
  'Something wrong? Email {SUPPORT_EMAIL} and we will review it within 2 business days.';

export const FLAG_LABELS = { broad: 'Every website', sensitive: 'Sensitive' } as const;

export const INCIDENT_STEPS = [
  '1. Install Extension Watchdog to check automatically.',
  '2. Or open chrome://extensions and look for the names above.',
] as const;
