import { QueueNavigator } from '../../shared/components/reconciliation/QueueNavigator';
import { AccountantReferencesPage } from '../accountant/public-api';
import { useEffect, useState } from 'react';
import type { ReconciliationBundleDetail, ReconciliationBundleSummary } from '@pyneath/contracts';
import { getPreferences } from '../../shared/api/clients/preferences';
import { getBundle, listBundles } from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { InternalBundleUploadView } from '../../shared/components/reconciliation/InternalBundleUploadView';
import { AdminApprovalsPage } from './AdminApprovalsPage';
import { AdminAuditPage } from './AdminAuditPage';
import { AdminBundleDetailPage } from './AdminBundleDetailPage';
import { AdminClarificationsPage } from './AdminClarificationsPage';
import { AdminMasterDataPage } from './AdminMasterDataPage';
import { AdminMetricsPage } from './AdminMetricsPage';
import { AdminUsersPage } from './AdminUsersPage';

export function AdminConsoleView({
  session,
  section = 'approvals',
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

  const contextKey = `p03:${session.organizationId}:${session.subject}:admin`;
  const navigate = (hash: string) => {
    onNavigate?.(hash);
  };
  const bundles = bundlesRes.data?.bundles ?? [];

  if (effectiveBundleId) {
    return (
      <>
      <QueueNavigator contextKey={contextKey} id={effectiveBundleId} onNavigate={id=>navigate(`admin/bundles/${id}`)}/>
      <AdminBundleDetailPage
        currentUserId={session.subject}
        key={effectiveBundleId}
        detail={detail}
        loading={resource.loading || (!detail && !resource.error)}
        error={resource.error}
        confidenceThreshold={confidenceThreshold}
        onBack={() => {void bundlesRes.reload(); navigate('admin/approvals');}}
        onResubmit={bundle => {
          setResubmitParent(bundle);
          navigate('admin/upload');
        }}
        onReloadDetail={() => void resource.reload()}
        onUpdated={resource.setData}
        onReloadList={bundlesRes.reload}
        onNotice={onNotice}
      />
      </>
    );
  }

  if (section === 'references') return <AccountantReferencesPage />;

  if (section === 'upload') {
    return (
      <InternalBundleUploadView
        roleLabel="Quản trị viên (Toàn quyền)"
        resubmitParent={resubmitParent}
        onClearResubmit={() => setResubmitParent(null)}
        onBundleCreated={() => bundlesRes.reload()}
        onUploaded={id => {
          bundlesRes.reload();
          navigate(`admin/bundles/${id}`);
        }}
        onNotice={onNotice}
      />
    );
  }

  if (section === 'clarifications') {
    return (
      <AdminClarificationsPage
        bundles={bundles}
        onSelectBundle={id => navigate(`admin/bundles/${id}`)}
      />
    );
  }

  if (section === 'metrics') {
    return <AdminMetricsPage />;
  }

  if (section === 'audit') {
    return <AdminAuditPage onNotice={onNotice} />;
  }

  if (section === 'master-data') {
    return <AdminMasterDataPage onNotice={onNotice} />;
  }

  if (section === 'users') {
    return <AdminUsersPage currentUserId={session.subject} onNotice={onNotice} />;
  }

  return (
    <AdminApprovalsPage
      contextKey={contextKey}
      organizationName={session.organizationName}
      bundles={bundles}
      loading={bundlesRes.loading}
      error={bundlesRes.error}
      onReload={bundlesRes.reload}
      onSelectBundle={id => navigate(`admin/bundles/${id}`)}
      onGoUpload={() => navigate('admin/upload')}
    />
  );
}
