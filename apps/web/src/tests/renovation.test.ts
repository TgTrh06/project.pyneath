import { describe, expect, it } from 'vitest';
import { resolveHashRoute } from '../app/routePaths';
import { parseSocraticSseFrame } from '../shared/api/clients/socratic';
import { requestKeyStore, stableRequestKey } from '../shared/api/requestKey';
import { safeFrontendErrorRecord } from '../shared/logging/logger';
import { resolveTheme, validTheme } from '../shared/theme/theme';
import { localToIso } from '../shared/time';

describe('theme, routes, and SSE parser', () => {
  it('keeps a manual theme despite system preference and handles unknown storage', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme(validTheme('invalid'), true)).toBe('dark');
  });

  it('allows only local application routes and redacts sensitive tokens from logs', () => {
    const token = 'a'.repeat(64);
    expect(resolveHashRoute('#https://evil.example').view).toBe('studio');
    expect(resolveHashRoute('#invite/' + token).view).toBe('studio');
    const record = safeFrontendErrorRecord({ event: 'failure', area: 'api', path: '/socratic/sessions/' + token + '/turns' });
    expect(record.path).toBe('/socratic/sessions/[redacted]/turns');
    expect(JSON.stringify(record)).not.toContain(token);
  });

  it('parses SSE stage and token frames strictly against socraticStreamEventSchema', () => {
    const stage = parseSocraticSseFrame(
      'event: stage\ndata: {"type":"stage","stage":"bkt_update","status":"completed","label":"BKT updated"}',
    );
    expect(stage).toEqual({
      type: 'stage',
      stage: 'bkt_update',
      status: 'completed',
      label: 'BKT updated',
    });

    const tokenEvent = parseSocraticSseFrame('data: {"type":"token","delta":"Hãy thử "}');
    expect(tokenEvent).toEqual({ type: 'token', delta: 'Hãy thử ' });
  });
});

describe('durable keys and timezone', () => {
  it('retains a key on retry but changes it for a different payload', () => {
    let n = 0;
    const keys = requestKeyStore(() => String(++n));
    expect(keys.for({ action: 'turn', message: 'step 1' })).toBe('1');
    expect(keys.for({ action: 'turn', message: 'step 1' })).toBe('1');
    expect(keys.for({ action: 'turn', message: 'step 2' })).toBe('2');
    keys.clear();
    expect(keys.for({ action: 'turn', message: 'step 2' })).toBe('3');
  });

  it('restores a serializable start key for the same payload', () => {
    let n = 0;
    const create = () => String(++n);
    const payload = { conceptId: 'calc_chain_rule', language: 'vi' };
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
