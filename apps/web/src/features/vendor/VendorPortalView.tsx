import { useEffect, useState } from 'react';
import type { ReconciliationBundleDetail, ReconciliationBundleSummary } from '@pyneath/contracts';
import { getBundle, listBundles } from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { VendorBundleDetailPage } from './VendorBundleDetailPage';
import { VendorBundlesPage } from './VendorBundlesPage';
import { VendorClarificationsPage } from './VendorClarificationsPage';
import { VendorUploadPage } from './VendorUploadPage';

export function VendorPortalView({
  section = 'bundles',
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
  const bundlesRes = useResource(() => listBundles());
  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [resubmitParent, setResubmitParent] = useState<ReconciliationBundleSummary | null>(null);

  const loadDetail = async (id: string) => {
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
    void loadDetail(effectiveBundleId);
  }, [effectiveBundleId]);

  const navigate = (hash: string) => onNavigate?.(hash);
  const bundles = bundlesRes.data?.bundles ?? [];

  if (effectiveBundleId) {
    return (
      <VendorBundleDetailPage
        detail={detail}
        loading={detailLoading}
        error={detailError}
        onBack={() => navigate('vendor/bundles')}
        onResubmit={bundle => {
          setResubmitParent(bundle);
          navigate('vendor/upload');
        }}
        onRefresh={() => {
          bundlesRes.reload();
          void loadDetail(effectiveBundleId);
        }}
        onNotice={onNotice}
      />
    );
  }

  if (section === 'upload') {
    return (
      <VendorUploadPage
        resubmitParent={resubmitParent}
        onClearResubmit={() => setResubmitParent(null)}
        onBundleCreated={() => bundlesRes.reload()}
        onUploaded={id => {
          bundlesRes.reload();
          navigate(`vendor/bundles/${id}`);
        }}
        onNotice={onNotice}
      />
    );
  }

  if (section === 'clarifications') {
    return (
      <VendorClarificationsPage
        bundles={bundles}
        onSelectBundle={id => navigate(`vendor/bundles/${id}`)}
      />
    );
  }

  return (
    <VendorBundlesPage
      bundles={bundles}
      loading={bundlesRes.loading}
      error={bundlesRes.error}
      onReload={bundlesRes.reload}
      onSelectBundle={id => navigate(`vendor/bundles/${id}`)}
      onGoUpload={() => navigate('vendor/upload')}
    />
  );
}
