import { useCallback, useEffect, useState } from 'react';
import type { FeatureFlags, FeatureFlagsOverride, VeruneFeatureMode } from '@verune/contracts';
import { expensesApi } from '../api/expenses';

const DEFAULT_FLAGS: FeatureFlags = {
  fraudShield: true,
  auditHashChain: true,
  threeWayAdvanced: true,
  demoShowcase: true,
};

export function useFeatureFlags(enabled = true) {
  const [mode, setMode] = useState<VeruneFeatureMode>('full');
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FLAGS);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await expensesApi.getFeatures();
      if (res?.mode) setMode(res.mode);
      if (res?.flags && typeof res.flags === 'object') setFlags({ ...DEFAULT_FLAGS, ...res.flags });
    } catch {
      // Keep safe defaults if endpoint is unreachable (e.g., offline unit test).
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const update = useCallback(async (overrides: FeatureFlagsOverride) => {
    const res = await expensesApi.updateFeatures(overrides);
    setMode(res.mode);
    setFlags(res.flags);
    return res;
  }, []);

  return { mode, flags, loading, refresh, update };
}
