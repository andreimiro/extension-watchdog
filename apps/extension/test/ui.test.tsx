import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import type { Finding, LocalSnapshot } from '@watchdog/core';
import { tileColorFor } from '@watchdog/brand';
import { App, shouldShowRatingAsk, type UiActions, type UiState } from '../src/ui/App';
import { feedLine } from '../src/ui/FeedStatus';

afterEach(cleanup);

const NOW = new Date('2026-12-16T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();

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
    now: NOW,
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

/** The gauge position custom property set on the .ew-gauge element. */
function gaugePos(): string {
  const gauge = document.querySelector('.ew-gauge');
  return gauge instanceof HTMLElement ? gauge.style.getPropertyValue('--ew-gauge-pos') : '(no gauge)';
}

/** The risk word rendered in the risk footer. */
function riskWord(): string {
  const word = document.querySelector('.ew-app__risk-word');
  return word instanceof HTMLElement ? (word.textContent ?? '') : '(no risk word)';
}

/** Opens the info bar details that hold Settings and Rescan. */
function openInfobar(): void {
  fireEvent.click(document.querySelector('.ew-infobar')!);
}

describe('StatusHeader', () => {
  it('all clear with twelve extensions', () => {
    const snapshots = Array.from({ length: 12 }, (_, i) =>
      snapshot({ id: `id${String(i).padStart(30, 'a')}`, name: `Extension ${i}` }),
    );
    renderApp({ snapshots });
    expect(screen.getByText('All clear. No warning signs in your 12 extensions.')).toBeTruthy();
  });

  it('all clear uses the singular for one extension', () => {
    renderApp({ snapshots: [snapshot()] });
    expect(screen.getByText('All clear. No warning signs in your 1 extension.')).toBeTruthy();
  });

  it('one high finding needs attention, singular form', () => {
    renderApp({
      snapshots: [snapshot()],
      findings: [finding({ severity: 'high' })],
    });
    expect(screen.getByText('1 extension needs your attention.')).toBeTruthy();
  });

  it('medium finding is worth a look, singular form', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'medium' })] });
    expect(screen.getByText('1 extension worth a look.')).toBeTruthy();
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
    expect(screen.getByText('1 extension needs your attention.')).toBeTruthy();
  });
});

