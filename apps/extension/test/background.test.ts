import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { background } from '../src/lib/background';

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

type Triggerable = {
  addListener(fn: (...args: never[]) => unknown): void;
  trigger(...args: unknown[]): Promise<unknown[]>;
};

/** The fake browser exposes management events as not-implemented stubs; make them triggerable. */
function triggerableEvent(): Triggerable {
  const listeners: Array<(...args: never[]) => unknown> = [];
  return {
    addListener(fn) {
      listeners.push(fn);
    },
    async trigger(...args) {
      return Promise.all(listeners.map((listener) => listener(...(args as never[]))));
    },
  };
}

function deps(overrides: Record<string, unknown> = {}) {
  return {
    getAll: vi.fn(async () => []),
    selfId: 'ppppoooooonnnnmmmmllllkkkkjjjjiiii',
    fetch: vi.fn(async () => new Response('nope', { status: 500 })) as unknown as typeof fetch,
    config: {
      feedBaseUrl: 'https://f.example',
      feedPublicKeys: ['ab'],
      supportEmail: 'support@watchdog.example',
      teamApiBase: '',
    },
    now: () => new Date('2026-12-10T12:00:00.000Z'),
    ...overrides,
  };
}

describe('background', () => {
  beforeEach(() => {
    const management = fakeBrowser.management as unknown as Record<string, unknown>;
    management.onInstalled = triggerableEvent();
    management.onUninstalled = triggerableEvent();
    management.onEnabled = triggerableEvent();
    management.onDisabled = triggerableEvent();
  });

  it('runs a scan on startup and creates the scan alarm', async () => {
    background(deps());
    await fakeBrowser.runtime.onStartup.trigger();
    await flush();
    const scan = (await fakeBrowser.alarms.getAll()).find((a) => a.name === 'scan');
    expect(scan?.periodInMinutes).toBe(360);
  });

  it('collapses management events into one scan-soon alarm', async () => {
    background(deps());
    const onInstalled = fakeBrowser.management.onInstalled as unknown as Triggerable;
    await onInstalled.trigger({ id: 'a', type: 'extension' });
    await onInstalled.trigger({ id: 'b', type: 'extension' });
    await flush();
    const alarms = (await fakeBrowser.alarms.getAll()).filter((a) => a.name === 'scan-soon');
    expect(alarms).toHaveLength(1);
    expect(alarms[0]!.scheduledTime).toBeLessThanOrEqual(Date.now() + 31_000);
  });
});
