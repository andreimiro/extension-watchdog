import { ICON_MARKUP } from './icons.generated';

/** The Lucide icon set the brand ships (design-system section 6). */
export const ICON_NAMES = [
  'shield',
  'shield-check',
  'arrow-right',
  'play',
  'circle-check',
  'zap',
  'lock',
  'eye',
  'code',
  'triangle-alert',
  'check',
  'chevron-right',
  'chevron-down',
  'target',
  'trending-up',
  'moon',
  'scissors',
  'menu',
  'star',
  'refresh-cw',
  'bell',
  'database',
  'cookie',
  'app-window',
  'mouse-pointer-click',
  'globe',
  'clock',
  'puzzle',
  'panel-right',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/** Renders a Lucide icon as an inline SVG string at the given pixel size. */
export function iconSvg(name: IconName, size = 16): string {
  const inner = ICON_MARKUP[name];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' +
    `focusable="false">${inner}</svg>`
  );
}
