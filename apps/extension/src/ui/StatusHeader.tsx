import type { Finding, Severity } from '@watchdog/core';
import { strings } from './strings';

const SEVERITY_RANK: Record<Severity, number> = { info: 0, medium: 1, high: 2, critical: 3 };

export function severityRank(severity: Severity): number {
  return SEVERITY_RANK[severity];
}

export function worstSeverity(findings: readonly Finding[]): Severity | null {
  let worst: Severity | null = null;
  for (const finding of findings) {
    if (worst === null || severityRank(finding.severity) > severityRank(worst)) {
      worst = finding.severity;
    }
  }
  return worst;
}

/** The status pill label for a row whose worst finding is `worst`. */
export function severityLabel(worst: Severity | null): string {
  return worst === null ? strings.pill.ok : strings.pill[worst];
}

export function headerText(
  findings: readonly Finding[],
  dismissed: ReadonlySet<string>,
  extensionCount: number,
): string {
  const visible = findings.filter((finding) => !dismissed.has(finding.key));
  const worst = worstSeverity(visible);
  if (worst === null) return strings.header.allClear(extensionCount);

  const atOrAboveMedium = new Set(
    visible
      .filter((finding) => severityRank(finding.severity) >= severityRank('medium'))
      .map((finding) => finding.extensionId),
  );

  if (worst === 'high' || worst === 'critical') {
    return strings.header.needAttention(atOrAboveMedium.size);
  }
  if (worst === 'medium') return strings.header.needALook(atOrAboveMedium.size);
  return strings.header.infoOnly(visible.filter((finding) => finding.severity === 'info').length);
}
