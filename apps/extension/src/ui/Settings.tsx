import { useState } from 'preact/hooks';
import { strings } from './strings';
import type { TeamState } from '../team/team-client';

type Props = {
  notifications: boolean;
  onSetNotifications: (on: boolean) => void;
  onRescan: () => void;
  team: TeamState | null;
  teamApiBase: string;
  teamError: string | null;
  onJoinTeam: (token: string, label: string) => void;
  onLeaveTeam: () => void;
};

export function Settings({
  notifications,
  onSetNotifications,
  onRescan,
  team,
  teamApiBase,
  teamError,
  onJoinTeam,
  onLeaveTeam,
}: Props) {
  const [token, setToken] = useState('');
  const [label, setLabel] = useState('');

  return (
    <section class="settings">
      <h2 class="settings__title">{strings.settings.title}</h2>
      <label class="settings__row">
        <input
          type="checkbox"
          checked={notifications}
          onChange={() => onSetNotifications(!notifications)}
        />
        {strings.settings.notifications}
      </label>
      <button type="button" class="button button--ghost" onClick={onRescan}>
        {strings.settings.rescan}
      </button>

      <h2 class="settings__title">{strings.team.title}</h2>
      {team !== null && team.blockedReason !== null ? (
        <p class="settings__team-paused">{strings.team.paused}</p>
      ) : team !== null ? (
        <p class="settings__team-enrolled">{strings.team.enrolled(team.teamName)}</p>
      ) : (
        <p class="settings__team-hint">{strings.team.hint}</p>
      )}
      {team !== null ? (
        <button type="button" class="button button--ghost" onClick={onLeaveTeam}>
          {strings.team.leave}
        </button>
      ) : teamApiBase !== '' ? (
        <div class="settings__team-form">
          <label class="settings__row">
            {strings.team.token}
            <input type="text" value={token} onInput={(event) => setToken(event.currentTarget.value)} />
          </label>
          <label class="settings__row">
            {strings.team.label}
            <input type="text" value={label} onInput={(event) => setLabel(event.currentTarget.value)} />
          </label>
          {teamError !== null && <p class="settings__team-error">{teamError}</p>}
          <button
            type="button"
            class="button button--ghost"
            disabled={token.trim().length === 0}
            onClick={() => onJoinTeam(token.trim(), label.trim() || 'Device')}
          >
            {strings.team.join}
          </button>
        </div>
      ) : null}
    </section>
  );
}
