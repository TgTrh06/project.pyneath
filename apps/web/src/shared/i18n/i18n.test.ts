import { afterEach, describe, expect, it } from 'vitest';
import { getLocale, setLocale } from './i18n';
import { formatCompactVnd, formatVnd, getRoleLabel } from '../lib/format';

describe('i18n locale store and bilingual currency/role formatting', () => {
  afterEach(() => {
    setLocale('vi');
  });

  it('defaults to vi, switches between vi and en, and formats compact VND strictly with ₫ symbol', () => {
    expect(getLocale()).toBe('vi');
    expect(formatCompactVnd(51_700_000)).toBe('51,7 tr ₫');
    expect(formatCompactVnd(1_250_000_000)).toBe('1,25 tỷ ₫');
    expect(formatCompactVnd(0)).toContain('₫');
    expect(formatCompactVnd(51_700_000)).not.toMatch(/tr đ|tỷ đ/);
    expect(getRoleLabel('admin')).toBe('Quản trị viên');

    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(formatCompactVnd(51_700_000)).toBe('51.7M ₫');
    expect(formatCompactVnd(1_250_000_000)).toBe('1.25B ₫');
    expect(formatVnd(13_200_000)).toBe('13,200,000 ₫');
    expect(getRoleLabel('admin')).toBe('Admin');
    expect(getRoleLabel('accountant')).toBe('Accountant');
    expect(getRoleLabel('vendor')).toBe('Vendor');
  });
});
