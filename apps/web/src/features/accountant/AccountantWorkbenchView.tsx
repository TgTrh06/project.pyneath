import { useEffect, useState } from 'react';
import type { ReconciliationBundleDetail } from '@pyneath/contracts';
import { getPreferences } from '../../shared/api/clients/preferences';
import { getBundle, listBundles } from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { AccountantBundleDetailPage } from './AccountantBundleDetailPage';
import { AccountantClarificationsPage } from './AccountantClarificationsPage';
import { AccountantQueuePage } from './AccountantQueuePage';
import { AccountantReferencesPage } from './AccountantReferencesPage';

export function AccountantWorkbenchView({
  session,
  section = 'queue',
  bundleId,
  initialBundleId,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  section?: string;
  bundleId?: string;
  initialBundleId?: string;
  onNavigate?: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const effectiveBundleId = bundleId ?? initialBundleId;
  const bundlesRes = useResource(() => listBundles('all'));
  const prefsRes = useResource(() => getPreferences());

  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const confidenceThreshold = (prefsRes.data?.preferences.ocrConfidenceThreshold ?? 85) / 100;
  const bundles = bundlesRes.data?.bundles ?? [];

  const loadBundle = async (id: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await getBundle(id);
      setDetail(res.bundle);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Không thể tải chi tiết bộ chứng từ.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!effectiveBundleId) {
      setDetail(null);
      return;
    }
    void loadBundle(effectiveBundleId);
  }, [effectiveBundleId]);

  const navigate = (hash: string) => onNavigate?.(hash);

  if (effectiveBundleId) {
    return (
      <AccountantBundleDetailPage
        detail={detail}
        loading={detailLoading}
        error={detailError}
        confidenceThreshold={confidenceThreshold}
        onBack={() => navigate('accountant/queue')}
        onUpdated={next => {
          if (next === detail) {
            void loadBundle(effectiveBundleId);
          } else {
            setDetail(next);
          }
        }}
        onReloadList={bundlesRes.reload}
        onNotice={onNotice}
      />
    );
  }

  if (section === 'clarifications') {
    return (
      <AccountantClarificationsPage
        bundles={bundles}
        onSelectBundle={id => navigate(`accountant/bundles/${id}`)}
      />
    );
  }

  if (section === 'references') {
    return <AccountantReferencesPage />;
  }

  return (
    <AccountantQueuePage
      organizationName={session.organizationName}
      confidenceThreshold={confidenceThreshold}
      bundles={bundles}
      loading={bundlesRes.loading}
      error={bundlesRes.error}
      onReload={bundlesRes.reload}
      onSelectBundle={id => navigate(`accountant/bundles/${id}`)}
    />
  );
}
