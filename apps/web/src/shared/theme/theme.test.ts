import { describe, expect, it } from 'vitest';
import { PALETTES, resolveTheme, setPalette, usePalette, validPalette, validTheme } from './theme';

describe('2-axis theme and nature palettes', () => {
  it('exposes 5 distinct named nature palettes and preserves validTheme/resolveTheme contracts', () => {
    expect(PALETTES.map(p => p.id)).toEqual(['pine', 'coastal', 'cedar', 'slate', 'berry']);
    expect(validTheme('light')).toBe('light');
    expect(validTheme('dark')).toBe('dark');
    expect(validTheme('other')).toBe('system');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('validates palette ids safely with pine fallback and updates preference cleanly', () => {
    expect(validPalette('coastal')).toBe('coastal');
    expect(validPalette('cedar')).toBe('cedar');
    expect(validPalette('slate')).toBe('slate');
    expect(validPalette('berry')).toBe('berry');
    expect(validPalette('unknown-color')).toBe('pine');
    expect(typeof usePalette).toBe('function');

    setPalette('cedar');
    setPalette('pine');
  });
});
