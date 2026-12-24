import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('routePaths multi-page reconciliation routing', () => {
  it('resolves public, auth, demo, and settings routes', () => {
    expect(resolveHashView('')).toBe('landing');
    expect(resolveHashView('#home')).toBe('landing');
    expect(resolveHashView('#login')).toBe('login');
    expect(resolveHashView('#register')).toBe('register');
    expect(resolveHashView('#demo')).toBe('demo');
    expect(resolveHashView('#settings')).toBe('settings');
  });

  it('keeps legacy detail hashes and rejects malformed nested paths', () => {
    for (const role of ['vendor', 'accountant', 'admin']) {
      expect(resolveHashRoute('#' + role + '/demo-123')).toEqual(resolveHashRoute('#' + role + '/bundles/demo-123'));
      expect(resolveHashRoute('#' + role + '/bundles/demo-123/extra')).toEqual({ view: 'login' });
    }
  });

  it('resolves nested role sections and bundle detail routes', () => {
    expect(resolveHashRoute('#vendor')).toEqual({ view: 'vendor', section: 'bundles' });
    expect(resolveHashRoute('#vendor/upload')).toEqual({ view: 'vendor', section: 'upload' });
    expect(resolveHashRoute('#vendor/clarifications')).toEqual({ view: 'vendor', section: 'clarifications' });
    expect(resolveHashRoute('#vendor/bundles/abc12345')).toEqual({ view: 'vendor', section: 'bundles', id: 'abc12345' });

    expect(resolveHashRoute('#accountant')).toEqual({ view: 'accountant', section: 'queue' });
    expect(resolveHashRoute('#accountant/upload')).toEqual({ view: 'accountant', section: 'upload' });
    expect(resolveHashRoute('#accountant/references')).toEqual({ view: 'accountant', section: 'references' });
    expect(resolveHashRoute('#accountant/bundles/b-9988')).toEqual({ view: 'accountant', section: 'queue', id: 'b-9988' });

    expect(resolveHashRoute('#admin')).toEqual({ view: 'admin', section: 'approvals' });
    expect(resolveHashRoute('#admin/upload')).toEqual({ view: 'admin', section: 'upload' });
    expect(resolveHashRoute('#admin/clarifications')).toEqual({ view: 'admin', section: 'clarifications' });
    expect(resolveHashRoute('#admin/metrics')).toEqual({ view: 'admin', section: 'metrics' });
    expect(resolveHashRoute('#admin/audit')).toEqual({ view: 'admin', section: 'audit' });
    expect(resolveHashRoute('#admin/master-data')).toEqual({ view: 'admin', section: 'master-data' });
    expect(resolveHashRoute('#admin/users')).toEqual({ view: 'admin', section: 'users' });
    expect(resolveHashRoute('#admin/bundles/xyz777')).toEqual({ view: 'admin', section: 'approvals', id: 'xyz777' });
    expect(resolveHashRoute('#expenses')).toEqual({ view: 'expenses' });
    expect(resolveHashRoute('#expenses/exp-1234')).toEqual({ view: 'expenses', id: 'exp-1234' });
    expect(resolveHashRoute('#vendor/expenses')).toEqual({ view: 'vendor', section: 'expenses' });
    expect(resolveHashRoute('#vendor/expenses/exp-1234')).toEqual({ view: 'vendor', section: 'expenses', id: 'exp-1234' });
  });
});
