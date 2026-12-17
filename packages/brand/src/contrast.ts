import type { ColorToken } from './tokens';

/** A foreground/background text pair and the WCAG ratio it must meet. */
export type TextPair = {
  label: string;
  fg: ColorToken | 'white';
  bg: ColorToken | 'white';
  min: 3 | 4.5;
};

/** WCAG 2.x relative luminance of a `#RRGGBB` color. */
function luminance(hex: string): number {
  const channels: [number, number, number] = [
    parseChannel(hex, 1),
    parseChannel(hex, 3),
    parseChannel(hex, 5),
  ];
  const linear = channels.map((v) => {
    const srgb = v / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function parseChannel(hex: string, offset: number): number {
  const raw = hex.slice(offset, offset + 2);
  const value = Number.parseInt(raw, 16);
  if (Number.isNaN(value)) {
    throw new Error(`Not a #RRGGBB color: ${hex}`);
  }
  return value;
}

/** WCAG 2.x contrast ratio between two `#RRGGBB` colors; order-independent. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Every text pair the design system draws, with the WCAG AA minimum from
 * design-system section 1: 4.5:1 for normal text, 3:1 for large text
 * (18.66px bold or 24px regular and above, e.g. tile letters and the
 * 20px-bold risk words).
 */
export const TEXT_PAIRS: readonly TextPair[] = [
  { label: 'ink on bg', fg: 'ink', bg: 'bg', min: 4.5 },
  { label: 'text on bg', fg: 'text', bg: 'bg', min: 4.5 },
  { label: 'text on infobar', fg: 'text', bg: 'infobar', min: 4.5 },
  { label: 'text-muted on surface', fg: 'text-muted', bg: 'surface', min: 4.5 },
  { label: 'text-muted on bg', fg: 'text-muted', bg: 'bg', min: 4.5 },
  { label: 'text-muted on warning-50', fg: 'text-muted', bg: 'warning-50', min: 4.5 },
  { label: 'text-muted on danger-50', fg: 'text-muted', bg: 'danger-50', min: 4.5 },
  { label: 'text-muted on infobar', fg: 'text-muted', bg: 'infobar', min: 4.5 },
  { label: 'text-muted on surface-tint', fg: 'text-muted', bg: 'surface-tint', min: 4.5 },
  { label: 'ink on warning-50', fg: 'ink', bg: 'warning-50', min: 4.5 },
  { label: 'ink on danger-50', fg: 'ink', bg: 'danger-50', min: 4.5 },
  { label: 'chip-text on chip-bg', fg: 'chip-text', bg: 'chip-bg', min: 4.5 },
  { label: 'success-700 on success-100', fg: 'success-700', bg: 'success-100', min: 4.5 },
  { label: 'warning-700 on warning-100', fg: 'warning-700', bg: 'warning-100', min: 4.5 },
  { label: 'danger-700 on danger-100', fg: 'danger-700', bg: 'danger-100', min: 4.5 },
  { label: 'brand-600 on surface', fg: 'brand-600', bg: 'surface', min: 4.5 },
  { label: 'brand-600 on bg', fg: 'brand-600', bg: 'bg', min: 4.5 },
  { label: 'white on brand-600', fg: 'white', bg: 'brand-600', min: 4.5 },
  { label: 'success-600 on surface', fg: 'success-600', bg: 'surface', min: 3 },
  { label: 'warning-600 on surface', fg: 'warning-600', bg: 'surface', min: 3 },
  { label: 'danger-700 on surface', fg: 'danger-700', bg: 'surface', min: 3 },
  { label: 'white on tile-blue', fg: 'white', bg: 'tile-blue', min: 3 },
  { label: 'white on tile-green', fg: 'white', bg: 'tile-green', min: 3 },
  { label: 'white on tile-navy', fg: 'white', bg: 'tile-navy', min: 3 },
  { label: 'white on tile-purple', fg: 'white', bg: 'tile-purple', min: 3 },
  { label: 'white on danger-700', fg: 'white', bg: 'danger-700', min: 4.5 },
] as const;