describe('brand shell', () => {
  it('roots the app in ew-app with compact density', () => {
    const { container } = renderApp();
    const root = container.firstElementChild as HTMLElement;
    expect(root.classList.contains('ew-app')).toBe(true);
    expect(root.getAttribute('data-ew-density')).toBe('compact');
  });

  it('card header: Your extensions, installed count, last-check pill', () => {
    renderApp({ snapshots: [snapshot()], lastScanAt: NOW_ISO });
    expect(screen.getByText('Your extensions')).toBeTruthy();
    expect(screen.getByText('1 installed')).toBeTruthy();
    expect(screen.getByText('Last check: just now')).toBeTruthy();
  });

  it('header pill reads Never checked before the first scan', () => {
    renderApp({ lastScanAt: null });
    expect(screen.getByText('Never checked')).toBeTruthy();
  });

  it('dashboard variant shows the logo lockup; the panel does not', () => {
    render(<App state={state()} actions={actions()} variant="dashboard" />);
    expect(screen.getByText('Extension Watchdog')).toBeTruthy();
    expect(document.querySelector('.ew-logo')).toBeTruthy();
    cleanup();
    render(<App state={state()} actions={actions()} variant="panel" />);
    expect(document.querySelector('.ew-logo')).toBeNull();
  });

  it('dashboard blobs sit in a full-width backdrop behind the content', () => {
    render(<App state={state()} actions={actions()} variant="dashboard" />);
    const backdrop = document.querySelector('.ew-app__backdrop')!;
    expect(backdrop.getAttribute('aria-hidden')).toBe('true');
    expect(backdrop.querySelectorAll('.ew-blob').length).toBe(2);
  });

  it('opens the quiet list by default when nothing is flagged', () => {
    renderApp({ snapshots: [snapshot()] });
    const quiet = screen.getByText('Tab Tidy').closest('details')!;
    expect(quiet.open).toBe(true);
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
    // The summary carries its own expand affordance (chevron).
    expect(quiet!.querySelector('summary .ew-icon')).toBeTruthy();
  });

  it('hides Disable when the extension is already disabled', () => {
    renderApp({
      snapshots: [snapshot({ enabled: false })],
      findings: [finding()],
    });
    expect(screen.queryByText('Disable')).toBeNull();
    expect(screen.getByText('Version 2.4.0 · Disabled')).toBeTruthy();
  });

  it('hides Disable when it cannot be disabled (policy install)', () => {
    renderApp({
      snapshots: [snapshot({ mayDisable: false })],
      findings: [finding()],
    });
    expect(screen.queryByText('Disable')).toBeNull();
  });

  it('shows Disable only on flagged rows, in the quieter secondary style', () => {
    const uiActions = actions();
    renderApp({ snapshots: [snapshot()], findings: [finding()] }, uiActions);
    const disable = screen.getByText('Disable').closest('button')!;
    expect(disable.classList.contains('ew-btn--secondary')).toBe(true);
    expect(disable.classList.contains('ew-btn--primary')).toBe(false);
    fireEvent.click(disable);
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

  it('clean rows are plain: no card block, no per-row buttons', () => {
    renderApp({ snapshots: [snapshot()] });
    const card = screen.getByTestId('extension-card');
    expect(card.classList.contains('ew-app__card--plain')).toBe(true);
    expect(screen.queryByText('Open store page')).toBeNull();
    expect(screen.queryByText('Disable')).toBeNull();
  });

  it('the status pill is the row\'s trailing element at every width', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'medium' })] });
    const row = screen.getByTestId('extension-card').querySelector('.ew-row')!;
    expect(row.lastElementChild!.classList.contains('ew-pill')).toBe(true);
    expect(row.lastElementChild!.classList.contains('ew-pill--warn')).toBe(true);
  });

  it('row second line shows the version', () => {
    renderApp({ snapshots: [snapshot()] });
    expect(screen.getByText('Version 2.4.0')).toBeTruthy();
  });

  it('warn tone: medium finding tints the whole card block and gives the Review pill', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'medium' })] });
    const card = screen.getByTestId('extension-card');
    expect(card.classList.contains('ew-app__card--warn')).toBe(true);
    expect(card.classList.contains('ew-app__card--plain')).toBe(false);
    const row = card.querySelector('.ew-row')!;
    expect(row.classList.contains('ew-row--warn')).toBe(true);
    const pill = row.querySelector('.ew-pill')!;
    expect(pill.classList.contains('ew-pill--warn')).toBe(true);
    expect(pill.textContent).toBe('Review');
  });

  it('danger tone: high finding tints the whole card block and gives the Needs attention pill', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'high' })] });
    const card = screen.getByTestId('extension-card');
    expect(card.classList.contains('ew-app__card--danger')).toBe(true);
    const row = card.querySelector('.ew-row')!;
    expect(row.classList.contains('ew-row--danger')).toBe(true);
    const pill = row.querySelector('.ew-pill')!;
    expect(pill.classList.contains('ew-pill--danger')).toBe(true);
    expect(pill.textContent).toBe('Needs attention');
  });

  it('critical finding gives the Act now pill', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'critical' })] });
    const row = screen.getByTestId('extension-card').querySelector('.ew-row')!;
    expect(row.querySelector('.ew-pill')!.textContent).toBe('Act now');
  });

  it('info finding gives the neutral Note pill', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'info' })] });
    const row = screen.getByTestId('extension-card').querySelector('.ew-row')!;
    const pill = row.querySelector('.ew-pill')!;
    expect(pill.classList.contains('ew-pill--neutral')).toBe(true);
    expect(pill.textContent).toBe('Note');
  });

  it('clean rows carry the ok No issues pill', () => {
    renderApp({ snapshots: [snapshot()] });
    const row = screen.getByTestId('extension-card').querySelector('.ew-row')!;
    const pill = row.querySelector('.ew-pill')!;
    expect(pill.classList.contains('ew-pill--ok')).toBe(true);
    expect(pill.textContent).toBe('No issues');
  });

  it('letter tile: first letter of the name, color from the id char codes', () => {
    const id = 'aaaabbbbccccddddeeeeffffgggghhhh';
    renderApp({ snapshots: [snapshot({ id, name: 'adblock lite' })] });
    const tile = screen.getByTestId('extension-card').querySelector('.ew-tile')!;
    expect(tile.textContent).toBe('A');
    expect(tile.classList.contains(`ew-tile--${tileColorFor(id)}`)).toBe(true);
  });

  it('glyphs: broad host access and sensitive permissions sit under the version line', () => {
    renderApp({
      snapshots: [snapshot({ hostPermissions: ['<all_urls>'], permissions: ['cookies'] })],
    });
    expect(screen.getByLabelText('Can read and change all websites')).toBeTruthy();
    expect(screen.getByLabelText('Has sensitive permissions')).toBeTruthy();
    const glyphs = screen.getByLabelText('Can read and change all websites').closest('.ew-glyphs')!;
    expect(glyphs.parentElement!.querySelector('.ew-app__row-name')).toBeTruthy();
    expect(glyphs.parentElement!.querySelector('.ew-app__row-desc')).toBeTruthy();
  });

  it('glyphs: plain extensions get neither label', () => {
    renderApp({ snapshots: [snapshot()] });
    expect(screen.queryByLabelText('Can read and change all websites')).toBeNull();
    expect(screen.queryByLabelText('Has sensitive permissions')).toBeNull();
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
});

