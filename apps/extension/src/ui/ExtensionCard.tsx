import type { Finding, LocalSnapshot } from '@watchdog/core';
import { strings } from './strings';

type Props = {
  snapshot: LocalSnapshot;
  findings: Finding[];
  covered: boolean;
  onDisable: (id: string) => void;
  onOpenStore: (url: string) => void;
  onDismiss: (key: string) => void;
};

export function ExtensionCard({ snapshot, findings, covered, onDisable, onOpenStore, onDismiss }: Props) {
  const storeUrl = findings[0]?.storeUrl;
  return (
    <article class="card" data-testid="extension-card" data-name={snapshot.name}>
      <header class="card__header">
        <h2 class="card__name">{snapshot.name}</h2>
        <span class="card__version">v{snapshot.version}</span>
        {!snapshot.enabled && <span class="card__label">{strings.card.disabled}</span>}
      </header>

      {findings.length > 0 && (
        <ul class="card__findings">
          {findings.map((finding) => (
            <li key={finding.key} class={`finding finding--${finding.severity}`}>
              <strong class="finding__title">{finding.title}</strong>
              <p class="finding__detail">{finding.detail}</p>
              <button type="button" class="button button--ghost" onClick={() => onDismiss(finding.key)}>
                {strings.card.dismiss}
              </button>
            </li>
          ))}
        </ul>
      )}

      {!covered && <p class="card__note">{strings.card.notCovered}</p>}

      <footer class="card__actions">
        {snapshot.enabled && snapshot.mayDisable && (
          <button type="button" class="button" onClick={() => onDisable(snapshot.id)}>
            {strings.card.disable}
          </button>
        )}
        {snapshot.fromStore && storeUrl && (
          <button type="button" class="button button--ghost" onClick={() => onOpenStore(storeUrl)}>
            {strings.card.openStore}
          </button>
        )}
      </footer>
    </article>
  );
}
