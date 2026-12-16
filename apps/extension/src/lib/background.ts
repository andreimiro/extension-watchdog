import { browser } from 'wxt/browser';
import type { AppConfig } from '../config';
import { autoEnrollFromPolicy, reportIfEnrolled } from '../team/team-client';
import { badgeFor, selectNotifications } from './alerts';
import type { ManagementInfo } from './inventory';
import { runScan, type ScanResult } from './scan';
import { dismissedItem, notifiedItem, settingsItem } from './storage';

export type BackgroundDeps = {
  getAll: () => Promise<ManagementInfo[]>;
  selfId: string;
  fetch: typeof fetch;
  config: AppConfig;
  now: () => Date;
};

const SCAN_ALARM = 'scan';
const SCAN_SOON_ALARM = 'scan-soon';
const SCAN_PERIOD_MINUTES = 360;
const SCAN_SOON_DELAY_MINUTES = 0.5;

function dashboardUrl(): string {
  return browser.runtime.getURL('/dashboard.html');
}

export function background(deps: BackgroundDeps) {
  async function afterScan(result: ScanResult): Promise<void> {
    const dismissed = new Set(await dismissedItem.getValue());
    const badge = badgeFor(result.findings, dismissed);
    await browser.action.setBadgeText({ text: badge.text });
    await browser.action.setBadgeBackgroundColor({ color: badge.color });

    const settings = await settingsItem.getValue();
    if (!settings.notifications || result.newAlerts.length === 0) return;

    const specs = selectNotifications(result.newAlerts, deps.now());
    for (const spec of specs) {
      await browser.notifications.create(spec.id, {
        type: 'basic',
        iconUrl: browser.runtime.getURL('/icon/128.png'),
        title: spec.title,
        message: spec.message,
      });
    }
    const notified = await notifiedItem.getValue();
    const keys = result.newAlerts.map((finding) => finding.key);
    await notifiedItem.setValue([...new Set([...notified, ...keys])]);
  }

  async function scan(): Promise<ScanResult> {
    const result = await runScan(deps);
    await afterScan(result);
    // Team mode only: a no-op unless this device is enrolled.
    await reportIfEnrolled(deps.fetch, result);
    return result;
  }

  async function scheduleScan(): Promise<void> {
    await browser.alarms.create(SCAN_ALARM, { periodInMinutes: SCAN_PERIOD_MINUTES });
  }

  async function scheduleScanSoon(): Promise<void> {
    // Chrome replaces an alarm with the same name, so a burst of events collapses into one scan.
    await browser.alarms.create(SCAN_SOON_ALARM, { delayInMinutes: SCAN_SOON_DELAY_MINUTES });
  }

  browser.runtime.onInstalled.addListener((details) => {
    void (async () => {
      await autoEnrollFromPolicy(deps.fetch);
      await scheduleScan();
      if (details.reason === 'install') await setupSidePanel();
      await scan();
      if (details.reason === 'install') await browser.tabs.create({ url: dashboardUrl() });
    })();
  });

  browser.runtime.onStartup.addListener(() => {
    void (async () => {
      await autoEnrollFromPolicy(deps.fetch);
      await scheduleScan();
      await scan();
    })();
  });

  for (const event of [
    browser.management.onInstalled,
    browser.management.onUninstalled,
    browser.management.onEnabled,
    browser.management.onDisabled,
  ]) {
    event.addListener(() => {
      void scheduleScanSoon();
    });
  }

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SCAN_ALARM || alarm.name === SCAN_SOON_ALARM) void scan();
  });

  browser.notifications.onClicked.addListener(() => {
    void browser.tabs.create({ url: dashboardUrl() });
  });

  browser.runtime.onMessage.addListener((message) => {
    if ((message as { type?: string } | null)?.type === 'rescan') void scan();
  });
}

async function setupSidePanel(): Promise<void> {
  await browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}
