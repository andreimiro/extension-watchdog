import { describe, expect, it } from 'vitest';
import { presentSeverity, tileColorFor, tileLetter } from '../src/severity';

describe('presentSeverity', () => {
  it.each([
    ['ok', { tone: 'ok', risk: 'low', gaugePos: '12%' }],
    ['info', { tone: 'neutral', risk: 'low', gaugePos: '12%' }],
    ['medium', { tone: 'warn', risk: 'medium', gaugePos: '50%' }],
    ['high', { tone: 'danger', risk: 'high', gaugePos: '80%' }],
    ['critical', { tone: 'danger', risk: 'high', gaugePos: '95%' }],
  ] as const)('%s maps to %s', (worst, expected) => {
    expect(presentSeverity(worst)).toEqual(expected);
  });
});

describe('tileColorFor', () => {
  it('spreads ids deterministically over the four tile colors', () => {
    expect(tileColorFor('abc')).toBe('navy');
    expect(tileColorFor('')).toBe('blue');
  });
});

describe('tileLetter', () => {
  it('uses the first letter or digit, uppercased', () => {
    expect(tileLetter('adblock lite')).toBe('A');
  });

  it('skips accents and whitespace', () => {
    expect(tileLetter('  écran')).toBe('É');
  });

  it('falls back to digits', () => {
    expect(tileLetter('123 Tabs')).toBe('1');
  });

  it('skips emoji', () => {
    expect(tileLetter('😀 Emoji Tool')).toBe('E');
  });

  it('returns ? when the name has no letter or digit', () => {
    expect(tileLetter('😀✨')).toBe('?');
  });
});
