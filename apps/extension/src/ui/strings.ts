export const strings = {
  productName: 'Extension Watchdog',

  header: {
    allClear: (n: number) => `All clear. No warning signs in your ${n} extensions.`,
    infoOnly: (k: number) => `No warning signs. ${k} notes to review.`,
    needALook: (k: number) => `${k} extensions worth a look.`,
    needAttention: (k: number) => `${k} extensions need your attention.`,
  },

  feed: {
    ok: (date: string) => `Feed updated ${date}.`,
    stale: 'Feed is more than 7 days old. Showing what we last knew.',
    unavailable: 'Feed unavailable. Showing local checks only.',
  },

  card: {
    disabled: 'Disabled',
    disable: 'Disable',
    openStore: 'Open store page',
    dismiss: 'Dismiss',
    notCovered: 'Not tracked by the feed yet. Local permission checks still apply.',
  },

  sections: {
    noWarningSigns: (n: number) => `No warning signs (${n})`,
  },

  settings: {
    title: 'Settings',
    notifications: 'Notifications',
    rescan: 'Rescan now',
  },

  footer: {
    privacy:
      'Your extension list never leaves this device. The only network request downloads the public Watchdog feed.',
    report: 'Report a problem',
    reportSubject: (version: string) => `Watchdog problem report v${version}`,
  },

  ratingAsk: {
    text: 'Was this useful? A rating helps others find it.',
    link: 'Rate Extension Watchdog',
    dismiss: 'Not now',
  },
} as const;
