import type { Severity } from '@watchdog/core';

/** Presentation tone for a status pill or row. */
export type Tone = 'ok' | 'neutral' | 'warn' | 'danger';

/** The risk word shown next to the gauge. */
export type RiskLevel = 'low' | 'medium' | 'high';

/** Letter-tile background colors (design-system section 2). */
export type TileColor = 'blue' | 'green' | 'navy' | 'purple';

/**
 * Maps the worst finding severity to the pill tone, risk word and gauge
 * position (design-system section 7 status mapping).
 */
export function presentSeverity(worst: Severity | 'ok'): {
  tone: Tone;
  risk: RiskLevel;
  gaugePos: string;
} {
  switch (worst) {
    case 'ok':
      return { tone: 'ok', risk: 'low', gaugePos: '12%' };
    case 'info':
      return { tone: 'neutral', risk: 'low', gaugePos: '12%' };
    case 'medium':
      return { tone: 'warn', risk: 'medium', gaugePos: '50%' };
    case 'high':
      return { tone: 'danger', risk: 'high', gaugePos: '80%' };
    case 'critical':
      return { tone: 'danger', risk: 'high', gaugePos: '95%' };
  }
}

/** Deterministic tile color for an extension id (design-system section 7). */
export function tileColorFor(id: string): TileColor {
  let sum = 0;
  for (let i = 0; i < id.length; i++) {
    sum += id.charCodeAt(i);
  }
  const colors: readonly TileColor[] = ['blue', 'green', 'navy', 'purple'];
  return colors[sum % 4]!;
}

/**
 * The letter-tile glyph for an extension name: the first letter or digit,
 * uppercased for English. Emoji and symbols are skipped; a name with no
 * letter or digit at all gets "?".
 */
export function tileLetter(name: string): string {
  for (const ch of name) {
    if (/[\p{L}\p{N}]/u.test(ch)) {
      return ch.toLocaleUpperCase('en');
    }
  }
  return '?';
}
