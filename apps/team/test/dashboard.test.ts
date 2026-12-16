import { describe, expect, it } from 'vitest';
import type { Finding, LocalSnapshot } from '@watchdog/core';
import type { Env } from '../src/env';
import { createApp, type AppDeps } from '../src/index';
import { hashToken, newToken } from '../src/lib/tokens';
import { createTeamAndAdmin, fakeEmail, fakeEnv, fakeFetch, fakeStripe, ORIGIN } from './helpers';

const TAB_TIDY = 'aaaabbbbccccddddeeeeffffgggghhhh';
const COLOR_PICKER = 'bbbbccccddddeeeeffffgggghhhhiiii';

function setup() {
  const deps: AppDeps = {
    email: fakeEmail(),
    stripe: () => fakeStripe(),
    fetch: fakeFetch(),
    now: () => new Date('2026-12-16T12:00:00.000Z'),
  };
  return { app: createApp(deps), e: fakeEnv() };
}

async function addDevice(
  e: Env,
  teamId: string,
  label: string,
  lastSeen: string | null,
) {
  const id = crypto.randomUUID();
  await e.DB.prepare(
    'INSERT INTO devices (id, team_id, label, key_hash, enrolled_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, teamId, label, await hashToken(newToken()), '2026-12-01T10:00:00.000Z', lastSeen)
    .run();
  return id;
}

function snapshot(id: string, name: string): LocalSnapshot {
  return {
    id,
    name,
    version: '1.0.0',
    enabled: true,
    installType: 'normal',
    mayDisable: true,
    fromStore: true,
    permissions: [],
    hostPermissions: [],
    seenAt: '2026-12-16T12:00:00.000Z',
  };
}

function finding(extensionId: string, name: string, severity: Finding['severity'], key: string): Finding {
  return {
    key,
    extensionId,
    extensionName: name,
    kind: 'owner_changed',
    severity,
    title: 'Publisher changed',
    detail: 'Listed publisher changed from "A" to "B" on 2026-12-16.',
    detectedAt: '2026-12-16T03:00:00.000Z',
    storeUrl: `https://chromewebstore.google.com/detail/${extensionId}`,
  };
}

async function reportStored(e: Env, deviceId: string, item: LocalSnapshot, findings: Finding[]) {
  await e.DB.prepare(
    'INSERT INTO device_items (device_id, extension_id, data) VALUES (?, ?, ?)',
  )
    .bind(deviceId, item.id, JSON.stringify(item))
    .run();
  for (const f of findings) {
    await e.DB.prepare(
      'INSERT INTO device_findings (device_id, key, extension_id, severity, data) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(deviceId, f.key, f.extensionId, f.severity, JSON.stringify(f))
      .run();
  }
}

function authed(session: string, init: RequestInit = {}): RequestInit {
  return { ...init, headers: { ...(init.headers ?? {}), Cookie: `wd_session=${session}` } };
}

function postForm(app: ReturnType<typeof createApp>, e: Env, path: string, session: string, fields: Record<string, string>) {
  return app.request(
    path,
    authed(session, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    }),
    e,
  );
}

describe('overview', () => {
  it('sorts extensions by worst severity then device count', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const laptop1 = await addDevice(e, teamId, 'Laptop 1', '2026-12-16T11:00:00.000Z');
    const laptop2 = await addDevice(e, teamId, 'Laptop 2', '2026-12-16T11:30:00.000Z');
    const laptop3 = await addDevice(e, teamId, 'Laptop 3', '2026-12-16T11:45:00.000Z');

    await reportStored(e, laptop1, snapshot(TAB_TIDY, 'Tab Tidy'), [finding(TAB_TIDY, 'Tab Tidy', 'high', 'k1')]);
    await reportStored(e, laptop2, snapshot(TAB_TIDY, 'Tab Tidy'), [finding(TAB_TIDY, 'Tab Tidy', 'high', 'k1')]);
    await reportStored(e, laptop3, snapshot(COLOR_PICKER, 'Color Picker Pro'), [finding(COLOR_PICKER, 'Color Picker Pro', 'medium', 'k2')]);

    const response = await app.request('/app', authed(sessionToken), e);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('Tab Tidy');
    expect(html).toContain('Color Picker Pro');
    expect(html).toContain('2 devices');
    expect(html).toContain('High');
    // Worst severity first, then device count, then name.
    expect(html.indexOf('Tab Tidy')).toBeLessThan(html.indexOf('Color Picker Pro'));
  });

  it('hides a deleted device and its extensions', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const laptop1 = await addDevice(e, teamId, 'Laptop 1', '2026-12-16T11:00:00.000Z');
    const laptop2 = await addDevice(e, teamId, 'Laptop 2', '2026-12-16T11:30:00.000Z');
    await reportStored(e, laptop1, snapshot(TAB_TIDY, 'Tab Tidy'), []);
    await reportStored(e, laptop2, snapshot(COLOR_PICKER, 'Color Picker Pro'), []);

    const del = await app.request(`/app/devices/${laptop2}/delete`, authed(sessionToken, {
      method: 'POST',
      headers: { Origin: ORIGIN },
    }), e);
    expect(del.status).toBe(302);

    const overview = await app.request('/app', authed(sessionToken), e);
    const html = await overview.text();
    expect(html).toContain('Tab Tidy');
    expect(html).not.toContain('Color Picker Pro');
  });

  it('returns 404 for another team device', async () => {
    const { app, e } = setup();
    const { sessionToken } = await createTeamAndAdmin(e, 'a@example.com');
    const { teamId: otherTeam } = await createTeamAndAdmin(e, 'b@example.com');
    const otherDevice = await addDevice(e, otherTeam, 'Other laptop', null);

    const response = await app.request(`/app/devices/${otherDevice}/delete`, authed(sessionToken, {
      method: 'POST',
      headers: { Origin: ORIGIN },
    }), e);
    expect(response.status).toBe(404);
    const row = await e.DB.prepare('SELECT removed_at FROM devices WHERE id = ?')
      .bind(otherDevice)
      .first<{ removed_at: string | null }>();
    expect(row!.removed_at).toBeNull();
  });
});

