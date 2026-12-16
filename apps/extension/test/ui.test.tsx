import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import type { Finding, LocalSnapshot, Severity } from '@watchdog/core';
import { App, shouldShowRatingAsk, type UiActions, type UiState } from '../src/ui/App';
import { feedLine } from '../src/ui/FeedStatus';

afterEach(cleanup);

function snapshot(overrides: Partial<LocalSnapshot> = {}): LocalSnapshot {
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
    seenAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    key: 'aaaabbbbccccddddeeeeffffgggghhhh:owner_changed:2026-12-01T00:00:00.000Z',
    extensionId: 'aaaabbbbccccddddeeeeffffgggghhhh',
    extensionName: 'Tab Tidy',
    kind: 'owner_changed',
    severity: 'medium',
    title: 'Publisher changed',
    detail: 'Listed publisher changed from "A" to "B" on 2026-12-01.',
    detectedAt: '2026-12-01T00:00:00.000Z',
    storeUrl: 'https://chromewebstore.google.com/detail/aaaabbbbccccddddeeeeffffgggghhhh',
    ...overrides,
  };
}

function actions(): UiActions {
  return {
    disable: vi.fn(),
    openStore: vi.fn(),
    dismiss: vi.fn(),
    setNotifications: vi.fn(),
    rescan: vi.fn(),
    ratingAskDone: vi.fn(),
    joinTeam: vi.fn(),
    leaveTeam: vi.fn(),
  };
}

function state(overrides: Partial<UiState> = {}): UiState {
  return {
    snapshots: [],
    findings: [],
    dismissed: [],
    feed: { status: 'ok', feed: null, generatedAt: '2026-12-10T03:00:00.000Z', error: null },
    coveredIds: [],
    settings: { notifications: true },
    showRatingAsk: false,
    lastScanAt: '2026-12-10T12:00:00.000Z',
    version: '0.1.0',
    supportEmail: 'support@watchdog.example',
    team: null,
    teamApiBase: 'https://team.example',
    teamError: null,
    ...overrides,
  };
}

function renderApp(overrides: Partial<UiState> = {}, uiActions = actions()) {
  const result = render(<App state={state(overrides)} actions={uiActions} />);
  return { ...result, actions: uiActions };
}

describe('StatusHeader', () => {
  it('all clear with twelve extensions', () => {
    const snapshots = Array.from({ length: 12 }, (_, i) =>
      snapshot({ id: `id${String(i).padStart(30, 'a')}`, name: `Extension ${i}` }),
    );
    renderApp({ snapshots });
    expect(screen.getByText('All clear. No warning signs in your 12 extensions.')).toBeTruthy();
  });

  it('one high finding needs attention (copy fixed by the PRD)', () => {
    renderApp({
      snapshots: [snapshot()],
      findings: [finding({ severity: 'high' })],
    });
    expect(screen.getByText('1 extensions need your attention.')).toBeTruthy();
  });

  it('medium finding is worth a look', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'medium' })] });
    expect(screen.getByText('1 extensions worth a look.')).toBeTruthy();
  });

  it('info findings are notes to review, counted per finding', () => {
    renderApp({
      snapshots: [snapshot(), snapshot({ id: 'bbbbccccddddeeeeffffgggghhhhiiii', name: 'Other' })],
      findings: [
        finding({ key: 'k1', severity: 'info' }),
        finding({ key: 'k2', severity: 'info', extensionId: 'bbbbccccddddeeeeffffgggghhhhiiii' }),
      ],
    });
    expect(screen.getByText('No warning signs. 2 notes to review.')).toBeTruthy();
  });

  it('counts distinct extensions, ignoring dismissed findings', () => {
    const id = 'aaaabbbbccccddddeeeeffffgggghhhh';
    renderApp({
      snapshots: [snapshot({ id })],
      findings: [
        finding({ key: 'k1', extensionId: id, severity: 'high' }),
        finding({ key: 'k2', extensionId: id, severity: 'critical' }),
        finding({ key: 'k3', extensionId: 'bbbbccccddddeeeeffffgggghhhhiiii', severity: 'high' }),
      ],
      dismissed: ['k3'],
    });
    expect(screen.getByText('1 extensions need your attention.')).toBeTruthy();
  });
});

