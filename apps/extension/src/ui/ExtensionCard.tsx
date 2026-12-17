import {
  BROAD_HOST_PATTERNS,
  SENSITIVE_PERMISSIONS,
  storeUrl,
  type Finding,
  type LocalSnapshot,
} from '@watchdog/core';
import { presentSeverity, tileColorFor, tileLetter } from '@watchdog/brand';
import { Icon } from './Icon';
import { severityLabel, worstSeverity } from './StatusHeader';
import { strings } from './strings';

type Props = {
  snapshot: LocalSnapshot;
  findings: Finding[];
  covered: boolean;
  onDisable: (id: string) => void;
  onOpenStore: (url: string) => void;
  onDismiss: (key: string) => void;
};

/** One extension block (design-system section 7): row, findings and actions. */
export function ExtensionCard({ snapshot, findings, covered, onDisable, onOpenStore, onDismiss }: Props) {
  const worst = worstSeverity(findings);
  const { tone, risk } = presentSeverity(worst ?? 'ok');
  // Quiet extensions read as plain rows; only flagged ones form a tinted
  // block holding their findings and actions.
  const cardTone =
    findings.length === 0
      ? 'ew-app__card--plain'
      : risk === 'medium'
        ? 'ew-app__card--warn'
        : risk === 'high'
          ? 'ew-app__card--danger'
          : '';
  const rowTone = risk === 'medium' ? 'ew-row--warn' : risk === 'high' ? 'ew-row--danger' : '';
  const versionLine =
    strings.card.version(snapshot.version) +
    (snapshot.enabled ? '' : ` · ${strings.card.disabled}`);
  const broad = snapshot.hostPermissions.some((permission) =>
    BROAD_HOST_PATTERNS.includes(permission),
  );
  const sensitive = snapshot.permissions.some((permission) =>
    SENSITIVE_PERMISSIONS.includes(permission),
  );
  // Disable is an intervention: it belongs on flagged extensions, not on
  // clean ones a nudge could talk the user out of.
  const canDisable = snapshot.enabled && snapshot.mayDisable && findings.length > 0;

  return (
    <article
      class={`ew-app__card${cardTone ? ` ${cardTone}` : ''}`}
      data-testid="extension-card"
      data-name={snapshot.name}
    >
      <div class={`ew-row${rowTone ? ` ${rowTone}` : ''}`}>
        <span class={`ew-tile ew-tile--${tileColorFor(snapshot.id)}`}>{tileLetter(snapshot.name)}</span>
        <div>
          <p class="ew-app__row-name">{snapshot.name}</p>
          <p class="ew-app__row-desc">{versionLine}</p>
          {!covered && <p class="ew-app__row-desc">{strings.card.notCovered}</p>}
          <span class="ew-glyphs">
            {broad && <Icon name="eye" label={strings.card.allWebsites} />}
            {sensitive && <Icon name="code" label={strings.card.sensitivePermissions} />}
            {tone === 'warn' || tone === 'danger' ? (
              <span class="ew-glyph--warn">
                <Icon name="triangle-alert" />
              </span>
            ) : (
              <Icon name="shield" />
            )}
          </span>
        </div>
        <span class={`ew-pill ew-pill--${tone}`}>{severityLabel(worst)}</span>
      </div>

      {findings.length > 0 && (
        <div class="ew-app__findings">
          {findings.map((finding) => (
            <div key={finding.key} class="ew-app__finding">
              <strong class="ew-app__finding-title">{finding.title}</strong>
              <p class="ew-app__finding-detail">{finding.detail}</p>
              <button
                type="button"
                class="ew-btn ew-btn--sm ew-btn--ghost"
                onClick={() => onDismiss(finding.key)}
              >
                {strings.card.dismiss}
              </button>
            </div>
          ))}
        </div>
      )}

      {findings.length > 0 && (canDisable || snapshot.fromStore) && (
        <div class="ew-app__actions">
          {canDisable && (
            <button
              type="button"
              class="ew-btn ew-btn--sm ew-btn--secondary"
              onClick={() => onDisable(snapshot.id)}
            >
              {strings.card.disable}
            </button>
          )}
          {snapshot.fromStore && (
            <button
              type="button"
              class="ew-btn ew-btn--sm ew-btn--secondary"
              onClick={() => onOpenStore(storeUrl(snapshot.id))}
            >
              {strings.card.openStore}
            </button>
          )}
        </div>
      )}
    </article>
  );
}
