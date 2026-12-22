import { expect, it } from 'vitest';
import type { ReconciliationBundleSummary } from '@pyneath/contracts';
import { fitWorkTabs, matchesWork, matchesSearch } from './workFilters';
it('keeps the selected tab first in priority while preserving display order', () => {
  expect(fitWorkTabs([80, 100, 90, 120], 220, 3)).toEqual([0, 3]);
  expect(fitWorkTabs([80, 100, 90, 120], 236, 3)).toEqual([1, 3]);
  expect(fitWorkTabs([80, 100, 90, 120], 60, 0)).toEqual([]);
  expect(fitWorkTabs([80, 100, 90, 120], 500, 0)).toEqual([0, 1, 2, 3]);
});
it('counts one bundle once in its main group and allows overlapping reason filters', () => {
  const bundle = { workGroup: 'needs_action', workReasons: ['ocr_review', 'discrepancy'], bundleCode: 'HS-123', invoiceNumber: '0000128' } as ReconciliationBundleSummary;
  for (const key of ['needs_action', 'ocr_review', 'discrepancy']) expect(matchesWork(bundle, key, 'admin')).toBe(true);
  expect(matchesWork(bundle, 'completed', 'admin')).toBe(false);
  expect(matchesSearch(bundle, '0000128')).toBe(true);
  expect(matchesSearch(bundle, 'unknown')).toBe(false);
});
