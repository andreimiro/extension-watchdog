import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ICON_MARKUP } from '../src/icons.generated';
import { ICON_NAMES, iconSvg } from '../src/icons';

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('ICON_NAMES', () => {
  it('has exactly the icons design-system section 6 lists', () => {
    expect([...ICON_NAMES]).toEqual([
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
    ]);
  });

  it.each(ICON_NAMES)('%s has lucide markup', (name) => {
    const markup = ICON_MARKUP[name];
    expect(markup.length).toBeGreaterThan(0);
    expect(markup).toMatch(/<(path|circle|polyline|line|rect)[\s>]/);
  });
});

describe('iconSvg', () => {
  it('wraps the markup in the brand svg shell', () => {
    const svg = iconSvg('shield', 20);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('width="20"');
    expect(svg).toContain('height="20"');
    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('focusable="false"');
    expect(svg.endsWith('</svg>')).toBe(true);
  });
});

describe('logo mark', () => {
  it('is the 64x64 placeholder with the measured colors', () => {
    const logo = readFileSync(join(pkgRoot, 'assets', 'logo-mark.svg'), 'utf8');
    expect(logo).toContain('viewBox="0 0 64 64"');
    expect(logo).toContain('#034BE5');
    expect(logo).toContain('#08B1B6');
    expect(logo).toContain('#12BD83');
  });
});
