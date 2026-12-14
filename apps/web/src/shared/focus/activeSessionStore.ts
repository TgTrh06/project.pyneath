import { useSyncExternalStore } from 'react';

export interface ActiveFocusSnapshot {
  id: string;
  intention: string;
  startedAt: string;
  endsAt: string;
  serverNow: string;
  syncedAtMs: number;
  totalSeconds: number;
}

const STORAGE_KEY = 'pyneath:active-focus-session';

let currentSnapshot: ActiveFocusSnapshot | null = loadInitialSnapshot();
const listeners = new Set<() => void>();

function loadInitialSnapshot(): ActiveFocusSnapshot | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveFocusSnapshot> | null;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.endsAt !== 'string' ||
      typeof parsed.serverNow !== 'string'
    ) {
      return null;
    }
    const snapshot: ActiveFocusSnapshot = {
      id: parsed.id,
      intention: typeof parsed.intention === 'string' && parsed.intention.trim() ? parsed.intention : 'Phiên tập trung sâu',
      startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : parsed.serverNow,
      endsAt: parsed.endsAt,
      serverNow: parsed.serverNow,
      syncedAtMs: typeof parsed.syncedAtMs === 'number' ? parsed.syncedAtMs : Date.now(),
      totalSeconds: typeof parsed.totalSeconds === 'number' && parsed.totalSeconds > 0 ? parsed.totalSeconds : 1500,
    };
    if (computeActiveRemainingSeconds(snapshot, Date.now()) <= 0) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return snapshot;
  } catch {
    return null;
  }
}

function persistSnapshot(value: ActiveFocusSnapshot | null) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (!value) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Optional storage
  }
}

function notifyListeners() {
  listeners.forEach(listener => listener());
}

export function computeActiveRemainingSeconds(snapshot: ActiveFocusSnapshot | null, nowMs = Date.now()): number {
  if (!snapshot) return 0;
  const endsMs = Date.parse(snapshot.endsAt);
  const serverMs = Date.parse(snapshot.serverNow);
  if (!Number.isFinite(endsMs) || !Number.isFinite(serverMs)) return 0;
  const elapsedSinceSync = Math.max(0, nowMs - snapshot.syncedAtMs);
  return Math.max(0, Math.ceil((endsMs - serverMs - elapsedSinceSync) / 1000));
}

export function setActiveFocusSession(input: {
  id: string;
  intention?: string | null;
  startedAt: string;
  endsAt: string;
  serverNow: string;
  status?: string;
}) {
  if (input.status && input.status !== 'active') {
    clearActiveFocusSession(input.id);
    return;
  }
  const startedMs = Date.parse(input.startedAt);
  const endsMs = Date.parse(input.endsAt);
  const totalSeconds =
    Number.isFinite(startedMs) && Number.isFinite(endsMs) && endsMs > startedMs
      ? Math.max(60, Math.round((endsMs - startedMs) / 1000))
      : 1500;
  const next: ActiveFocusSnapshot = {
    id: input.id,
    intention: input.intention?.trim() || 'Phiên tập trung sâu',
    startedAt: input.startedAt,
    endsAt: input.endsAt,
    serverNow: input.serverNow,
    syncedAtMs: Date.now(),
    totalSeconds,
  };
  if (computeActiveRemainingSeconds(next, Date.now()) <= 0) {
    clearActiveFocusSession(input.id);
    return;
  }
  currentSnapshot = next;
  persistSnapshot(next);
  notifyListeners();
}

export function clearActiveFocusSession(matchId?: string) {
  if (matchId && currentSnapshot && currentSnapshot.id !== matchId) return;
  if (currentSnapshot === null) return;
  currentSnapshot = null;
  persistSnapshot(null);
  notifyListeners();
}

export function getActiveFocusSession(): ActiveFocusSnapshot | null {
  return currentSnapshot;
}

export function useActiveFocusSession(): ActiveFocusSnapshot | null {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => currentSnapshot,
    () => currentSnapshot,
  );
}
