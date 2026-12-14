import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearActiveFocusSession,
  computeActiveRemainingSeconds,
  getActiveFocusSession,
  setActiveFocusSession,
  useActiveFocusSession,
} from './activeSessionStore';

describe('activeSessionStore', () => {
  afterEach(() => {
    clearActiveFocusSession();
  });

  it('stores active focus session, calculates remaining seconds, and renders SSR snapshot safely', () => {
    const nowIso = new Date().toISOString();
    const startIso = new Date(Date.now() - 60_000).toISOString();
    const endIso = new Date(Date.now() + 24 * 60_000).toISOString();

    setActiveFocusSession({
      id: 'sess-1',
      intention: 'Hoàn thiện giao diện flagship',
      startedAt: startIso,
      endsAt: endIso,
      serverNow: nowIso,
      status: 'active',
    });

    const snap = getActiveFocusSession();
    expect(snap).not.toBeNull();
    expect(snap?.id).toBe('sess-1');
    expect(snap?.intention).toBe('Hoàn thiện giao diện flagship');
    expect(snap?.totalSeconds).toBe(1500);

    const remaining = computeActiveRemainingSeconds(snap, snap!.syncedAtMs + 5000);
    expect(remaining).toBeGreaterThanOrEqual(23 * 60 + 50);
    expect(remaining).toBeLessThanOrEqual(24 * 60);

    let capturedIntention = '';
    function Probe() {
      capturedIntention = useActiveFocusSession()?.intention ?? '';
      return null;
    }
    renderToStaticMarkup(createElement(Probe));
    expect(capturedIntention).toBe('Hoàn thiện giao diện flagship');
  });

  it('clears active session on terminal status or clearActiveFocusSession', () => {
    const nowIso = new Date().toISOString();
    const startIso = nowIso;
    const endIso = new Date(Date.now() + 10 * 60_000).toISOString();

    setActiveFocusSession({
      id: 'sess-2',
      intention: 'Đọc tài liệu',
      startedAt: startIso,
      endsAt: endIso,
      serverNow: nowIso,
      status: 'active',
    });
    expect(getActiveFocusSession()?.id).toBe('sess-2');

    // Mismatched id does not clear sess-2
    clearActiveFocusSession('other-id');
    expect(getActiveFocusSession()?.id).toBe('sess-2');

    // Terminal status clears matching session
    setActiveFocusSession({
      id: 'sess-2',
      intention: 'Đọc tài liệu',
      startedAt: startIso,
      endsAt: endIso,
      serverNow: nowIso,
      status: 'completed',
    });
    expect(getActiveFocusSession()).toBeNull();
  });
});
