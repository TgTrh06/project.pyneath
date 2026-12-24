import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('routePaths single-enterprise routing', () => {
  it('resolves public, auth, demo, and settings routes', () => {
    expect(resolveHashView('')).toBe('login');
    expect(resolveHashView('#login')).toBe('login');
    expect(resolveHashView('#demo')).toBe('demo');
    expect(resolveHashView('#overview')).toBe('overview');
    expect(resolveHashView('#expenses')).toBe('expenses');
    expect(resolveHashView('#vendors')).toBe('vendors');
    expect(resolveHashView('#audit')).toBe('audit');
    expect(resolveHashView('#users')).toBe('users');
    expect(resolveHashView('#settings')).toBe('settings');
  });

  it('resolves detail routes, watchlist tab, and rejects unknown/malformed paths to login', () => {
    expect(resolveHashRoute('#expenses/exp-1234')).toEqual({ view: 'expenses', id: 'exp-1234' });
    expect(resolveHashRoute('#vendors/watchlist')).toEqual({ view: 'vendors', section: 'watchlist' });
    expect(resolveHashRoute('#settings/security')).toEqual({ view: 'settings', section: 'security' });
    expect(resolveHashRoute('#register')).toEqual({ view: 'login' });
    expect(resolveHashRoute('#expenses/exp-1234/extra')).toEqual({ view: 'login' });
  });
});
