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
  onBundleLoaded,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  section?: string;
  bundleId?: string;
  initialBundleId?: string;
  onBundleLoaded?: (detail: ReconciliationBundleDetail) => void;
  onNavigate?: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const effectiveBundleId = bundleId ?? initialBundleId;
  const bundlesRes = useResource(() => listBundles());
  const resource = useResource(
    async () => effectiveBundleId ? (await getBundle(effectiveBundleId)).bundle : null,
    [effectiveBundleId],
  );
  const detail = resource.data?.id === effectiveBundleId ? resource.data : null;
  useEffect(() => {
    if (detail) onBundleLoaded?.(detail);
  }, [detail, onBundleLoaded]);
  const [resubmitParent, setResubmitParent] = useState<ReconciliationBundleSummary | null>(null);

  const navigate = (hash: string) => onNavigate?.(hash);
  const bundles = bundlesRes.data?.bundles ?? [];

  if (effectiveBundleId) {
    return (
      <VendorBundleDetailPage
        key={effectiveBundleId}
        detail={detail}
        loading={resource.loading || (!detail && !resource.error)}
        error={resource.error}
        onBack={() => navigate('vendor/bundles')}
        onResubmit={bundle => {
          setResubmitParent(bundle);
          navigate('vendor/upload');
        }}
        onRefresh={() => {
          bundlesRes.reload();
          void resource.reload();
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
      onClarifications={() => navigate('vendor/clarifications')}
      bundles={bundles}
      loading={bundlesRes.loading}
      error={bundlesRes.error}
      onReload={bundlesRes.reload}
      onSelectBundle={id => navigate(`vendor/bundles/${id}`)}
      onGoUpload={() => navigate('vendor/upload')}
    />
  );
}
