import { QueueNavigator } from '../../shared/components/reconciliation/QueueNavigator';
import { useEffect, useState } from 'react';
import type { ReconciliationBundleDetail, ReconciliationBundleSummary } from '@pyneath/contracts';
import { getPreferences } from '../../shared/api/clients/preferences';
import { getBundle, listBundles } from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { InternalBundleUploadView } from '../../shared/components/reconciliation/InternalBundleUploadView';
import { AccountantBundleDetailPage } from './AccountantBundleDetailPage';
import { AccountantClarificationsPage } from './AccountantClarificationsPage';
import { AccountantQueuePage } from './AccountantQueuePage';
import { AccountantReferencesPage } from './AccountantReferencesPage';

export function AccountantWorkbenchView({
  session,
  section = 'queue',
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
  const bundlesRes = useResource(() => listBundles('all'));
  const prefsRes = useResource(() => getPreferences());

  const resource = useResource(
    async () => effectiveBundleId ? (await getBundle(effectiveBundleId)).bundle : null,
    [effectiveBundleId],
  );
  const detail = resource.data?.id === effectiveBundleId ? resource.data : null;
  useEffect(() => {
    if (detail) onBundleLoaded?.(detail);
  }, [detail, onBundleLoaded]);
  const [resubmitParent, setResubmitParent] = useState<ReconciliationBundleSummary | null>(null);

  const confidenceThreshold = (prefsRes.data?.preferences.ocrConfidenceThreshold ?? 85) / 100;
  const bundles = bundlesRes.data?.bundles ?? [];

  const contextKey = `p03:${session.organizationId}:${session.subject}:accountant`;
  const navigate = (hash: string) => {
    onNavigate?.(hash);
  };

  if (effectiveBundleId) {
    return (
      <>
      <QueueNavigator contextKey={contextKey} id={effectiveBundleId} onNavigate={id=>navigate(`accountant/bundles/${id}`)}/>
      <AccountantBundleDetailPage
        key={effectiveBundleId}
        detail={detail}
        loading={resource.loading || (!detail && !resource.error)}
        error={resource.error}
        confidenceThreshold={confidenceThreshold}
        onBack={() => {void bundlesRes.reload(); navigate('accountant/queue');}}
        onResubmit={bundle => {
          setResubmitParent(bundle);
          navigate('accountant/upload');
        }}
        onReloadDetail={() => void resource.reload()}
        onUpdated={resource.setData}
        onReloadList={bundlesRes.reload}
        onNotice={onNotice}
      />
      </>
    );
  }

  if (section === 'upload') {
    return (
      <InternalBundleUploadView
        roleLabel="Kế toán (Maker)"
        resubmitParent={resubmitParent}
        onClearResubmit={() => setResubmitParent(null)}
        onBundleCreated={() => bundlesRes.reload()}
        onUploaded={id => {
          bundlesRes.reload();
          navigate(`accountant/bundles/${id}`);
        }}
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
      contextKey={contextKey}
      organizationName={session.organizationName}
      confidenceThreshold={confidenceThreshold}
      bundles={bundles}
      loading={bundlesRes.loading}
      error={bundlesRes.error}
      onReload={bundlesRes.reload}
      onSelectBundle={id => navigate(`accountant/bundles/${id}`)}
      onGoUpload={() => navigate('accountant/upload')}
    />
  );
}
