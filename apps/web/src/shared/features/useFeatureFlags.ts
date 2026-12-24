import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { FeatureFlags, FeatureFlagsOverride, VeruneFeatureMode } from '@verune/contracts';
import { expensesApi } from '../api/expenses';

const DEFAULT_FLAGS: FeatureFlags = {
  fraudShield: true,
  auditHashChain: true,
  threeWayAdvanced: true,
  demoShowcase: true,
};

interface FeatureFlagsSnapshot {
  mode: VeruneFeatureMode;
  flags: FeatureFlags;
  loading: boolean;
}

const DEFAULT_SNAPSHOT: FeatureFlagsSnapshot = {
  mode: 'full',
  flags: DEFAULT_FLAGS,
  loading: false,
};

let snapshot: FeatureFlagsSnapshot = { mode: 'full', flags: DEFAULT_FLAGS, loading: true };
let inflight: Promise<void> | null = null;
let loadedOnce = false;
const listeners = new Set<() => void>();

function emit(next: FeatureFlagsSnapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return DEFAULT_SNAPSHOT;
}

export function resetFeatureFlagsStoreForTest(next?: Partial<FeatureFlagsSnapshot>) {
  inflight = null;
  loadedOnce = false;
  emit({
    mode: next?.mode ?? 'full',
    flags: next?.flags ? { ...DEFAULT_FLAGS, ...next.flags } : { ...DEFAULT_FLAGS },
    loading: next?.loading ?? true,
  });
}

async function fetchFeatureFlags(force = false): Promise<void> {
  if (inflight && !force) return inflight;
  const req = (async () => {
    try {
      const res = await expensesApi.getFeatures();
      emit({
        mode: res?.mode ?? snapshot.mode,
        flags: res?.flags && typeof res.flags === 'object' ? { ...DEFAULT_FLAGS, ...res.flags } : snapshot.flags,
        loading: false,
      });
    } catch {
      // Keep safe defaults if endpoint is unreachable (e.g., offline unit test).
      emit({ ...snapshot, loading: false });
    } finally {
      loadedOnce = true;
      inflight = null;
    }
  })();
  inflight = req;
  return req;
}

export function useFeatureFlags(enabled = true) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    await fetchFeatureFlags(true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || loadedOnce) return;
    void fetchFeatureFlags(false);
  }, [enabled]);

  const update = useCallback(async (overrides: FeatureFlagsOverride) => {
    const res = await expensesApi.updateFeatures(overrides);
    loadedOnce = true;
    emit({
      mode: res.mode,
      flags: { ...DEFAULT_FLAGS, ...res.flags },
      loading: false,
    });
    return res;
  }, []);

  return { mode: current.mode, flags: current.flags, loading: enabled ? current.loading : false, refresh, update };
}
