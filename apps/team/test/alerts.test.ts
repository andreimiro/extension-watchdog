import { assess, parseFeed, type Feed, type Finding, type LocalSnapshot } from '@watchdog/core';
import feedSample from '../../../packages/core/fixtures/feed.sample.json';
import { describe, expect, it } from 'vitest';
import { createApp, type AppDeps } from '../src/index';
import { dispatchAlerts } from '../src/lib/alerts';
import { hashToken, newToken } from '../src/lib/tokens';
import { createTeamAndAdmin, fakeEmail, fakeEnv, fakeFetch, fakeStripe } from './helpers';

const TAB_TIDY = 'aaaabbbbccccddddeeeeffffgggghhhh';
const feed: Feed = parseFeed(feedSample);
const NOW = new Date('2026-12-16T12:00:00.000Z');

const tabTidyLocal: LocalSnapshot = {
  id: TAB_TIDY,
  name: 'Tab Tidy',
  version: '2.4.0',
  enabled: true,
  installType: 'normal',
  mayDisable: true,
  fromStore: true,
  permissions: [],
  hostPermissions: [],
  seenAt: '2026-12-16T12:00:00.000Z',
};

/** The high-severity finding the core fixture produces for Tab Tidy. */
function tabTidyFinding(): Finding {
  const findings = assess({
    local: tabTidyLocal,
    entry: feed.entries.find((entry) => entry.id === TAB_TIDY),
    localChanges: [],
    incidents: feed.incidents,
    now: NOW,
  });
  expect(findings.length).toBe(1);
  return findings[0]!;
}

