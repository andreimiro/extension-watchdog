import { SEVERITY_ORDER } from '@watchdog/core';
import type { Env } from '../env';
import type { AppDeps } from '../index';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

type Severity = (typeof SEVERITY_ORDER)[number];

/** First day of the month before `now`, for the report's title. */
export function previousMonth(now: Date): { name: string; year: number } {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return { name: MONTHS[date.getUTCMonth()]!, year: date.getUTCFullYear() };
}

/**
 * Monthly report email for every team with at least one active device:
 * active devices, distinct extensions, findings by severity and the top 5
 * extensions by severity then device count. Returns the number of teams
 * emailed.
 */
export async function sendMonthlyReports(env: Env, deps: AppDeps): Promise<number> {
  const { name, year } = previousMonth(deps.now());
  const subject = `Your Extension Watchdog report for ${name} ${year}`;

  const teams = await env.DB.prepare(
    `SELECT id FROM teams t
      WHERE EXISTS (SELECT 1 FROM devices d WHERE d.team_id = t.id AND d.removed_at IS NULL)`,
  ).all<{ id: string }>();

  let emailed = 0;
  for (const team of teams.results ?? []) {
    const admins = await env.DB.prepare('SELECT email FROM admins WHERE team_id = ?')
      .bind(team.id)
      .all<{ email: string }>();
    const to = (admins.results ?? []).map((admin) => admin.email);
    if (to.length === 0) continue;

    const devices = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM devices WHERE team_id = ? AND removed_at IS NULL',
    )
      .bind(team.id)
      .first<{ n: number }>();

    const items = await env.DB.prepare(
      `SELECT i.extension_id AS id, MIN(i.data) AS data, COUNT(DISTINCT i.device_id) AS devices
         FROM device_items i JOIN devices d ON d.id = i.device_id
        WHERE d.team_id = ? AND d.removed_at IS NULL
        GROUP BY i.extension_id`,
    )
      .bind(team.id)
      .all<{ id: string; data: string; devices: number }>();
    const findings = await env.DB.prepare(
      `SELECT f.extension_id AS extensionId, f.severity AS severity
         FROM device_findings f JOIN devices d ON d.id = f.device_id
        WHERE d.team_id = ? AND d.removed_at IS NULL`,
    )
      .bind(team.id)
      .all<{ extensionId: string; severity: Severity }>();

    const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, info: 0 };
    const worstByExtension = new Map<string, Severity>();
    for (const row of findings.results ?? []) {
      counts[row.severity] += 1;
      const current = worstByExtension.get(row.extensionId);
      if (!current || SEVERITY_ORDER.indexOf(row.severity) > SEVERITY_ORDER.indexOf(current)) {
        worstByExtension.set(row.extensionId, row.severity);
      }
    }

    const extensions = (items.results ?? [])
      .map((row) => ({
        name: (JSON.parse(row.data) as { name: string }).name,
        worst: worstByExtension.get(row.id) ?? null,
        devices: row.devices,
      }))
      .sort((a, b) => {
        const bySeverity =
          SEVERITY_ORDER.indexOf(b.worst ?? 'info') - SEVERITY_ORDER.indexOf(a.worst ?? 'info');
        if (bySeverity !== 0) return bySeverity;
        if (b.devices !== a.devices) return b.devices - a.devices;
        return a.name.localeCompare(b.name);
      });

    const lines = [
      `Your Extension Watchdog report for ${name} ${year}.`,
      '',
      `Active devices: ${devices?.n ?? 0}`,
      `Extensions across all devices: ${extensions.length}`,
      `Findings: ${counts.critical} critical, ${counts.high} high, ${counts.medium} medium, ${counts.info} info`,
      '',
      'Extensions worth a look first:',
    ];
    if (extensions.length === 0) {
      lines.push('No extensions have reported yet.');
    } else {
      extensions.slice(0, 5).forEach((extension, index) => {
        lines.push(
          `${index + 1}. ${extension.name} — ${extension.worst ?? 'no findings'} — on ${extension.devices} device(s)`,
        );
      });
    }
    lines.push('', `Open the dashboard: ${env.APP_ORIGIN}/app`);

    try {
      await deps.email.send({ to, subject, text: lines.join('\n') });
      emailed += 1;
    } catch (error) {
      console.error(`monthly report failed for team ${team.id}`, error);
    }
  }
  return emailed;
}
