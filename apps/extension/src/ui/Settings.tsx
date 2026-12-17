import { useState } from 'preact/hooks';
import { strings } from './strings';
import { Icon } from './Icon';
import { feedLine } from './FeedStatus';
import type { FeedState } from '../lib/feed-client';
import type { TeamState } from '../team/team-client';

type Props = {
  feed: FeedState;
  notifications: boolean;
  onSetNotifications: (on: boolean) => void;
  onRescan: () => void;
  team: TeamState | null;
  teamApiBase: string;
  teamError: string | null;
  onJoinTeam: (token: string, label: string) => void;
  onLeaveTeam: () => void;
};

/** The info bar (design-system section 7): the feed line, opened for Settings. */
export function Settings({
  feed,
  notifications,
  onSetNotifications,
  onRescan,
  team,
  teamApiBase,
  teamError,
  onJoinTeam,
  onLeaveTeam,
}: Props) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  const [label, setLabel] = useState('');

  return (
    <details class="ew-app__settings" open={open}>
      <summary
        class="ew-infobar"
        title={feed.error ?? undefined}
        onClick={(event) => {
          event.preventDefault();
          setOpen(!open);
        }}
      >
        <Icon name="shield" />
        <span>{feedLine(feed)}</span>
        <Icon name="chevron-down" />
      </summary>
      <div class="ew-app__settings-body">
        <h3 class="ew-app__settings-title">{strings.settings.title}</h3>
        <label class="ew-app__toggle">
          <input
            type="checkbox"
            checked={notifications}
            onChange={() => onSetNotifications(!notifications)}
          />
          {strings.settings.notifications}
        </label>
        <button type="button" class="ew-btn ew-btn--sm ew-btn--secondary" onClick={onRescan}>
          <Icon name="refresh-cw" size={14} />
          {strings.settings.rescan}
        </button>

        <h3 class="ew-app__settings-title">{strings.team.title}</h3>
        {team !== null && team.blockedReason !== null ? (
          <p class="ew-app__settings-note">{strings.team.paused}</p>
        ) : team !== null ? (
          <p class="ew-app__settings-note">{strings.team.enrolled(team.teamName)}</p>
        ) : (
          <p class="ew-app__settings-note">{strings.team.hint}</p>
        )}
        {team !== null ? (
          <button type="button" class="ew-btn ew-btn--sm ew-btn--ghost" onClick={onLeaveTeam}>
            {strings.team.leave}
          </button>
        ) : teamApiBase !== '' ? (
          <div class="ew-app__team-form">
            <label class="ew-app__field">
              {strings.team.token}
              <input type="text" value={token} onInput={(event) => setToken(event.currentTarget.value)} />
            </label>
            <label class="ew-app__field">
              {strings.team.label}
              <input type="text" value={label} onInput={(event) => setLabel(event.currentTarget.value)} />
            </label>
            {teamError !== null && <p class="ew-app__settings-note">{teamError}</p>}
            <button
              type="button"
              class="ew-btn ew-btn--sm ew-btn--secondary"
              disabled={token.trim().length === 0}
              onClick={() => onJoinTeam(token.trim(), label.trim() || 'Device')}
            >
              {strings.team.join}
            </button>
          </div>
        ) : null}
      </div>
    </details>
  );
}
