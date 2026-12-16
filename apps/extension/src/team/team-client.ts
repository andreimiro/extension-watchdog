import { browser } from 'wxt/browser';
import type { ScanResult } from '../lib/scan';
import { teamItem } from '../lib/storage';

export type TeamState = {
  apiBase: string;
  deviceId: string;
  deviceKey: string;
  teamName: string;
  label: string;
  blockedReason: string | null;
};

export class TeamError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'TeamError';
  }
}

type EnrollResponse = {
  deviceId?: string;
  deviceKey?: string;
  teamName?: string;
  error?: string;
};

function trimBase(apiBase: string): string {
  return apiBase.trim().replace(/\/+$/, '');
}

/**
 * Enrolls this device with an admin-created token and stores the returned
 * credentials. The device key never leaves local storage again except in the
 * Authorization header of a report.
 */
export async function enroll(opts: {
  fetch: typeof fetch;
  apiBase: string;
  token: string;
  label: string;
}): Promise<TeamState> {
  const response = await opts.fetch(`${trimBase(opts.apiBase)}/api/enroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: opts.token, label: opts.label }),
  });
  let body: EnrollResponse | null = null;
  try {
    body = (await response.json()) as EnrollResponse;
  } catch {
    body = null;
  }
  if (!response.ok || !body?.deviceId || !body.deviceKey || !body.teamName) {
    throw new TeamError(body?.error ?? 'Enrollment failed', response.status);
  }
  const state: TeamState = {
    apiBase: trimBase(opts.apiBase),
    deviceId: body.deviceId,
    deviceKey: body.deviceKey,
    teamName: body.teamName,
    label: opts.label,
    blockedReason: null,
  };
  await teamItem.setValue(state);
  return state;
}

/**
 * Sends the scan result to the team server when this device is enrolled.
 * A 401 means the enrollment is gone server-side: forget it locally. A 402
 * means the team lost seats: pause, keep the state, and resume when the
 * server accepts reports again.
 */
export async function reportIfEnrolled(fetchFn: typeof fetch, result: ScanResult): Promise<void> {
  const team = await teamItem.getValue();
  if (!team) return;
  const response = await fetchFn(`${team.apiBase}/api/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Device ${team.deviceId}:${team.deviceKey}`,
    },
    body: JSON.stringify({ inventory: result.snapshots, findings: result.findings }),
  });
  if (response.status === 401) {
    await teamItem.setValue(null);
    return;
  }
  if (response.status === 402) {
    if (team.blockedReason !== 'Seat limit reached') {
      await teamItem.setValue({ ...team, blockedReason: 'Seat limit reached' });
    }
    return;
  }
  if (response.status === 204 && team.blockedReason !== null) {
    await teamItem.setValue({ ...team, blockedReason: null });
  }
}

/**
 * Chrome policy rollout for MSPs: when the managed storage area carries an
 * enrollment token, enroll once. Later startups see the stored team and do
 * nothing; a failed attempt is retried on the next startup.
 */
export async function autoEnrollFromPolicy(fetchFn: typeof fetch): Promise<void> {
  if (await teamItem.getValue()) return;
  const managed = await browser.storage.managed.get([
    'enrollmentToken',
    'deviceLabel',
    'apiBase',
  ]);
  const token = managed.enrollmentToken;
  const apiBase = managed.apiBase;
  if (typeof token !== 'string' || token.length === 0) return;
  if (typeof apiBase !== 'string' || apiBase.length === 0) return;
  const label =
    typeof managed.deviceLabel === 'string' && managed.deviceLabel.length > 0
      ? managed.deviceLabel
      : 'Device';
  try {
    await enroll({ fetch: fetchFn, apiBase, token, label });
  } catch {
    // Stay unenrolled; the next startup retries.
  }
}