describe('devices', () => {
  it('marks devices silent for over three days as stale', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    await addDevice(e, teamId, 'Fresh laptop', '2026-12-16T11:00:00.000Z');
    await addDevice(e, teamId, 'Old laptop', '2026-12-12T11:00:00.000Z');
    await addDevice(e, teamId, 'Never-seen laptop', null);

    const response = await app.request('/app/devices', authed(sessionToken), e);
    const html = await response.text();
    expect(html).toContain('Fresh laptop');
    expect(html).toContain('Old laptop');
    expect(html).toContain('Never-seen laptop');
    // Row order follows enrollment, so check the status cell within each row.
    const rowText = (label: string) =>
      html.slice(html.indexOf(label), html.indexOf('</tr>', html.indexOf(label)));
    expect(rowText('Fresh laptop')).not.toContain('Stale');
    expect(rowText('Old laptop')).toContain('Stale');
    expect(rowText('Never-seen laptop')).toContain('Stale');
  });
});

describe('alert channels', () => {
  it('accepts a slack webhook and an email, rejects anything else', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');

    const badKind = await postForm(app, e, '/app/alerts', sessionToken, { kind: 'sms', target: '+40' });
    expect(badKind.status).toBe(400);
    expect(await badKind.text()).toContain('Enter a valid Slack webhook URL or email address.');

    const badSlack = await app.request(
      '/app/alerts',
      authed(sessionToken, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ kind: 'slack', target: 'https://example.com/hook' }).toString(),
      }),
      e,
    );
    expect(badSlack.status).toBe(400);
    expect(await badSlack.text()).toContain('Enter a valid Slack webhook URL or email address.');

    const badEmail = await app.request(
      '/app/alerts',
      authed(sessionToken, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ kind: 'email', target: 'not-an-email' }).toString(),
      }),
      e,
    );
    expect(badEmail.status).toBe(400);
    expect(await badEmail.text()).toContain('Enter a valid Slack webhook URL or email address.');

    const good = await app.request(
      '/app/alerts',
      authed(sessionToken, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ kind: 'slack', target: 'https://hooks.slack.com/services/T/B/X' }).toString(),
      }),
      e,
    );
    expect(good.status).toBe(302);
    const channels = await e.DB.prepare(
      'SELECT kind, target FROM alert_channels WHERE team_id = ?',
    )
      .bind(teamId)
      .all<{ kind: string; target: string }>();
    expect(channels.results).toEqual([
      { kind: 'slack', target: 'https://hooks.slack.com/services/T/B/X' },
    ]);
  });

  it('deletes a channel', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const id = crypto.randomUUID();
    await e.DB.prepare(
      'INSERT INTO alert_channels (id, team_id, kind, target, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(id, teamId, 'email', 'ops@example.com', '2026-12-16T00:00:00.000Z')
      .run();

    const response = await app.request(`/app/alerts/${id}/delete`, authed(sessionToken, {
      method: 'POST',
      headers: { Origin: ORIGIN },
    }), e);
    expect(response.status).toBe(302);
    const row = await e.DB.prepare('SELECT COUNT(*) AS n FROM alert_channels WHERE team_id = ?')
      .bind(teamId)
      .first<{ n: number }>();
    expect(row?.n ?? 0).toBe(0);
  });
});

describe('extension detail', () => {
  it('lists the devices that have it and its findings', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const laptop1 = await addDevice(e, teamId, 'Laptop 1', '2026-12-16T11:00:00.000Z');
    await reportStored(e, laptop1, snapshot(TAB_TIDY, 'Tab Tidy'), [
      finding(TAB_TIDY, 'Tab Tidy', 'high', 'k1'),
    ]);

    const response = await app.request(`/app/extensions/${TAB_TIDY}`, authed(sessionToken), e);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('Laptop 1');
    expect(html).toContain('Publisher changed');
  });
});
