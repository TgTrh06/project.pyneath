import { describe, expect, it } from 'vitest';
import { resolveHashRoute } from '../app/routePaths';
import { parseChessSseFrame } from '../shared/api/clients/chess';
import { requestKeyStore, stableRequestKey } from '../shared/api/requestKey';
import { safeFrontendErrorRecord } from '../shared/logging/logger';
import { resolveTheme, validTheme } from '../shared/theme/theme';
import { localToIso } from '../shared/time';

describe('theme, routes, and chess SSE parser', () => {
  it('keeps a manual theme despite system preference and handles unknown storage', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme(validTheme('invalid'), true)).toBe('dark');
  });

  it('allows only local application routes and redacts sensitive tokens from logs', () => {
    const token = 'a'.repeat(64);
    expect(resolveHashRoute('#https://evil.example').view).toBe('today');
    expect(resolveHashRoute('#invite/' + token).view).toBe('today');
    const record = safeFrontendErrorRecord({ event: 'failure', area: 'api', path: '/chess/sessions/' + token + '/move' });
    expect(record.path).toBe('/chess/sessions/[redacted]/move');
    expect(JSON.stringify(record)).not.toContain(token);
  });

  it('parses SSE stage and token frames strictly against chessStreamEventSchema', () => {
    const stage = parseChessSseFrame(
      'event: stage\ndata: {"type":"stage","stage":"bkt_update","status":"completed","label":"BKT updated"}',
    );
    expect(stage).toEqual({
      type: 'stage',
      stage: 'bkt_update',
      status: 'completed',
      label: 'BKT updated',
    });

    const tokenEvent = parseChessSseFrame('data: {"type":"token","delta":"Hãy thử "}');
    expect(tokenEvent).toEqual({ type: 'token', delta: 'Hãy thử ' });
  });
});

describe('durable keys and timezone', () => {
  it('retains a key on retry but changes it for a different payload', () => {
    let n = 0;
    const keys = requestKeyStore(() => String(++n));
    expect(keys.for({ action: 'move', uci: 'e2e4' })).toBe('1');
    expect(keys.for({ action: 'move', uci: 'e2e4' })).toBe('1');
    expect(keys.for({ action: 'move', uci: 'd2d4' })).toBe('2');
    keys.clear();
    expect(keys.for({ action: 'move', uci: 'd2d4' })).toBe('3');
  });

  it('restores a serializable start key for the same payload', () => {
    let n = 0;
    const create = () => String(++n);
    const payload = { skillId: 'chess_knight_fork', language: 'vi' };
    const saved = stableRequestKey(null, payload, create);
    expect(stableRequestKey(JSON.parse(JSON.stringify(saved)), payload, create)).toEqual(saved);
    expect(stableRequestKey(saved, { ...payload, language: 'en' }, create)).toEqual({
      payload: JSON.stringify({ ...payload, language: 'en' }),
      key: '2',
    });
  });

  it('uses the profile timezone, not the browser timezone, and rejects a DST gap', () => {
    expect(localToIso('2026-09-16T09:00', 'Asia/Ho_Chi_Minh')).toBe('2026-09-16T02:00:00.000Z');
    expect(localToIso('2026-03-08T02:30', 'America/New_York')).toBeNull();
    expect(localToIso('invalid', 'UTC')).toBeNull();
  });
});
