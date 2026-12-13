import { describe, expect, it } from 'vitest';
import type { FocusSession } from '@pyneath/contracts';
import { resolveHashRoute } from '../app/routePaths';
import { canCheckOut, remainingSeconds, seedPayload, shouldAcceptSnapshot } from '../features/focus/controls-api';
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
    expect(resolveHashRoute('#https://evil.example').view).toBe('return');
    expect(resolveHashRoute('#invite/' + token).view).toBe('return');
    const record = safeFrontendErrorRecord({ event: 'failure', area: 'api', path: '/camp-invites/' + token + '/accept' });
    expect(record.path).toBe('/camp-invites/[redacted]/accept');
    expect(JSON.stringify(record)).not.toContain(token);
  });
});

describe('durable intent and time', () => {
  it('retains a key on retry but changes it for a different intention or new operation', () => {
    let n = 0;
    const keys = requestKeyStore(() => String(++n));
    expect(keys.for({ intention: 'Read', minutes: 10 })).toBe('1');
    expect(keys.for({ intention: 'Read', minutes: 10 })).toBe('1');
    expect(keys.for({ intention: 'Write', minutes: 10 })).toBe('2');
    keys.clear();
    expect(keys.for({ intention: 'Write', minutes: 10 })).toBe('3');
  });

  it('restores a serializable start key for the same payload and rotates it when the payload changes', () => {
    let n = 0;
    const create = () => String(++n);
    const payload = { intention: 'Read', durationMinutes: 10 };
    const saved = stableRequestKey(null, payload, create);
    expect(stableRequestKey(JSON.parse(JSON.stringify(saved)), payload, create)).toEqual(saved);
    expect(stableRequestKey(saved, { ...payload, durationMinutes: 25 }, create)).toEqual({
      payload: JSON.stringify({ ...payload, durationMinutes: 25 }),
      key: '2',
    });
  });

  it('uses the profile timezone, not the browser timezone, and rejects a DST gap', () => {
    expect(localToIso('2026-09-16T09:00', 'Asia/Ho_Chi_Minh')).toBe('2026-09-16T02:00:00.000Z');
    expect(localToIso('2026-03-08T02:30', 'America/New_York')).toBeNull();
    expect(localToIso('invalid', 'UTC')).toBeNull();
  });

  it('anchors remaining time to server time and never goes negative', () => {
    expect(remainingSeconds('2026-09-16T02:10:00Z', '2026-09-16T02:00:00Z', 123000)).toBe(477);
    expect(remainingSeconds('2026-09-16T02:10:00Z', '2026-09-16T02:00:00Z', 700000)).toBe(0);
  });

  it('distinguishes preserving, replacing and explicitly deleting a context handover seed', () => {
    expect(seedPayload('keep', 'new text')).toEqual({});
    expect(seedPayload('replace', ' next page ')).toEqual({ openSeed: 'next page' });
    expect(seedPayload('remove', '')).toEqual({ openSeed: null });
  });

  it('does not offer outcome editing after checkout or terminal state', () => {
    const session = { status: 'active', participants: [{ accountId: 'me', presence: 'active' }] } as FocusSession;
    expect(canCheckOut(session, 'me')).toBe(true);
    expect(canCheckOut({ ...session, status: 'completed' }, 'me')).toBe(false);
    expect(canCheckOut(session, 'other')).toBe(false);
    expect(canCheckOut({ ...session, participants: [{ ...session.participants[0], presence: 'checked_out' }] }, 'me')).toBe(false);
  });

  it('keeps snapshots ordered and never revives a terminal session', () => {
    const active = { id: 'session', status: 'active', serverNow: '2026-09-16T02:00:10.000Z' } as FocusSession;
    const stale = { ...active, serverNow: '2026-09-16T02:00:09.000Z' };
    const completed = { ...active, status: 'completed' as const, serverNow: '2026-09-16T02:00:11.000Z' };
    expect(shouldAcceptSnapshot(active, stale)).toBe(false);
    expect(shouldAcceptSnapshot(completed, active)).toBe(false);
    expect(shouldAcceptSnapshot(active, completed)).toBe(true);
    expect(shouldAcceptSnapshot(active, { ...active, serverNow: '2026-09-16T02:00:12.000Z' })).toBe(true);
  });
});
