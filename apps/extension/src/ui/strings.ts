export const strings = {
  productName: 'Extension Watchdog',

  cardTitle: 'Your extensions',
  installedCount: (n: number) => `${n} installed`,
  lastCheck: (relative: string) => `Last check: ${relative}`,
  neverChecked: 'Never checked',

  overallRisk: 'Overall risk',
  riskWord: { low: 'Low', medium: 'Medium', high: 'High' } as const,
  gaugeLabels: { low: 'Low', medium: 'Medium', high: 'High' } as const,
  pill: {
    ok: 'No issues',
    info: 'Note',
    medium: 'Review',
    high: 'Needs attention',
    critical: 'Act now',
  } as const,

  header: {
    allClear: (n: number) => `All clear. No warning signs in your ${n} extension${n === 1 ? '' : 's'}.`,
    infoOnly: (k: number) => `No warning signs. ${k} note${k === 1 ? '' : 's'} to review.`,
    needALook: (k: number) => `${k} extension${k === 1 ? '' : 's'} worth a look.`,
    needAttention: (k: number) =>
      `${k} extension${k === 1 ? '' : 's'} need${k === 1 ? 's' : ''} your attention.`,
  },

  feed: {
    ok: (date: string) => `Feed updated ${date}.`,
    stale: 'Feed is more than 7 days old. Showing what we last knew.',
    unavailable: 'Feed unavailable. Showing local checks only.',
  },

  card: {
    version: (v: string) => `Version ${v}`,
    disabled: 'Disabled',
    disable: 'Disable',
    openStore: 'Open store page',
    dismiss: 'Dismiss',
    notCovered: 'Not tracked by the feed yet. Local permission checks still apply.',
    allWebsites: 'Can read and change all websites',
    sensitivePermissions: 'Has sensitive permissions',
  },

  sections: {
    noWarningSigns: (n: number) => `No warning signs (${n})`,
  },

  settings: {
    title: 'Settings',
    notifications: 'Notifications',
    rescan: 'Rescan',
  },

  team: {
    title: 'Team mode',
    token: 'Enrollment token',
    label: 'Device label',
    join: 'Join team',
    enrolled: (teamName: string) =>
      `Team mode: your extension list is shared with ${teamName}.`,
    leave: 'Leave team',
    paused: 'Team mode paused: Seat limit reached. Ask your admin.',
    enrollFailed: 'Enrollment failed. Check the token and your connection, then try again.',
    hint: 'Ask your admin for an enrollment token. Opt in here or through a company policy; the individual extension stays free and never reports anything on its own.',
  },

  footer: {
    privacy:
      'Your extension list never leaves this device. The only network request downloads the public Watchdog feed.',
    teamPrivacy: (teamName: string) =>
      `Team mode is on: your extension list is shared with ${teamName}. Nothing else leaves this device.`,
    report: 'Report a problem',
    reportSubject: (version: string) => `Watchdog problem report v${version}`,
  },

  ratingAsk: {
    text: 'Was this useful? A rating helps others find it.',
    link: 'Rate it',
    dismiss: 'Dismiss',
  },
} as const;
