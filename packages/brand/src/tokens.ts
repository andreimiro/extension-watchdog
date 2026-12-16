/**
 * Design tokens for Extension Watchdog.
 *
 * Every value is copied verbatim from docs/design/design-system.md sections
 * 2 to 4 (measured from docs/design/landing-hero-mockup.jpeg). Do not edit a
 * value here without editing the design system first; the contrast tests
 * fail if a change breaks WCAG AA for a text pair.
 */

/** Measured colors (design-system section 2), in table order. */
export const colors = {
  bg: '#FBFCFE',
  surface: '#FFFFFF',
  'surface-tint': '#F4F7FE',
  'blob-blue': '#E1EEFE',
  'blob-cyan': '#DEF1FA',
  border: '#E5EAF0',
  dot: '#C6D2E8',
  sparkle: '#7CC0CB',
  ink: '#0A1640',
  text: '#3B4556',
  'text-muted': '#626A78',
  'brand-600': '#034BE5',
  'brand-500': '#1C66E3',
  'teal-500': '#08B1B6',
  'chip-bg': '#D8E9F9',
  'chip-text': '#1E6CA3',
  infobar: '#E2ECF6',
  'success-100': '#D8F6EA',
  'success-500': '#12BD83',
  'success-600': '#10A875',
  'success-700': '#087C4F',
  'warning-50': '#FEF2E2',
  'warning-100': '#F8E7CB',
  'warning-600': '#A8700F',
  'warning-700': '#915E08',
  'caution-400': '#F2CE3C',
  'danger-500': '#FA5E5F',
  'danger-50': '#FEF3F2',
  'danger-100': '#FEE4E2',
  'danger-700': '#B42318',
  star: '#F6C221',
  'tile-blue': '#1175E8',
  'tile-green': '#0FA96F',
  'tile-navy': '#0F2658',
  'tile-purple': '#7239F6',
} as const;

export type ColorToken = keyof typeof colors;

/** Gradients (design-system section 2). */
export const gradients = {
  gradient: 'linear-gradient(90deg, #034BE5 0%, #08B1B6 100%)',
  'gradient-text': 'linear-gradient(90deg, #0745D7 0%, #08A496 100%)',
  'gradient-gauge': 'linear-gradient(90deg, #12BD83 0%, #F2CE3C 50%, #FA5E5F 100%)',
} as const;

/** Font stacks (design-system section 3). */
export const fonts = {
  'font-display': "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif",
  'font-body': "'Inter Variable', 'Inter', system-ui, sans-serif",
} as const;

/** Space scale (design-system section 4). */
export const space = {
  'space-1': '4px',
  'space-2': '8px',
  'space-3': '12px',
  'space-4': '16px',
  'space-5': '24px',
  'space-6': '32px',
  'space-7': '48px',
  'space-8': '64px',
  'space-9': '96px',
} as const;

/** Radius scale (design-system section 4). */
export const radius = {
  'radius-sm': '8px',
  'radius-md': '12px',
  'radius-lg': '16px',
  'radius-full': '999px',
} as const;

/** Shadows (design-system section 4). */
export const shadows = {
  'shadow-card': '0 12px 32px rgba(16, 24, 40, 0.08)',
  'shadow-float': '0 8px 24px rgba(16, 24, 40, 0.12)',
  'shadow-button': '0 6px 16px rgba(3, 75, 229, 0.25)',
} as const;

/** All token groups, in CSS output order. */
const tokenGroups = [colors, gradients, fonts, space, radius, shadows] as const;

/** Renders every token as a `:root { --ew-*: …; }` block. */
export function tokensToCss(): string {
  let css = ':root {\n';
  for (const group of tokenGroups) {
    for (const [name, value] of Object.entries(group)) {
      css += `  --ew-${name}: ${value};\n`;
    }
  }
  css += '}\n';
  return css;
}
