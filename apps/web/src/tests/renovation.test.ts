import { describe, expect, it } from 'vitest';
import { resolveHashRoute } from '../app/routePaths';
import { requestKeyStore, stableRequestKey } from '../shared/api/requestKey';
import { safeFrontendErrorRecord } from '../shared/logging/logger';
import { resolveTheme, validTheme } from '../shared/theme/theme';
import { localToIso } from '../shared/time';

describe('theme and private navigation', () => {
  it('keeps a manual theme despite system preference and handles unknown storage', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme(validTheme('invalid'), true)).toBe('dark');
  });

  it('allows only local application routes and redacts sensitive tokens from logs', () => {
    const token = 'a'.repeat(64);
    expect(resolveHashRoute('#https://evil.example').view).toBe('lobby');
    expect(resolveHashRoute('#invite/' + token).view).toBe('lobby');
    const record = safeFrontendErrorRecord({ event: 'failure', area: 'api', path: '/camp-invites/' + token + '/accept' });
    expect(record.path).toBe('/camp-invites/[redacted]/accept');
    expect(JSON.stringify(record)).not.toContain(token);
  });
});

describe('durable keys and timezone', () => {
  it('retains a key on retry but changes it for a different payload', () => {
    let n = 0;
    const keys = requestKeyStore(() => String(++n));
    expect(keys.for({ action: 'vote', target: 's1' })).toBe('1');
    expect(keys.for({ action: 'vote', target: 's1' })).toBe('1');
    expect(keys.for({ action: 'vote', target: 's2' })).toBe('2');
    keys.clear();
    expect(keys.for({ action: 'vote', target: 's2' })).toBe('3');
  });

  it('restores a serializable start key for the same payload', () => {
    let n = 0;
    const create = () => String(++n);
    const payload = { title: 'Room A', maxPlayers: 6 };
    const saved = stableRequestKey(null, payload, create);
    expect(stableRequestKey(JSON.parse(JSON.stringify(saved)), payload, create)).toEqual(saved);
    expect(stableRequestKey(saved, { ...payload, maxPlayers: 7 }, create)).toEqual({
      payload: JSON.stringify({ ...payload, maxPlayers: 7 }),
      key: '2',
    });
  });

  it('uses the profile timezone, not the browser timezone, and rejects a DST gap', () => {
    expect(localToIso('2026-09-16T09:00', 'Asia/Ho_Chi_Minh')).toBe('2026-09-16T02:00:00.000Z');
    expect(localToIso('2026-03-08T02:30', 'America/New_York')).toBeNull();
    expect(localToIso('invalid', 'UTC')).toBeNull();
  });
});
