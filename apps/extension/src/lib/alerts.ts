import type { Finding } from '@watchdog/core';

export type Badge = { text: string; color: '#B42318' };

export type NotificationSpec = { id: string; title: string; message: string };

const BADGE_COLOR = '#B42318';

function isUrgent(finding: Finding): boolean {
  return finding.severity === 'high' || finding.severity === 'critical';
}

export function badgeFor(findings: Finding[], dismissed: ReadonlySet<string>): Badge {
  const extensions = new Set<string>();
  for (const finding of findings) {
    if (isUrgent(finding) && !dismissed.has(finding.key)) extensions.add(finding.extensionId);
  }
  return { text: extensions.size === 0 ? '' : String(extensions.size), color: BADGE_COLOR };
}

export function selectNotifications(newAlerts: Finding[], now: Date, max = 3): NotificationSpec[] {
  if (newAlerts.length > max) {
    const extensions = new Set(newAlerts.map((finding) => finding.extensionId));
    const n = extensions.size;
    return [
      {
        id: `summary:${now.toISOString()}`,
        title: 'Extension Watchdog',
        message: `${n} extension${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} your attention.`,
      },
    ];
  }
  return newAlerts.map((finding) => ({
    id: finding.key,
    title: finding.title,
    message: `${finding.extensionName}: ${finding.detail}`,
  }));
}
