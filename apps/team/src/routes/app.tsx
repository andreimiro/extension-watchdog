import { SEVERITY_ORDER } from '@watchdog/core';
import { Hono } from 'hono';
import { STALE_DEVICE_DAYS } from '../env';
import type { AppEnv } from '../index';
import { hashToken, newToken } from '../lib/tokens';
import { AlertsPage, INVALID_CHANNEL, type ChannelRow } from '../views/Alerts';
import { DevicesPage, type DeviceRow } from '../views/Devices';
import { EnrollPage, type TokenRow } from '../views/Tokens';
import {
  ExtensionDetailPage,
  type DetailFinding,
} from '../views/ExtensionDetail';
import { Overview, type ExtensionRow, type SeverityCounts } from '../views/Overview';
import { Layout } from '../views/Layout';

type Severity = (typeof SEVERITY_ORDER)[number];

function severityRank(severity: string): number {
  return SEVERITY_ORDER.indexOf(severity as Severity);
}

function staleCutoff(now: Date): string {
  return new Date(now.getTime() - STALE_DEVICE_DAYS * 86_400_000).toISOString();
}

const DashNav = () => (
  <nav>
    <p>
      <a href="/app">Overview</a> · <a href="/app/devices">Devices</a> ·{' '}
      <a href="/app/enroll">Enroll</a> · <a href="/app/alerts">Alerts</a> ·{' '}
      <a href="/app/billing">Billing</a>
    </p>
    <form method="post" action="/logout">
      <button type="submit" class="ghost">
        Sign out
      </button>
    </form>
  </nav>
);

export { DashNav };

export const appRoutes = new Hono<AppEnv>();

appRoutes.get('/', async (c) => {
  const admin = c.get('admin')!;
  const now = c.get('deps').now();
  const cutoff = staleCutoff(now);

  const deviceStats = await c.env.DB.prepare(
    `SELECT COUNT(*) AS devices,
            SUM(CASE WHEN last_seen_at IS NULL OR last_seen_at < ? THEN 1 ELSE 0 END) AS stale
       FROM devices WHERE team_id = ? AND removed_at IS NULL`,
  )
    .bind(cutoff, admin.teamId)
    .first<{ devices: number; stale: number | null }>();

  const severityRows = await c.env.DB.prepare(
    `SELECT f.severity AS severity, COUNT(*) AS n
       FROM device_findings f JOIN devices d ON d.id = f.device_id
      WHERE d.team_id = ? AND d.removed_at IS NULL
      GROUP BY f.severity`,
  )
    .bind(admin.teamId)
    .all<{ severity: Severity; n: number }>();
  const counts: SeverityCounts = { critical: 0, high: 0, medium: 0, info: 0 };
  for (const row of severityRows.results ?? []) counts[row.severity] = row.n;

  const itemRows = await c.env.DB.prepare(
    `SELECT i.extension_id AS id, MIN(i.data) AS data, COUNT(DISTINCT i.device_id) AS devices
       FROM device_items i JOIN devices d ON d.id = i.device_id
      WHERE d.team_id = ? AND d.removed_at IS NULL
      GROUP BY i.extension_id`,
  )
    .bind(admin.teamId)
    .all<{ id: string; data: string; devices: number }>();
  const findingRows = await c.env.DB.prepare(
    `SELECT f.extension_id AS extensionId, f.severity AS severity
       FROM device_findings f JOIN devices d ON d.id = f.device_id
      WHERE d.team_id = ? AND d.removed_at IS NULL`,
  )
    .bind(admin.teamId)
    .all<{ extensionId: string; severity: Severity }>();
  const worstByExtension = new Map<string, Severity>();
  for (const row of findingRows.results ?? []) {
    const current = worstByExtension.get(row.extensionId);
    if (!current || severityRank(row.severity) > severityRank(current)) {
      worstByExtension.set(row.extensionId, row.severity);
    }
  }

  const extensions: ExtensionRow[] = (itemRows.results ?? [])
    .map((row) => ({
      id: row.id,
      name: (JSON.parse(row.data) as { name: string }).name,
      worst: worstByExtension.get(row.id) ?? null,
      devices: row.devices,
    }))
    .sort((a, b) => {
      const bySeverity = severityRank(b.worst ?? 'info') - severityRank(a.worst ?? 'info');
      if (bySeverity !== 0) return bySeverity;
      if (b.devices !== a.devices) return b.devices - a.devices;
      return a.name.localeCompare(b.name);
    });

  return c.html(
    <Layout title="Overview — Extension Watchdog">
      <DashNav />
      <Overview
        devices={deviceStats?.devices ?? 0}
        stale={deviceStats?.stale ?? 0}
        counts={counts}
        extensions={extensions}
      />
    </Layout>,
  );
});

