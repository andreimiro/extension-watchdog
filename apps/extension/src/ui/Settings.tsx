import { strings } from './strings';

type Props = {
  notifications: boolean;
  onSetNotifications: (on: boolean) => void;
  onRescan: () => void;
};

export function Settings({ notifications, onSetNotifications, onRescan }: Props) {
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
    </section>
  );
}
