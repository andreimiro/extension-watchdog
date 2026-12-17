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

/*
 * Landing page copy (docs/design/landing-hero.md sections 2 and 7, "Ship"
 * column). The mockup column's claims are intentionally absent: the product
 * cannot back them up (section 8).
 */
export const LANDING = {
  chip: 'Built for Chrome users',
  h1Line1: 'Are your Chrome',
  h1Line2: 'extensions safe?',
  gradientWord: 'extensions',
  lead: 'Extension Watchdog warns you when an extension you already use changes owner, gains new permissions, or gets pulled from the store, so you find out before it turns on you.',
  primaryCta: "Add to Chrome, it's free",
  secondaryCta: 'See how it works',
  headerCta: 'Add to Chrome',
  trustItems: [
    'Your list never leaves your browser',
    'Checks daily',
    'Open source (MIT)',
  ] as const,
  previewCaption:
    'Example of the Extension Watchdog panel with one extension to review',
  previewTitle: 'Your extensions',
  previewSubtitle: '4 installed',
  previewPill: 'Last check: 2m ago',
  floatATitle: '3 extensions',
  floatASub: 'No issues found',
  floatBTitle: '1 owner change',
  floatBSub: 'Caught this week',
  riskLabel: 'Overall risk',
  riskSub: '1 extension worth a look',
  infobar: 'Owner, permissions, ratings & store status checked',
} as const;

export const HOW_IT_WORKS = [
  {
    title: 'Install',
    icon: 'shield-check',
    text: 'Add Watchdog to Chrome. It reads your extension list on your device.',
  },
  {
    title: 'Compare',
    icon: 'refresh-cw',
    text: 'Every day it checks that list against a public, signed feed of store changes.',
  },
  {
    title: 'Get warned',
    icon: 'bell',
    text: 'If an extension changes owner, gains permissions or is pulled, you get a notification.',
  },
] as const;

export const WHAT_WE_CHECK = [
  {
    name: 'Owner changes',
    text: 'The publisher named on the listing is not the one who built the extension you installed.',
    warn: false,
  },
  {
    name: 'New permissions',
    text: 'An update asks for access the previous version never had.',
    warn: false,
  },
  {
    name: 'Rating drops',
    text: "New reviews land a full star below the listing's average.",
    warn: false,
  },
  {
    name: 'Removals from the store',
    text: 'The listing is gone, but the extension keeps updating on your machine.',
    warn: true,
  },
  {
    name: 'Known incidents',
    text: 'A published incident report names the extension.',
    warn: true,
  },
] as const;

export const PRICING_PERSONAL = {
  name: 'Personal',
  price: 'Free, forever',
  text: 'All checks, notifications, no account',
} as const;

export const PRICING_TEAMS = {
  name: 'Teams',
  price: '$3 per device per month, first 3 devices free',
  pill: 'Coming soon',
  text: 'A dashboard and alerts for every browser in your company.',
} as const;

export const FAQ_MANAGEMENT_QUESTION =
  'Why does Chrome say Watchdog can "Manage your apps, extensions, and themes"?';
export const FAQ_MANAGEMENT_ANSWER =
  'Chrome shows "Manage your apps, extensions, and themes" because Watchdog needs to read which extensions you have. It never changes them unless you click Disable.';
export const FAQ_PRIVACY_QUESTION = 'Does my extension list leave my computer?';
export const FAQ_PRIVACY_ANSWER =
  'No. Watchdog downloads one public file and compares it on your device. Nothing about your browser is sent anywhere.';
export const FAQ_OPEN_SOURCE_QUESTION = 'Is it open source?';
export const FAQ_OPEN_SOURCE_ANSWER =
  'Yes. Extension Watchdog is open source under the MIT license; the code is on GitHub.';