describe('RiskSummary', () => {
  it('no findings: Low at 12% with the Overall risk label', () => {
    renderApp({ snapshots: [snapshot()] });
    expect(riskWord()).toBe('Low');
    expect(gaugePos()).toBe('12%');
    expect(screen.getByText('Overall risk')).toBeTruthy();
  });

  it('one medium finding: Medium at 50%', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'medium' })] });
    expect(riskWord()).toBe('Medium');
    expect(gaugePos()).toBe('50%');
  });

  it('a critical finding: High at 95%', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ severity: 'critical' })] });
    expect(riskWord()).toBe('High');
    expect(gaugePos()).toBe('95%');
  });

  it('dismissive findings do not raise the risk', () => {
    renderApp({ snapshots: [snapshot()], findings: [finding({ key: 'k1', severity: 'high' })], dismissed: ['k1'] });
    expect(riskWord()).toBe('Low');
    expect(gaugePos()).toBe('12%');
  });
});

describe('FeedStatus', () => {
  it('ok line shows the feed date in the info bar', () => {
    renderApp();
    expect(screen.getByText('Feed updated 2026-12-10.')).toBeTruthy();
    expect(document.querySelector('.ew-infobar')).toBeTruthy();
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
  it('toggles notifications and rescans from the info bar', () => {
    const uiActions = actions();
    renderApp({}, uiActions);
    openInfobar();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(uiActions.setNotifications).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByText('Rescan'));
    expect(uiActions.rescan).toHaveBeenCalled();
  });

  it('the info bar holds Settings and the feed line, closed by default', () => {
    renderApp();
    const details = document.querySelector('.ew-infobar')!.closest('details')!;
    expect(details.open).toBe(false);
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('shows the team mode join form and passes the token and label', () => {
    const uiActions = actions();
    renderApp({}, uiActions);
    openInfobar();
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
    openInfobar();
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
    openInfobar();
    expect(screen.getByText('Team mode paused: Seat limit reached. Ask your admin.')).toBeTruthy();
  });

  it('hides the join form when the build has no team API base', () => {
    renderApp({ teamApiBase: '' });
    openInfobar();
    expect(screen.queryByText('Join team')).toBeNull();
    expect(screen.getByText('Team mode')).toBeTruthy();
  });

  it('shows the server rejection under the join form', () => {
    renderApp({ teamError: 'Seat limit reached (3 devices). Ask your admin to add seats.' });
    openInfobar();
    expect(
      screen.getByText('Seat limit reached (3 devices). Ask your admin to add seats.'),
    ).toBeTruthy();
    expect(screen.getByText('Join team')).toBeTruthy();
  });
});

describe('RatingAsk', () => {
  it('renders the banner as a float with a Rate it link and reports Dismiss', () => {
    const uiActions = actions();
    renderApp({ showRatingAsk: true }, uiActions);
    expect(screen.getByText('Was this useful? A rating helps others find it.')).toBeTruthy();
    expect(screen.getByText('Rate it')).toBeTruthy();
    expect(document.querySelector('.ew-float')).toBeTruthy();
    fireEvent.click(screen.getByText('Dismiss'));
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
