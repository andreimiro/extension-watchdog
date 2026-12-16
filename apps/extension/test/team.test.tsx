import { describe, it, expect, vi, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import type { Finding, LocalSnapshot } from '@watchdog/core';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { ScanResult } from '../src/lib/scan';
import { teamItem } from '../src/lib/storage';
import {
  autoEnrollFromPolicy,
  enroll,
  reportIfEnrolled,
  TeamError,
  type TeamState,
} from '../src/team/team-client';
import { Footer } from '../src/ui/Footer';

afterEach(() => cleanup());

const API = 'https://team.example';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fakeTeam(): TeamState {
  return {
    apiBase: API,
    deviceId: 'device-1',
    deviceKey: 'k'.repeat(43),
    teamName: 'Acme',
    label: 'Laptop 1',
    blockedReason: null,
  };
}

function snapshot(): LocalSnapshot {
  return {
    id: 'aaaabbbbccccddddeeeeffffgggghhhh',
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
}

function finding(): Finding {
  return {
    key: 'aaaabbbbccccddddeeeeffffgggghhhh:owner_changed:2026-12-16T03:00:00.000Z',
    extensionId: 'aaaabbbbccccddddeeeeffffgggghhhh',
    extensionName: 'Tab Tidy',
    kind: 'owner_changed',
    severity: 'high',
    title: 'Publisher changed',
    detail: 'Listed publisher changed from "A" to "B" on 2026-12-16.',
    detectedAt: '2026-12-16T03:00:00.000Z',
    storeUrl: 'https://chromewebstore.google.com/detail/aaaabbbbccccddddeeeeffffgggghhhh',
  };
}

function scanResult(): ScanResult {
  return {
    snapshots: [snapshot()],
    findings: [finding()],
    newAlerts: [],
    firstRun: false,
    feed: { status: 'unavailable', feed: null, generatedAt: null, error: null },
  };
}

describe('enroll', () => {
  it('posts the token and label and stores the returned state', async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({
        deviceId: 'device-1',
        deviceKey: 'k'.repeat(43),
        teamName: 'Acme',
      }),
    );
    const state = await enroll({ fetch: fetchFn, apiBase: API, token: 'tok', label: 'Laptop 1' });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = (fetchFn as unknown as Mock).mock.calls[0]!;
    expect(String(url)).toBe(`${API}/api/enroll`);
    expect((init as RequestInit).method).toBe('POST');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ token: 'tok', label: 'Laptop 1' });

    expect(state).toEqual({
      apiBase: API,
      deviceId: 'device-1',
      deviceKey: 'k'.repeat(43),
      teamName: 'Acme',
      label: 'Laptop 1',
      blockedReason: null,
    });
    expect(await teamItem.getValue()).toEqual(state);
  });

  it('throws TeamError carrying the server text on 402', async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({ error: 'Seat limit reached (3 devices). Ask your admin to add seats.' }, 402),
    );
    await expect(
      enroll({ fetch: fetchFn, apiBase: API, token: 'tok', label: 'Laptop 1' }),
    ).rejects.toThrow(new TeamError('Seat limit reached (3 devices). Ask your admin to add seats.', 402));
    expect(await teamItem.getValue()).toBeNull();
  });
});

describe('reportIfEnrolled', () => {
  it('sends the inventory and findings with device auth', async () => {
    await teamItem.setValue(fakeTeam());
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }));

    await reportIfEnrolled(fetchFn as unknown as typeof fetch, scanResult());

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = (fetchFn as unknown as Mock).mock.calls[0]!;
    expect(String(url)).toBe(`${API}/api/report`);
    const headers = new Headers((init as RequestInit).headers);
    expect(headers.get('Authorization')).toBe(`Device device-1:${'k'.repeat(43)}`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      inventory: [snapshot()],
      findings: [finding()],
    });
    expect((await teamItem.getValue())!.blockedReason).toBeNull();
  });

  it('clears the stored team on 401', async () => {
    await teamItem.setValue(fakeTeam());
    const fetchFn = vi.fn(async () => new Response(null, { status: 401 }));

    await reportIfEnrolled(fetchFn as unknown as typeof fetch, scanResult());

    expect(await teamItem.getValue()).toBeNull();
  });

  it('records the block on 402 and clears it on the next success', async () => {
    await teamItem.setValue(fakeTeam());
    const blocked = vi.fn(async () => new Response(null, { status: 402 }));
    await reportIfEnrolled(blocked as unknown as typeof fetch, scanResult());
    expect((await teamItem.getValue())!.blockedReason).toBe('Seat limit reached');

    const ok = vi.fn(async () => new Response(null, { status: 204 }));
    await reportIfEnrolled(ok as unknown as typeof fetch, scanResult());
    expect((await teamItem.getValue())!.blockedReason).toBeNull();
  });

  it('sends nothing when not enrolled', async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }));
    await reportIfEnrolled(fetchFn as unknown as typeof fetch, scanResult());
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('autoEnrollFromPolicy', () => {
  it('enrolls once from managed storage and never again', async () => {
    await fakeBrowser.storage.managed.set({
      enrollmentToken: 'tok',
      deviceLabel: 'Laptop 1',
      apiBase: API,
    });
    const fetchFn = vi.fn(async () =>
      jsonResponse({
        deviceId: 'device-1',
        deviceKey: 'k'.repeat(43),
        teamName: 'Acme',
      }),
    );

    await autoEnrollFromPolicy(fetchFn as unknown as typeof fetch);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(await teamItem.getValue()).toMatchObject({ teamName: 'Acme' });

    // Next startup: already enrolled, no second request.
    await autoEnrollFromPolicy(fetchFn as unknown as typeof fetch);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a managed enrollment token', async () => {
    const fetchFn = vi.fn(async () => jsonResponse({}));
    await autoEnrollFromPolicy(fetchFn as unknown as typeof fetch);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await teamItem.getValue()).toBeNull();
  });
});

describe('footer', () => {
  it('shows the team-mode privacy line when enrolled', () => {
    render(
      <Footer version="0.1.0" supportEmail="support@watchdog.example" teamName="Acme" />,
    );
    expect(
      screen.getByText('Team mode is on: your extension list is shared with Acme. Nothing else leaves this device.'),
    ).toBeTruthy();
  });
});