appRoutes.get('/extensions/:id', async (c) => {
  const admin = c.get('admin')!;
  const extensionId = c.req.param('id');

  const itemRows = await c.env.DB.prepare(
    `SELECT d.label AS label, MIN(i.data) AS data
       FROM device_items i JOIN devices d ON d.id = i.device_id
      WHERE d.team_id = ? AND d.removed_at IS NULL AND i.extension_id = ?`,
  )
    .bind(admin.teamId, extensionId)
    .all<{ label: string; data: string }>();
  if ((itemRows.results ?? []).length === 0) {
    return c.text('Not Found', 404);
  }

  const findingRows = await c.env.DB.prepare(
    `SELECT f.data AS data
       FROM device_findings f JOIN devices d ON d.id = f.device_id
      WHERE d.team_id = ? AND d.removed_at IS NULL AND f.extension_id = ?`,
  )
    .bind(admin.teamId, extensionId)
    .all<{ data: string }>();
  const findings: DetailFinding[] = (findingRows.results ?? []).map((row) => {
    const parsed = JSON.parse(row.data) as DetailFinding;
    return {
      severity: parsed.severity,
      title: parsed.title,
      detail: parsed.detail,
      detectedAt: parsed.detectedAt,
      storeUrl: parsed.storeUrl,
    };
  });

  const name = (JSON.parse((itemRows.results ?? [])[0]!.data) as { name: string }).name;
  return c.html(
    <Layout title={`${name} — Extension Watchdog`}>
      <DashNav />
      <ExtensionDetailPage
        name={name}
        devices={(itemRows.results ?? []).map((row) => ({ label: row.label }))}
        findings={findings}
      />
    </Layout>,
  );
});

appRoutes.get('/devices', async (c) => {
  const admin = c.get('admin')!;
  const cutoff = staleCutoff(c.get('deps').now());
  const rows = await c.env.DB.prepare(
    `SELECT id, label, last_seen_at AS lastSeenAt FROM devices
      WHERE team_id = ? AND removed_at IS NULL ORDER BY enrolled_at, id`,
  )
    .bind(admin.teamId)
    .all<{ id: string; label: string; lastSeenAt: string | null }>();
  const devices: DeviceRow[] = (rows.results ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    lastSeenAt: row.lastSeenAt,
    stale: row.lastSeenAt === null || row.lastSeenAt < cutoff,
  }));
  return c.html(
    <Layout title="Devices — Extension Watchdog">
      <DashNav />
      <DevicesPage devices={devices} />
    </Layout>,
  );
});

appRoutes.post('/devices/:id/delete', async (c) => {
  const admin = c.get('admin')!;
  const result = await c.env.DB.prepare(
    'UPDATE devices SET removed_at = ? WHERE id = ? AND team_id = ? AND removed_at IS NULL',
  )
    .bind(c.get('deps').now().toISOString(), c.req.param('id'), admin.teamId)
    .run();
  if ((result.meta.changes ?? 0) < 1) {
    return c.text('Not Found', 404);
  }
  return c.redirect('/app/devices');
});