async function addDevice(e: { DB: D1Database }, teamId: string, label: string) {
  const id = crypto.randomUUID();
  const key = newToken();
  await e.DB.prepare(
    'INSERT INTO devices (id, team_id, label, key_hash, enrolled_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(id, teamId, label, await hashToken(key), '2026-12-01T10:00:00.000Z')
    .run();
  return { id, key };
}

async function addChannel(e: { DB: D1Database }, teamId: string, kind: string, target: string) {
  await e.DB.prepare(
    'INSERT INTO alert_channels (id, team_id, kind, target, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), teamId, kind, target, '2026-12-16T00:00:00.000Z')
    .run();
}

async function storeFinding(e: { DB: D1Database }, deviceId: string, finding: Finding) {
  await e.DB.prepare(
    'INSERT INTO device_findings (device_id, key, extension_id, severity, data) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(deviceId, finding.key, finding.extensionId, finding.severity, JSON.stringify(finding))
    .run();
}

const ALERT_TEXT =
  '[Extension Watchdog] Tab Tidy on 1 device(s): Publisher changed, then asked for more access. ' +
  'Listed publisher changed from "Jane Dev" to "New Owner LLC" on 2026-11-20. Version 2.4.0 added: cookies, <all_urls>.';

function setup() {
  const email = fakeEmail();
  const fetchFn = fakeFetch();
  const deps: AppDeps = {
    email,
    stripe: () => fakeStripe(),
    fetch: fetchFn,
    now: () => NOW,
  };
  return { app: createApp(deps), email, fetchFn, deps, e: fakeEnv() };
}

describe('dispatchAlerts', () => {
  it('emails admins and email channels and posts to Slack once', async () => {
    const { email, fetchFn, deps, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com', NOW);
    const device = await addDevice(e, teamId, 'Laptop 1');
    await addChannel(e, teamId, 'email', 'security@example.com');
    await addChannel(e, teamId, 'slack', 'https://hooks.slack.com/services/T/B/X');
    const finding = tabTidyFinding();
    await storeFinding(e, device.id, finding);

    const sent = await dispatchAlerts(e, deps, teamId, [finding]);
    expect(sent).toBe(1);

    expect(email.sent.length).toBe(1);
    const message = email.sent[0]!;
    expect(message.to).toEqual(['owner@example.com', 'security@example.com']);
    expect(message.subject).toBe('Watchdog alert: Tab Tidy');
    expect(message.text).toBe(ALERT_TEXT);

    expect(fetchFn.calls.length).toBe(1);
    expect(String(fetchFn.calls[0]!.input)).toBe('https://hooks.slack.com/services/T/B/X');
    expect(JSON.parse(String((fetchFn.calls[0]!.init as { body?: string }).body))).toEqual({
      text: ALERT_TEXT,
    });
  });

  it('sends nothing for medium or info findings', async () => {
    const { email, fetchFn, deps, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com', NOW);
    const medium: Finding = {
      key: 'x:owner_changed:2026-12-16T03:00:00.000Z',
      extensionId: TAB_TIDY,
      extensionName: 'Tab Tidy',
      kind: 'owner_changed',
      severity: 'medium',
      title: 'Publisher changed',
      detail: 'd',
      detectedAt: '2026-12-16T03:00:00.000Z',
      storeUrl: 'https://chromewebstore.google.com/detail/x',
    };
    const info: Finding = {
      ...medium,
      severity: 'info',
      key: 'y:owner_changed:2026-12-16T03:00:00.000Z',
    };

    const sent = await dispatchAlerts(e, deps, teamId, [medium, info]);
    expect(sent).toBe(0);
    expect(email.sent.length).toBe(0);
    expect(fetchFn.calls.length).toBe(0);
    const rows = await e.DB.prepare('SELECT COUNT(*) AS n FROM alerts_sent').first<{ n: number }>();
    expect(rows?.n ?? 0).toBe(0);
  });

  it('retries an alert whose email failed instead of losing it', async () => {
    const { email, fetchFn, deps, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com', NOW);
    const device = await addDevice(e, teamId, 'Laptop 1');
    await addChannel(e, teamId, 'slack', 'https://hooks.slack.com/services/T/B/X');
    const finding = tabTidyFinding();
    await storeFinding(e, device.id, finding);

    const failing: typeof deps.email = {
      async send() {
        throw new Error('resend is down');
      },
    };
    const firstAttempt = await dispatchAlerts(e, { ...deps, email: failing }, teamId, [finding]);
    expect(firstAttempt).toBe(0);
    expect(fetchFn.calls.length).toBe(0);
    const claimed = await e.DB.prepare('SELECT COUNT(*) AS n FROM alerts_sent').first<{
      n: number;
    }>();
    expect(claimed?.n ?? 0).toBe(0);

    // The email service recovers: the next report claims again and sends.
    const secondAttempt = await dispatchAlerts(e, deps, teamId, [finding]);
    expect(secondAttempt).toBe(1);
    expect(email.sent.length).toBe(1);
    expect(fetchFn.calls.length).toBe(1);
  });

  it('survives a Slack failure after the email went out', async () => {
    const { email, fetchFn, deps, e } = setup();
    fetchFn.handler = () => new Response('no', { status: 404 });
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com', NOW);
    const device = await addDevice(e, teamId, 'Laptop 1');
    await addChannel(e, teamId, 'slack', 'https://hooks.slack.com/services/T/B/X');
    const finding = tabTidyFinding();
    await storeFinding(e, device.id, finding);

    const sent = await dispatchAlerts(e, deps, teamId, [finding]);
    expect(sent).toBe(1);
    expect(email.sent.length).toBe(1);
    expect(fetchFn.calls.length).toBe(1);
  });
});

describe('alerts through the report route', () => {
  it('sends exactly one alert when the same report is sent twice', async () => {
    const { app, email, fetchFn, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com', NOW);
    const device = await addDevice(e, teamId, 'Laptop 1');
    await addChannel(e, teamId, 'slack', 'https://hooks.slack.com/services/T/B/X');
    const finding = tabTidyFinding();
    await storeFinding(e, device.id, finding);

    const body = JSON.stringify({
      inventory: [tabTidyLocal],
      findings: [finding],
    });
    const auth = { 'Content-Type': 'application/json', Authorization: `Device ${device.id}:${device.key}` };
    const first = await app.request('/api/report', { method: 'POST', headers: auth, body }, e);
    expect(first.status).toBe(204);
    expect(email.sent.length).toBe(1);
    expect(fetchFn.calls.length).toBe(1);

    // Retry after a timeout: identical payload.
    const second = await app.request('/api/report', { method: 'POST', headers: auth, body }, e);
    expect(second.status).toBe(204);
    expect(email.sent.length).toBe(1);
    expect(fetchFn.calls.length).toBe(1);

    // Inventory identical: one item, not two.
    const items = await e.DB.prepare('SELECT COUNT(*) AS n FROM device_items WHERE device_id = ?')
      .bind(device.id)
      .first<{ n: number }>();
    expect(items?.n ?? 0).toBe(1);
  });
});
