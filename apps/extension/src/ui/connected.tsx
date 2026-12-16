import { render } from 'preact';
import { browser } from 'wxt/browser';
import { appConfig } from '../config';
import { cachedFeedState } from '../lib/feed-client';
import {
  actedCountItem,
  dismissedItem,
  feedCacheItem,
  findingsItem,
  installedAtItem,
  lastScanAtItem,
  ratingAskItem,
  settingsItem,
  snapshotsItem,
  teamItem,
} from '../lib/storage';
import { enroll } from '../team/team-client';
import { App, shouldShowRatingAsk, type UiActions, type UiState } from './App';
import './styles.css';

const WATCHED = [
  snapshotsItem,
  findingsItem,
  dismissedItem,
  feedCacheItem,
  settingsItem,
  lastScanAtItem,
  actedCountItem,
  teamItem,
];

async function readState(showRatingAsk: boolean): Promise<UiState> {
  const [snapshots, findings, dismissed, cache, settings, lastScanAt, team] = await Promise.all([
    snapshotsItem.getValue(),
    findingsItem.getValue(),
    dismissedItem.getValue(),
    feedCacheItem.getValue(),
    settingsItem.getValue(),
    lastScanAtItem.getValue(),
    teamItem.getValue(),
  ]);
  const feed = cachedFeedState(cache, new Date());
  return {
    snapshots: Object.values(snapshots),
    findings,
    dismissed,
    feed,
    coveredIds: feed.feed?.entries.map((entry) => entry.id) ?? [],
    settings,
    showRatingAsk,
    lastScanAt,
    version: browser.runtime.getManifest().version,
    supportEmail: appConfig().supportEmail,
    team,
  };
}

async function bumpActedCount(): Promise<void> {
  await actedCountItem.setValue((await actedCountItem.getValue()) + 1);
}

export async function mountApp(root: Element): Promise<() => void> {
  const [installedAt, actedCount, ratingAsk] = await Promise.all([
    installedAtItem.getValue(),
    actedCountItem.getValue(),
    ratingAskItem.getValue(),
  ]);
  // The ask shows once ever: mark it as shown now, keep it visible for this session.
  const showRatingAsk = shouldShowRatingAsk(installedAt, actedCount, ratingAsk.shownAt, new Date());
  if (showRatingAsk) await ratingAskItem.setValue({ shownAt: new Date().toISOString() });

  const actions: UiActions = {
    disable(id) {
      void (async () => {
        await browser.management.setEnabled(id, false);
        await bumpActedCount();
      })();
    },
    openStore(url) {
      void browser.tabs.create({ url });
    },
    dismiss(key) {
      void (async () => {
        const dismissed = await dismissedItem.getValue();
        await dismissedItem.setValue([...new Set([...dismissed, key])]);
        await bumpActedCount();
      })();
    },
    setNotifications(on) {
      void settingsItem.setValue({ notifications: on });
    },
    rescan() {
      void browser.runtime.sendMessage({ type: 'rescan' });
    },
    ratingAskDone() {
      void ratingAskItem.setValue({ shownAt: new Date().toISOString() });
      void refresh(false);
    },
    joinTeam(token, label) {
      void (async () => {
        try {
          await enroll({
            fetch: (input, init) => fetch(input, init),
            apiBase: appConfig().teamApiBase,
            token,
            label,
          });
          await bumpActedCount();
        } catch {
          // A bad token or a full team leaves team mode off; the form stays
          // available so the user can retry with a working token.
        }
      })();
    },
    leaveTeam() {
      // Leaving forgets this device's credentials only; the admin removes the
      // device server-side.
      void teamItem.setValue(null);
    },
  };

  let askVisible = showRatingAsk;

  async function refresh(keepAsk = true): Promise<void> {
    if (!keepAsk) askVisible = false;
    const state = await readState(askVisible);
    render(<App state={state} actions={actions} />, root);
  }

  await refresh();

  const unwatch = WATCHED.map((item) =>
    item.watch(() => {
      void refresh();
    }),
  );
  return () => {
    for (const stop of unwatch) stop();
  };
}