const ALERTS_TITLE = 'Alerts — Extension Watchdog';

async function channelsFor(db: D1Database, teamId: string): Promise<ChannelRow[]> {
  const rows = await db
    .prepare(
      'SELECT id, kind, target FROM alert_channels WHERE team_id = ? ORDER BY created_at, id',
    )
    .bind(teamId)
    .all<ChannelRow>();
  return rows.results ?? [];
}

appRoutes.get('/alerts', async (c) => {
  const admin = c.get('admin')!;
  return c.html(
    <Layout title={ALERTS_TITLE}>
      <DashNav />
      <AlertsPage channels={await channelsFor(c.env.DB, admin.teamId)} error={null} />
    </Layout>,
  );
});

appRoutes.post('/alerts', async (c) => {
  const admin = c.get('admin')!;
  const body = await c.req.parseBody();
  const kind = String(body.kind ?? '');
  const target = String(body.target ?? '').trim();
  const valid =
    target.length > 0 &&
    ((kind === 'slack' && target.startsWith('https://hooks.slack.com/')) ||
      (kind === 'email' && (target.match(/@/g) ?? []).length === 1));
  if (!valid) {
    return c.html(
      <Layout title={ALERTS_TITLE}>
        <DashNav />
        <AlertsPage channels={await channelsFor(c.env.DB, admin.teamId)} error={INVALID_CHANNEL} />
      </Layout>,
      400,
    );
  }
  await c.env.DB.prepare(
    'INSERT INTO alert_channels (id, team_id, kind, target, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), admin.teamId, kind, target, c.get('deps').now().toISOString())
    .run();
  return c.redirect('/app/alerts');
});

appRoutes.post('/alerts/:id/delete', async (c) => {
  const admin = c.get('admin')!;
  await c.env.DB.prepare('DELETE FROM alert_channels WHERE id = ? AND team_id = ?')
    .bind(c.req.param('id'), admin.teamId)
    .run();
  return c.redirect('/app/alerts');
});

const ENROLL_TITLE = 'Enroll devices — Extension Watchdog';

async function tokensFor(db: D1Database, teamId: string): Promise<TokenRow[]> {
  const rows = await db
    .prepare(
      `SELECT id, label, created_at, revoked_at FROM enrollment_tokens
        WHERE team_id = ? ORDER BY created_at DESC, id`,
    )
    .bind(teamId)
    .all<TokenRow>();
  return rows.results ?? [];
}

appRoutes.get('/enroll', async (c) => {
  const admin = c.get('admin')!;
  return c.html(
    <Layout title={ENROLL_TITLE}>
      <DashNav />
      <EnrollPage tokens={await tokensFor(c.env.DB, admin.teamId)} created={null} />
    </Layout>,
  );
});

appRoutes.post('/enroll/tokens', async (c) => {
  const admin = c.get('admin')!;
  const body = await c.req.parseBody();
  const label = String(body.label ?? '').trim() || 'Token';
  const token = newToken();
  await c.env.DB.prepare(
    'INSERT INTO enrollment_tokens (id, team_id, token_hash, label, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      admin.teamId,
      await hashToken(token),
      label,
      c.get('deps').now().toISOString(),
    )
    .run();
  return c.html(
    <Layout title={ENROLL_TITLE}>
      <DashNav />
      <EnrollPage tokens={await tokensFor(c.env.DB, admin.teamId)} created={token} />
    </Layout>,
  );
});

appRoutes.post('/enroll/tokens/:id/revoke', async (c) => {
  const admin = c.get('admin')!;
  await c.env.DB.prepare(
    'UPDATE enrollment_tokens SET revoked_at = ? WHERE id = ? AND team_id = ? AND revoked_at IS NULL',
  )
    .bind(c.get('deps').now().toISOString(), c.req.param('id'), admin.teamId)
    .run();
  return c.redirect('/app/enroll');
});
