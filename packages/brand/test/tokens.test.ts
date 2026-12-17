import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colors, gradients, tokensToCss } from '../src/tokens';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

describe('colors', () => {
  it('carries the measured values verbatim', () => {
    expect(colors.bg).toBe('#FBFCFE');
    expect(colors.ink).toBe('#0A1640');
    expect(colors['warning-50']).toBe('#FEF2E2');
    expect(colors['tile-green']).toBe('#0FA96F');
    expect(colors['danger-700']).toBe('#B42318');
  });

  it('has every color token from design-system section 2', () => {
    expect(Object.keys(colors).length).toBe(35);
  });
});

describe('gradients', () => {
  it('has the button gradient', () => {
    expect(gradients.gradient).toBe('linear-gradient(90deg, #034BE5 0%, #08B1B6 100%)');
  });
});

describe('tokensToCss', () => {
  it('starts with the bg token', () => {
    expect(tokensToCss().startsWith(':root {\n  --ew-bg: #FBFCFE;\n')).toBe(true);
  });

  it('matches the committed tokens.css', () => {
    const committed = readFileSync(join(srcDir, 'tokens.css'), 'utf8');
    expect(
      committed,
      'tokens.css is stale: run pnpm --filter @watchdog/brand tokens',
    ).toBe(tokensToCss());
  });
});
