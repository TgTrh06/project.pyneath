import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('routePaths single-enterprise routing', () => {
  it('resolves public, auth, demo, expanded staff/vendor modules, and settings routes', () => {
    expect(resolveHashView('')).toBe('login');
    expect(resolveHashView('#login')).toBe('login');
    expect(resolveHashView('#demo')).toBe('demo');
    expect(resolveHashView('#overview')).toBe('overview');
    expect(resolveHashView('#vendor-home')).toBe('overview');
    expect(resolveHashView('#expenses')).toBe('expenses');
    expect(resolveHashView('#review-queue')).toBe('review-queue');
    expect(resolveHashView('#fraud-center')).toBe('fraud-center');
    expect(resolveHashView('#reports')).toBe('reports');
    expect(resolveHashView('#vendor-submit')).toBe('vendor-submit');
    expect(resolveHashView('#vendor-statements')).toBe('vendor-statements');
    expect(resolveHashView('#notifications')).toBe('notifications');
    expect(resolveHashView('#guide')).toBe('guide');
    expect(resolveHashView('#vendors')).toBe('vendors');
    expect(resolveHashView('#audit')).toBe('audit');
    expect(resolveHashView('#users')).toBe('users');
    expect(resolveHashView('#settings')).toBe('settings');
  });

  it('resolves detail routes, watchlist tab, and rejects unknown/malformed paths to login', () => {
    expect(resolveHashRoute('#expenses/exp-1234')).toEqual({ view: 'expenses', id: 'exp-1234' });
    expect(resolveHashRoute('#expenses?new=1')).toEqual({ view: 'expenses', section: 'new' });
    expect(resolveHashRoute('#expenses?status=mismatch')).toEqual({ view: 'expenses', section: 'status:mismatch' });
    expect(resolveHashRoute('#vendors/watchlist')).toEqual({ view: 'vendors', section: 'watchlist' });
    expect(resolveHashRoute('#settings/security')).toEqual({ view: 'settings', section: 'security' });
    expect(resolveHashRoute('#settings/account')).toEqual({ view: 'settings', section: 'account' });
    expect(resolveHashRoute('#settings/workspace')).toEqual({ view: 'settings', section: 'workspace' });
    expect(resolveHashRoute('#register')).toEqual({ view: 'login' });
    expect(resolveHashRoute('#expenses/exp-1234/extra')).toEqual({ view: 'login' });
  });
});