describe('ExtensionCard', () => {
  it('orders cards by worst severity, then name', () => {
    renderApp({
      snapshots: [
        snapshot({ id: 'cc01', name: 'Medium One' }),
        snapshot({ id: 'cc02', name: 'Critical One' }),
        snapshot({ id: 'cc03', name: 'Medium Two' }),
      ],
      findings: [
        finding({ key: 'k1', extensionId: 'cc01', extensionName: 'Medium One', severity: 'medium' }),
        finding({ key: 'k2', extensionId: 'cc02', extensionName: 'Critical One', severity: 'critical' }),
        finding({ key: 'k3', extensionId: 'cc03', extensionName: 'Medium Two', severity: 'medium' }),
      ],
    });
    const names = screen.getAllByTestId('extension-card').map((card) => card.getAttribute('data-name'));
    expect(names).toEqual(['Critical One', 'Medium One', 'Medium Two']);
  });

  it('collapses extensions without findings under No warning signs (n)', () => {
    renderApp({
      snapshots: [
        snapshot({ id: 'cc01', name: 'Flagged' }),
        snapshot({ id: 'cc02', name: 'Quiet One' }),
        snapshot({ id: 'cc03', name: 'Quiet Two' }),
      ],
      findings: [finding({ key: 'k1', extensionId: 'cc01', extensionName: 'Flagged', severity: 'high' })],
    });
    expect(screen.getByText('No warning signs (2)')).toBeTruthy();
    const quiet = screen.getByText('Quiet One').closest('details');
    expect(quiet).toBeTruthy();
    expect(quiet!.open).toBe(false);
  });

  it('hides Disable when the extension is already disabled', () => {
    renderApp({
      snapshots: [snapshot({ enabled: false })],
      findings: [finding()],
    });
    expect(screen.queryByText('Disable')).toBeNull();
    expect(screen.getByText('Disabled')).toBeTruthy();
  });

  it('hides Disable when it cannot be disabled (policy install)', () => {
    renderApp({
      snapshots: [snapshot({ mayDisable: false })],
      findings: [finding()],
    });
    expect(screen.queryByText('Disable')).toBeNull();
  });

  it('shows Disable and calls the action', () => {
    const uiActions = actions();
    renderApp({ snapshots: [snapshot()], findings: [finding()] }, uiActions);
    fireEvent.click(screen.getByText('Disable'));
    expect(uiActions.disable).toHaveBeenCalledWith('aaaabbbbccccddddeeeeffffgggghhhh');
  });

  it('Dismiss calls actions.dismiss with the finding key', () => {
    const uiActions = actions();
    const flagged = finding({ key: 'aaa:owner_changed:2026-12-01T00:00:00.000Z' });
    renderApp({ snapshots: [snapshot()], findings: [flagged] }, uiActions);
    fireEvent.click(screen.getByText('Dismiss'));
    expect(uiActions.dismiss).toHaveBeenCalledWith('aaa:owner_changed:2026-12-01T00:00:00.000Z');
  });

  it('shows Open store page only for store installs', () => {
    const { rerender } = render(<App state={state({ snapshots: [snapshot()], findings: [finding()] })} actions={actions()} />);
    expect(screen.getByText('Open store page')).toBeTruthy();
    rerender(
      <App
        state={state({ snapshots: [snapshot({ fromStore: false })], findings: [finding()] })}
        actions={actions()}
      />,
    );
    expect(screen.queryByText('Open store page')).toBeNull();
  });

  it('shows the not-covered note for extensions missing from the feed', () => {
    renderApp({ snapshots: [snapshot({ id: 'uncovered' })], coveredIds: [] });
    expect(
      screen.getByText('Not tracked by the feed yet. Local permission checks still apply.'),
    ).toBeTruthy();
  });

  it('hides the not-covered note when the feed covers the extension', () => {
    renderApp({ snapshots: [snapshot({ id: 'covered' })], coveredIds: ['covered'] });
    expect(
      screen.queryByText('Not tracked by the feed yet. Local permission checks still apply.'),
    ).toBeNull();
  });

  it('hides the not-covered note when the feed is unavailable', () => {
    renderApp({
      snapshots: [snapshot({ id: 'uncovered' })],
      coveredIds: [],
      feed: { status: 'unavailable', feed: null, generatedAt: null, error: 'boom' },
    });
    expect(
      screen.queryByText('Not tracked by the feed yet. Local permission checks still apply.'),
    ).toBeNull();
  });

  it('hides a dismissed finding and moves its extension to the quiet section', () => {
    const flagged = finding({ key: 'k1' });
    renderApp({ snapshots: [snapshot()], findings: [flagged], dismissed: ['k1'] });
    expect(screen.queryByText('Publisher changed')).toBeNull();
    expect(screen.getByText('No warning signs (1)')).toBeTruthy();
  });

  it('offers the store page for a clean store install', () => {
    renderApp({ snapshots: [snapshot()] });
    expect(screen.getByText('Open store page')).toBeTruthy();
  });
});

describe('FeedStatus', () => {
  it('ok line shows the feed date', () => {
    renderApp();
    expect(screen.getByText('Feed updated 2026-12-10.')).toBeTruthy();
  });

  it('stale line', () => {
    renderApp({
      feed: { status: 'stale', feed: null, generatedAt: '2026-11-01T00:00:00.000Z', error: 'boom' },
    });
    expect(screen.getByText('Feed is more than 7 days old. Showing what we last knew.')).toBeTruthy();
  });

  it('unavailable line', () => {
    renderApp({ feed: { status: 'unavailable', feed: null, generatedAt: null, error: 'boom' } });
    expect(screen.getByText('Feed unavailable. Showing local checks only.')).toBeTruthy();
  });

  it('feedLine formats each status', () => {
    expect(feedLine({ status: 'ok', feed: null, generatedAt: '2026-12-10T03:00:00.000Z', error: null })).toBe(
      'Feed updated 2026-12-10.',
    );
    expect(feedLine({ status: 'stale', feed: null, generatedAt: '2026-11-01T00:00:00.000Z', error: null })).toBe(
      'Feed is more than 7 days old. Showing what we last knew.',
    );
    expect(feedLine({ status: 'unavailable', feed: null, generatedAt: null, error: null })).toBe(
      'Feed unavailable. Showing local checks only.',
    );
  });
});

