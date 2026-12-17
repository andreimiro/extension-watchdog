import { describe, expect, it } from 'vitest';
import { contrastRatio, TEXT_PAIRS, type TextPair } from '../src/contrast';
import { colors, type ColorToken } from '../src/tokens';

function hex(token: ColorToken | 'white'): string {
  return token === 'white' ? '#FFFFFF' : colors[token];
}

describe('contrastRatio', () => {
  it('white on black is 21', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 2);
  });

  it('white on brand-600 is 6.68', () => {
    expect(contrastRatio('#FFFFFF', '#034BE5')).toBeCloseTo(6.68, 2);
  });

  it('success-500 on white is 2.43', () => {
    expect(contrastRatio('#12BD83', '#FFFFFF')).toBeCloseTo(2.43, 2);
  });

  it('argument order does not matter', () => {
    expect(contrastRatio('#034BE5', '#FFFFFF')).toBeCloseTo(
      contrastRatio('#FFFFFF', '#034BE5'),
      10,
    );
  });
});

describe('every text pair meets its WCAG minimum', () => {
  it.each(TEXT_PAIRS)('$label', (pair: TextPair) => {
    expect(contrastRatio(hex(pair.fg), hex(pair.bg))).toBeGreaterThanOrEqual(pair.min);
  });
});
