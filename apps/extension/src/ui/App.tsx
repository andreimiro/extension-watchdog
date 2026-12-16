import type { Finding, LocalSnapshot } from '@watchdog/core';
import type { FeedState } from '../lib/feed-client';
import type { TeamState } from '../team/team-client';
import { ExtensionCard } from './ExtensionCard';
import { FeedStatus } from './FeedStatus';
import { Footer } from './Footer';
import { RatingAsk } from './RatingAsk';
import { Settings } from './Settings';
import { headerText, severityRank, worstSeverity } from './StatusHeader';
import { strings } from './strings';

export type UiState = {
  snapshots: LocalSnapshot[];
  findings: Finding[];
  dismissed: string[];
  feed: FeedState;
  coveredIds: string[];
  settings: { notifications: boolean };
  showRatingAsk: boolean;
  lastScanAt: string | null;
  version: string;
  supportEmail: string;
  team: TeamState | null;
  /** Build-time team worker origin; empty when this build has team mode off. */
  teamApiBase: string;
  /** Last join attempt's server rejection, shown under the join form. */
  teamError: string | null;
};

export type UiActions = {
  disable(id: string): void;
  openStore(url: string): void;
  dismiss(key: string): void;
  setNotifications(on: boolean): void;
  rescan(): void;
  ratingAskDone(): void;
  joinTeam(token: string, label: string): void;
  leaveTeam(): void;
};

const RATING_ASK_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldShowRatingAsk(
  installedAt: string | null,
  actedCount: number,
  shownAt: string | null,
  now: Date,
): boolean {
  if (!installedAt || shownAt) return false;
  if (actedCount < 1) return false;
  return now.getTime() - Date.parse(installedAt) >= RATING_ASK_AFTER_MS;
}

export function App({ state, actions }: { state: UiState; actions: UiActions }) {
  const dismissed = new Set(state.dismissed);
  const covered = new Set(state.coveredIds);
  const feedKnown = state.feed.status !== 'unavailable';

  const visible = state.findings.filter((finding) => !dismissed.has(finding.key));
  const byExtension = new Map<string, Finding[]>();
  for (const finding of visible) {
    const list = byExtension.get(finding.extensionId) ?? [];
    list.push(finding);
    byExtension.set(finding.extensionId, list);
  }

  const flagged = state.snapshots
    .filter((snapshot) => (byExtension.get(snapshot.id) ?? []).length > 0)
    .sort((a, b) => {
      const worstA = worstSeverity(byExtension.get(a.id)!)!;
      const worstB = worstSeverity(byExtension.get(b.id)!)!;
      const bySeverity = severityRank(worstB) - severityRank(worstA);
      if (bySeverity !== 0) return bySeverity;
      return a.name.localeCompare(b.name);
    });
  const quiet = state.snapshots
    .filter((snapshot) => (byExtension.get(snapshot.id) ?? []).length === 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <main class="app">
      <header class="app__header">
        <h1 class="app__title">{strings.productName}</h1>
        <p class="app__status">{headerText(visible, dismissed, state.snapshots.length)}</p>
        <FeedStatus feed={state.feed} />
      </header>

      {state.showRatingAsk && <RatingAsk onDone={actions.ratingAskDone} />}

      <Settings
        notifications={state.settings.notifications}
        onSetNotifications={actions.setNotifications}
        onRescan={actions.rescan}
        team={state.team}
        teamApiBase={state.teamApiBase}
        teamError={state.teamError}
        onJoinTeam={actions.joinTeam}
        onLeaveTeam={actions.leaveTeam}
      />

      <section class="cards">
        {flagged.map((snapshot) => (
          <ExtensionCard
            key={snapshot.id}
            snapshot={snapshot}
            findings={byExtension.get(snapshot.id) ?? []}
            covered={!feedKnown || covered.has(snapshot.id)}
            onDisable={actions.disable}
            onOpenStore={actions.openStore}
            onDismiss={actions.dismiss}
          />
        ))}
      </section>

      {quiet.length > 0 && (
        <details class="quiet">
          <summary>{strings.sections.noWarningSigns(quiet.length)}</summary>
          <section class="cards">
            {quiet.map((snapshot) => (
              <ExtensionCard
                key={snapshot.id}
                snapshot={snapshot}
                findings={[]}
                covered={!feedKnown || covered.has(snapshot.id)}
                onDisable={actions.disable}
                onOpenStore={actions.openStore}
                onDismiss={actions.dismiss}
              />
            ))}
          </section>
        </details>
      )}

      <Footer
        version={state.version}
        supportEmail={state.supportEmail}
        teamName={state.team === null ? null : state.team.teamName}
      />
    </main>
  );
}
