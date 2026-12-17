import type { Severity } from '@watchdog/core';
import { presentSeverity } from '@watchdog/brand';
import { strings } from './strings';

type Props = { worst: Severity | 'ok'; sentence: string };

/**
 * The card's risk footer (design-system section 7): the Overall risk label,
 * the risk word, the PRD status sentence, and the gauge whose marker sits at
 * the position the worst severity maps to.
 */
export function RiskSummary({ worst, sentence }: Props) {
  const { risk, gaugePos } = presentSeverity(worst);
  return (
    <footer class="ew-app__risk">
      <div class="ew-app__risk-text">
        <p class="ew-app__small-label">{strings.overallRisk}</p>
        <p class={`ew-app__risk-word ew-app__risk-word--${risk}`}>{strings.riskWord[risk]}</p>
        <p class="ew-app__risk-sentence">{sentence}</p>
      </div>
      <div class="ew-gauge" style={{ '--ew-gauge-pos': gaugePos }}>
        <div class="ew-gauge__track">
          <span class="ew-gauge__marker" />
        </div>
        <div class="ew-gauge__labels">
          <span>{strings.gaugeLabels.low}</span>
          <span>{strings.gaugeLabels.medium}</span>
          <span>{strings.gaugeLabels.high}</span>
        </div>
      </div>
    </footer>
  );
}
