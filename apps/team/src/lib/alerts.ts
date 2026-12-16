import type { Finding } from '@watchdog/core';
import type { Env } from '../env';
import type { AppDeps } from '../index';
import { postSlack } from './slack';

/**
 * Sends one alert per high or critical finding the team has not been alerted
 * about yet. The alerts_sent row is claimed with INSERT OR IGNORE first, so a
 * retried or concurrent report cannot double-send. Delivery failures are
 * logged and never fail the report.
 */
export async function dispatchAlerts(
  env: Env,
  deps: AppDeps,
  teamId: string,
  findings: Finding[],
): Promise<number> {
  let sent = 0;
  for (const finding of findings) {
    if (finding.severity !== 'high' && finding.severity !== 'critical') continue;

    const claimed = await env.DB.prepare(
      'INSERT OR IGNORE INTO alerts_sent (team_id, finding_key, sent_at) VALUES (?, ?, ?)',
    )
      .bind(teamId, finding.key, deps.now().toISOString())
      .run();
    if ((claimed.meta.changes ?? 0) < 1) continue;

    const counted = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM device_findings f
         JOIN devices d ON d.id = f.device_id
        WHERE d.team_id = ? AND d.removed_at IS NULL AND f.key = ?`,
    )
      .bind(teamId, finding.key)
      .first<{ n: number }>();
    const deviceCount = counted?.n ?? 0;

    const text = `[Extension Watchdog] ${finding.extensionName} on ${deviceCount} device(s): ${finding.title}. ${finding.detail}`;

    const admins = await env.DB.prepare('SELECT email FROM admins WHERE team_id = ?')
      .bind(teamId)
      .all<{ email: string }>();
    const channels = await env.DB.prepare(
      'SELECT kind, target FROM alert_channels WHERE team_id = ?',
    )
      .bind(teamId)
      .all<{ kind: string; target: string }>();

    const to = [
      ...(admins.results ?? []).map((admin) => admin.email),
      ...(channels.results ?? [])
        .filter((channel) => channel.kind === 'email')
        .map((channel) => channel.target),
    ];
    try {
      if (to.length > 0) {
        await deps.email.send({
          to,
          subject: `Watchdog alert: ${finding.extensionName}`,
          text,
        });
      }
    } catch (error) {
      console.error(`alert email failed for ${finding.key}`, error);
      // Release the claim so the next report retries instead of silently
      // marking this finding as alerted.
      await env.DB.prepare('DELETE FROM alerts_sent WHERE team_id = ? AND finding_key = ?')
        .bind(teamId, finding.key)
        .run();
      continue;
    }
    for (const channel of (channels.results ?? []).filter((item) => item.kind === 'slack')) {
      try {
        await postSlack(channel.target, text, deps.fetch);
      } catch (error) {
        console.error(`alert slack post failed for ${finding.key}`, error);
      }
    }
    sent += 1;
  }
  return sent;
}
