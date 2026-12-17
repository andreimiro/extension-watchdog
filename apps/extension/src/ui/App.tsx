import type { Finding, LocalSnapshot } from '@watchdog/core';
import { presentSeverity } from '@watchdog/brand';
import logoMark from '@watchdog/brand/assets/logo-mark.svg?raw';
import type { FeedState } from '../lib/feed-client';
import type { TeamState } from '../team/team-client';
import { ExtensionCard } from './ExtensionCard';
import { Footer } from './Footer';
import { Icon } from './Icon';
import { RatingAsk } from './RatingAsk';
import { RiskSummary } from './RiskSummary';
import { Settings } from './Settings';
import { headerText, severityRank, worstSeverity } from './StatusHeader';
import { relativeTime } from './time';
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
  now: Date;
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

export function App({
  state,
  actions,
  variant = 'panel',
}: {
  state: UiState;
  actions: UiActions;
  variant?: 'panel' | 'dashboard';
}) {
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

  const worst = worstSeverity(visible) ?? 'ok';
  const sentence = headerText(visible, dismissed, state.snapshots.length);
  const lastCheck = state.lastScanAt
    ? strings.lastCheck(relativeTime(state.lastScanAt, state.now))
    : strings.neverChecked;

  const row = (snapshot: LocalSnapshot) => (
    <ExtensionCard
      key={snapshot.id}
      snapshot={snapshot}
      findings={byExtension.get(snapshot.id) ?? []}
      covered={!feedKnown || covered.has(snapshot.id)}
      onDisable={actions.disable}
      onOpenStore={actions.openStore}
      onDismiss={actions.dismiss}
    />
  );

  const body = (
    <>
      {state.showRatingAsk && <RatingAsk onDone={actions.ratingAskDone} />}

      <section class="ew-card">
        <header class="ew-card__header">
          <span class="ew-tile ew-tile--soft">
            <Icon name="shield" />
          </span>
          <div>
            <h2 class="ew-app__card-title">{strings.cardTitle}</h2>
            <p class="ew-app__card-subtitle">{strings.installedCount(state.snapshots.length)}</p>
          </div>
          <span class="ew-pill ew-pill--ok ew-pill--dot">{lastCheck}</span>
        </header>

        <div class="ew-app__rows">
          {flagged.map(row)}
          {quiet.length > 0 && (
            // The list most users see is the all-clear one: open it by
            // default when nothing is flagged.
            <details class="ew-app__quiet" open={flagged.length === 0 || undefined}>
              <summary>
                <span>{strings.sections.noWarningSigns(quiet.length)}</span>
                <Icon name="chevron-down" />
              </summary>
              <div class="ew-app__rows">{quiet.map(row)}</div>
            </details>
          )}
        </div>

        <RiskSummary worst={worst} sentence={sentence} />

        <Settings
          feed={state.feed}
          notifications={state.settings.notifications}
          onSetNotifications={actions.setNotifications}
          onRescan={actions.rescan}
          team={state.team}
          teamApiBase={state.teamApiBase}
          teamError={state.teamError}
          onJoinTeam={actions.joinTeam}
          onLeaveTeam={actions.leaveTeam}
        />
      </section>

      <Footer
        version={state.version}
        supportEmail={state.supportEmail}
        teamName={state.team === null ? null : state.team.teamName}
      />
    </>
  );

  if (variant === 'dashboard') {
    return (
      <div class="ew-app ew-app--dashboard" data-ew-density="compact">
        <div class="ew-app__backdrop" aria-hidden="true">
          <div class="ew-blob ew-app__blob--blue" />
          <div class="ew-blob ew-app__blob--cyan" />
        </div>
        <header class="ew-app__page-header">
          <span class="ew-logo">
            <span
              class="ew-logo__mark"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: logoMark }}
            />
            <span>{strings.productName}</span>
          </span>
        </header>
        <div class="ew-app__page-body">{body}</div>
      </div>
    );
  }

  return (
    <div class="ew-app" data-ew-density="compact">
      {body}
    </div>
  );
}
