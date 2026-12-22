import { describe, expect, it } from 'vitest';
import type { LocalSnapshot, Finding } from '@watchdog/core';
import { createApp, type AppDeps } from '../src/index';
import { hashToken, newToken } from '../src/lib/tokens';
import { createTeamAndAdmin, fakeEmail, fakeEnv, fakeFetch, fakeStripe } from './helpers';

function setup() {
  const deps: AppDeps = {
    email: fakeEmail(),
    stripe: () => fakeStripe(),
    fetch: fakeFetch(),
    now: () => new Date('2026-12-16T12:00:00.000Z'),
  };
  return { app: createApp(deps), e: fakeEnv() };
}

type Device = { id: string; key: string; teamId: string };

async function addDevice(
  e: { DB: D1Database },
  teamId: string,
  label: string,
  enrolledAt = '2026-12-01T10:00:00.000Z',
): Promise<Device> {
  const id = crypto.randomUUID();
  const key = newToken();
  await e.DB.prepare(
    `INSERT INTO devices (id, team_id, label, key_hash, enrolled_at) VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(id, teamId, label, await hashToken(key), enrolledAt)
    .run();
  return { id, key, teamId };
}

function snapshot(id: string, name: string): LocalSnapshot {
  return {
    id,
    name,
    version: '2.4.0',
    enabled: true,
    installType: 'normal',
    mayDisable: true,
    fromStore: true,
    permissions: ['storage'],
    hostPermissions: [],
    seenAt: '2026-12-16T12:00:00.000Z',
  };
}

function finding(extensionId: string, name: string, key: string): Finding {
  return {
    key,
    extensionId,
    extensionName: name,
    kind: 'owner_changed',
    severity: 'medium',
    title: 'Publisher changed',
    detail: 'Listed publisher changed from "A" to "B" on 2026-12-16.',
    detectedAt: '2026-12-16T03:00:00.000Z',
    storeUrl: `https://chromewebstore.google.com/detail/${extensionId}`,
  };
}

async function report(
  app: ReturnType<typeof createApp>,
  e: { DB: D1Database },
  device: Device,
  body: unknown,
  auth = `Device ${device.id}:${device.key}`,
): Promise<Response> {
  return app.request(
    '/api/report',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
    e,
  );
}

async function counts(e: { DB: D1Database }, deviceId: string) {
  const items = await e.DB.prepare('SELECT COUNT(*) AS n FROM device_items WHERE device_id = ?')
    .bind(deviceId)
    .first<{ n: number }>();
  const findings = await e.DB.prepare(
    'SELECT COUNT(*) AS n FROM device_findings WHERE device_id = ?',
  )
    .bind(deviceId)
    .first<{ n: number }>();
  const seen = await e.DB.prepare('SELECT last_seen_at FROM devices WHERE id = ?')
    .bind(deviceId)
    .first<{ last_seen_at: string | null }>();
  return {
    items: items?.n ?? 0,
    findings: findings?.n ?? 0,
    lastSeen: seen?.last_seen_at ?? null,
  };
}

describe('POST /api/report', () => {
  it('stores the inventory and findings and returns 204', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');

    const response = await report(app, e, device, {
      inventory: [snapshot('aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy'), snapshot('bbbbccccddddeeeeffffgggghhhhiiii', 'Color Picker Pro')],
      findings: [finding('aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy', 'aaaabbbbccccddddeeeeffffgggghhhh:owner_changed:2026-12-16T03:00:00.000Z')],
    });
    expect(response.status).toBe(204);
    const state = await counts(e, device.id);
    expect(state.items).toBe(2);
    expect(state.findings).toBe(1);
    expect(state.lastSeen).toBe('2026-12-16T12:00:00.000Z');
  });

  it('replaces the inventory instead of appending', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    await report(app, e, device, {
      inventory: [snapshot('aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy')],
      findings: [],
    });
    await report(app, e, device, {
      inventory: [snapshot('bbbbccccddddeeeeffffgggghhhhiiii', 'Color Picker Pro')],
      findings: [],
    });
    const state = await counts(e, device.id);
    expect(state.items).toBe(1);
    const item = await e.DB.prepare('SELECT data FROM device_items WHERE device_id = ?')
      .bind(device.id)
      .first<{ data: string }>();
    expect(JSON.parse(item!.data).name).toBe('Color Picker Pro');
  });

  it('rejects more than 500 items with 400', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    const inventory = Array.from({ length: 501 }, (_, i) =>
      snapshot(`id${String(i).padStart(28, 'a')}`, `Extension ${i}`),
    );
    const response = await report(app, e, device, { inventory, findings: [] });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid request' });
  });

  it('rejects a schema-invalid item with 400', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    const response = await report(app, e, device, {
      inventory: [{ id: 'x', name: 5 }],
      findings: [],
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid request' });
  });

  it('rejects a body over 1 MB with 413', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    const small = JSON.stringify({ inventory: [snapshot('aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy')], findings: [] });
    const response = await report(app, e, device, `${small} ${' '.repeat(1_100_000)}`);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'Payload too large' });
  });

  it('stops reading an endless oversized body instead of buffering it', async () => {
    const { app, e } = setup();
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(16_384).fill(120));
      },
    });
    const response = await app.request('/api/report', { method: 'POST', body: endless }, e);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'Payload too large' });
  });

  it('rejects a wrong device key with 401', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    const response = await report(app, e, device, { inventory: [], findings: [] }, `Device ${device.id}:wrong-key-value`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
  });

  it('rejects a removed device with 401', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    await e.DB.prepare('UPDATE devices SET removed_at = ? WHERE id = ?')
      .bind('2026-12-15T00:00:00.000Z', device.id)
      .run();
    const response = await report(app, e, device, { inventory: [], findings: [] });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
  });

  it('stores one row per extension id and finding key when a report repeats them', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const device = await addDevice(e, teamId, 'Laptop 1');
    const item = snapshot('aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy');
    const alert = finding('aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy', 'x:owner_changed:2026-12-16T03:00:00.000Z');

    const response = await report(app, e, device, {
      inventory: [item, { ...item }],
      findings: [alert, { ...alert }],
    });
    expect(response.status).toBe(204);
    const state = await counts(e, device.id);
    expect(state.items).toBe(1);
    expect(state.findings).toBe(1);
  });

  it('rejects a device past the seat limit with 402', async () => {
    const { app, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const older = await addDevice(e, teamId, 'Laptop 1', '2026-12-01T10:00:00.000Z');
    const newer = await addDevice(e, teamId, 'Laptop 2', '2026-12-02T10:00:00.000Z');
    await e.DB.prepare('UPDATE teams SET seat_limit = 1 WHERE id = ?').bind(teamId).run();

    const ok = await report(app, e, older, { inventory: [], findings: [] });
    expect(ok.status).toBe(204);
    const blocked = await report(app, e, newer, { inventory: [], findings: [] });
    expect(blocked.status).toBe(402);
    expect(await blocked.json()).toEqual({ error: 'Seat limit reached' });
  });
});
