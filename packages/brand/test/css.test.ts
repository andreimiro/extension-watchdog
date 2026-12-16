import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tokensToCss } from '../src/tokens';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const read = (name: string): string => readFileSync(join(srcDir, name), 'utf8');

const CLASSES = [
  'ew-btn',
  'ew-btn--primary',
  'ew-btn--secondary',
  'ew-btn--ghost',
  'ew-btn--pill',
  'ew-btn--sm',
  'ew-chip',
  'ew-pill',
  'ew-pill--ok',
  'ew-pill--warn',
  'ew-pill--danger',
  'ew-pill--neutral',
  'ew-pill--dot',
  'ew-card',
  'ew-card__header',
  'ew-tile',
  'ew-tile--blue',
  'ew-tile--green',
  'ew-tile--navy',
  'ew-tile--purple',
  'ew-tile--soft',
  'ew-row',
  'ew-row--warn',
  'ew-row--danger',
  'ew-glyphs',
  'ew-glyph--warn',
  'ew-gauge',
  'ew-infobar',
  'ew-float',
  'ew-logo',
  'ew-blob',
  'ew-dots',
  'ew-sparkle',
  'ew-visually-hidden',
] as const;

function varReferences(css: string): string[] {
  return [...css.matchAll(/var\(\s*--ew-([a-z0-9-]+)/g)].map((m) => m[1]!);
}

/** `--ew-NAME:` definitions (value assignments, not var() reads). */
function definitions(css: string): Set<string> {
  return new Set([...css.matchAll(/--ew-([a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
}

describe('component CSS uses only defined --ew- tokens', () => {
  it('every var(--ew-*) reference resolves to a token, a local definition or the gauge position', () => {
    const components = read('components.css');
    const styles = read('styles.css');
    const defined = new Set([
      ...definitions(tokensToCss()),
      ...definitions(components),
      ...definitions(styles),
      'gauge-pos',
    ]);
    const missing = [...varReferences(components), ...varReferences(styles)].filter(
      (name) => !defined.has(name),
    );
    expect(missing).toEqual([]);
  });

  it('components.css and styles.css contain no raw color literals', () => {
    const colorLiteral = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
    expect(read('components.css')).not.toMatch(colorLiteral);
    expect(read('styles.css')).not.toMatch(colorLiteral);
  });

  it.each(CLASSES)('%s is defined in components.css', (name) => {
    expect(read('components.css')).toContain(`.${name}`);
  });
});

describe('no remote URLs in any shipped CSS', () => {
  it('src/*.css contains no http font or asset references', () => {
    const remote = /url\(\s*['"]?https?:|@import\s+['"]https?:/;
    const cssFiles = readdirSync(srcDir).filter((name) => name.endsWith('.css'));
    expect(cssFiles.length).toBeGreaterThan(0);
    for (const name of cssFiles) {
      expect(read(name), name).not.toMatch(remote);
    }
  });

  it('fonts.css imports exactly the two bundled fontsource packages', () => {
    expect(read('fonts.css')).toBe(
      "@import '@fontsource-variable/inter';\n" +
        "@import '@fontsource-variable/plus-jakarta-sans';\n",
    );
  });
});