describe('Footer', () => {
  it('links the problem report to the support mailto with the version', () => {
    renderApp();
    const link = screen.getByText('Report a problem').closest('a');
    expect(link?.getAttribute('href')).toBe(
      'mailto:support@watchdog.example?subject=Watchdog%20problem%20report%20v0.1.0',
    );
  });
});

describe('Settings', () => {
  it('toggles notifications and rescans', () => {
    const uiActions = actions();
    renderApp({}, uiActions);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(uiActions.setNotifications).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByText('Rescan now'));
    expect(uiActions.rescan).toHaveBeenCalled();
  });

  it('shows the team mode join form and passes the token and label', () => {
    const uiActions = actions();
    renderApp({}, uiActions);
    fireEvent.input(screen.getByLabelText('Enrollment token', { exact: false }), {
      target: { value: 'tok' },
    });
    fireEvent.input(screen.getByLabelText('Device label', { exact: false }), {
      target: { value: 'Laptop 1' },
    });
    fireEvent.click(screen.getByText('Join team'));
    expect(uiActions.joinTeam).toHaveBeenCalledWith('tok', 'Laptop 1');
  });

  it('states what team mode shares when enrolled, and offers to leave', () => {
    const uiActions = actions();
    renderApp(
      {
        team: {
          apiBase: 'https://team.example',
          deviceId: 'd',
          deviceKey: 'k',
          teamName: 'Acme',
          label: 'Laptop 1',
          blockedReason: null,
        },
      },
      uiActions,
    );
    expect(
      screen.getByText('Team mode: your extension list is shared with Acme.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByText('Leave team'));
    expect(uiActions.leaveTeam).toHaveBeenCalled();
  });

  it('shows the paused copy when the team hit its seat limit', () => {
    renderApp({
      team: {
        apiBase: 'https://team.example',
        deviceId: 'd',
        deviceKey: 'k',
        teamName: 'Acme',
        label: 'Laptop 1',
        blockedReason: 'Seat limit reached',
      },
    });
    expect(screen.getByText('Team mode paused: Seat limit reached. Ask your admin.')).toBeTruthy();
  });

  it('hides the join form when the build has no team API base', () => {
    renderApp({ teamApiBase: '' });
    expect(screen.queryByText('Join team')).toBeNull();
    expect(screen.getByText('Team mode')).toBeTruthy();
  });

  it('shows the server rejection under the join form', () => {
    renderApp({ teamError: 'Seat limit reached (3 devices). Ask your admin to add seats.' });
    expect(
      screen.getByText('Seat limit reached (3 devices). Ask your admin to add seats.'),
    ).toBeTruthy();
    expect(screen.getByText('Join team')).toBeTruthy();
  });
});

describe('RatingAsk', () => {
  it('renders the banner and reports it done', () => {
    const uiActions = actions();
    renderApp({ showRatingAsk: true }, uiActions);
    expect(screen.getByText('Was this useful? A rating helps others find it.')).toBeTruthy();
    fireEvent.click(screen.getByText('Not now'));
    expect(uiActions.ratingAskDone).toHaveBeenCalled();
  });

  it('is hidden when not due', () => {
    renderApp({ showRatingAsk: false });
    expect(screen.queryByText('Was this useful? A rating helps others find it.')).toBeNull();
  });
});

describe('shouldShowRatingAsk', () => {
  const now = new Date('2026-12-16T12:00:00.000Z');
  const sevenDaysAgo = '2026-12-09T12:00:00.000Z';
  const sixDaysAgo = '2026-12-10T12:00:00.000Z';

  it('is false at 6 days', () => {
    expect(shouldShowRatingAsk(sixDaysAgo, 1, null, now)).toBe(false);
  });

  it('is true at 7 days with at least one action', () => {
    expect(shouldShowRatingAsk(sevenDaysAgo, 1, null, now)).toBe(true);
  });

  it('is false without any action', () => {
    expect(shouldShowRatingAsk(sevenDaysAgo, 0, null, now)).toBe(false);
  });

  it('is false once shown', () => {
    expect(shouldShowRatingAsk(sevenDaysAgo, 1, '2026-12-15T00:00:00.000Z', now)).toBe(false);
  });

  it('is false with no install date', () => {
    expect(shouldShowRatingAsk(null, 1, null, now)).toBe(false);
  });
});
