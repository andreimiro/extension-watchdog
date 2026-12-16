import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import type { AppDeps } from '../src/index';
import { sendMonthlyReports } from '../src/lib/monthly';
import { hashToken, newToken } from '../src/lib/tokens';
import { createTeamAndAdmin, fakeEmail, fakeEnv, fakeFetch, fakeStripe } from './helpers';

const NOW = new Date('2027-01-01T08:00:00.000Z');

function setup() {
  const email = fakeEmail();
  const deps: AppDeps = {
    email,
    stripe: () => fakeStripe(),
    fetch: fakeFetch(),
    now: () => NOW,
  };
  return { email, deps, e: fakeEnv() };
}

async function addDevice(e: Env, teamId: string, label: string) {
  const id = crypto.randomUUID();
  await e.DB.prepare(
    'INSERT INTO devices (id, team_id, label, key_hash, enrolled_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      id,
      teamId,
      label,
      await hashToken(newToken()),
      '2026-12-01T10:00:00.000Z',
      '2026-12-20T10:00:00.000Z',
    )
    .run();
  return id;
}

async function addItem(e: Env, deviceId: string, extensionId: string, name: string) {
  await e.DB.prepare('INSERT INTO device_items (device_id, extension_id, data) VALUES (?, ?, ?)')
    .bind(
      deviceId,
      extensionId,
      JSON.stringify({ id: extensionId, name, version: '1.0.0' }),
    )
    .run();
}

async function addFinding(e: Env, deviceId: string, extensionId: string, name: string, severity: string, key: string) {
  await e.DB.prepare(
    'INSERT INTO device_findings (device_id, key, extension_id, severity, data) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(deviceId, key, extensionId, severity, JSON.stringify({ extensionName: name }))
    .run();
}

describe('sendMonthlyReports', () => {
  it('emails one report per team that has devices, none for empty teams', async () => {
    const { email, deps, e } = setup();
    const busy = await createTeamAndAdmin(e, 'busy@example.com', NOW);
    const quiet = await createTeamAndAdmin(e, 'quiet@example.com', NOW);

    const laptop1 = await addDevice(e, busy.teamId, 'Laptop 1');
    const laptop2 = await addDevice(e, busy.teamId, 'Laptop 2');
    await addItem(e, laptop1, 'aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy');
    await addItem(e, laptop2, 'aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy');
    await addFinding(e, laptop1, 'aaaabbbbccccddddeeeeffffgggghhhh', 'Tab Tidy', 'high', 'k1');
    await addFinding(e, laptop1, 'bbbbccccddddeeeeffffgggghhhhiiii', 'Color Picker Pro', 'medium', 'k2');

    const sent = await sendMonthlyReports(e, deps);
    expect(sent).toBe(1);
    expect(email.sent.length).toBe(1);
    const message = email.sent[0]!;
    expect(message.to).toEqual(['busy@example.com']);
    expect(message.subject).toBe('Your Extension Watchdog report for December 2026');
    expect(message.text).toContain('Active devices: 2');
    expect(message.text).toContain('Tab Tidy');
    expect(message.text).toContain(`${e.APP_ORIGIN}/app`);
  });
});
