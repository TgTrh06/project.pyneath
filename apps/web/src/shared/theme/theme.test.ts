import { describe, expect, it } from 'vitest';
import { resolveTheme, setTheme, validTheme } from './theme';

describe('Square UI Mainline Light/Dark theme', () => {
  it('defaults to light and validates light, dark, and system modes cleanly', () => {
    expect(validTheme('light')).toBe('light');
    expect(validTheme('dark')).toBe('dark');
    expect(validTheme('system')).toBe('system');
    expect(validTheme('invalid')).toBe('light');

    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('persists theme changes safely without throwing outside browser', () => {
    expect(() => setTheme('dark')).not.toThrow();
    expect(() => setTheme('light')).not.toThrow();
    expect(() => setTheme('system')).not.toThrow();
  });
});
