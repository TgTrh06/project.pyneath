import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('Pyneath B2B reconciliation routes', () => {
  it('opens landing at the root and supports its section links', () => {
    for (const hash of ['', '#', '#home', '#features', '#workflow', '#security-faq', '#landing-main']) {
      expect(resolveHashView(hash)).toBe('landing');
    }
  });

  it('supports login, register, demo, vendor, accountant, admin, settings, bundle deep links, and safe fallback', () => {
    for (const view of ['login', 'register', 'demo', 'vendor', 'accountant', 'admin', 'settings']) {
      expect(resolveHashView(`#${view}`)).toBe(view);
    }

    expect(resolveHashRoute('#accountant/f9194eb2-3b02-47da-97fe-9ac81a6095ca')).toEqual({
      view: 'accountant',
      id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
    });

    expect(resolveHashRoute('#vendor/e9194eb2-3b02-47da-97fe-9ac81a6095cb')).toEqual({
      view: 'vendor',
      id: 'e9194eb2-3b02-47da-97fe-9ac81a6095cb',
    });

    for (const unknown of ['#not-a-page', '#coach', '#today', '#guest']) {
      expect(resolveHashView(unknown)).toBe('accountant');
    }
  });
});
