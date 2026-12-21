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
  const prefsRes = useResource(() => getPreferences());
  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [resubmitParent, setResubmitParent] = useState<ReconciliationBundleSummary | null>(null);

  const confidenceThreshold = (prefsRes.data?.preferences.ocrConfidenceThreshold ?? 85) / 100;

  const loadDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await getBundle(id);
      setDetail(res.bundle);
    } catch (err) {
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'Không thể tải hồ sơ kiểm duyệt.');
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
      <AdminBundleDetailPage
        detail={detail}
        loading={detailLoading}
        error={detailError}
        confidenceThreshold={confidenceThreshold}
        onBack={() => navigate('admin/approvals')}
        onResubmit={bundle => {
          setResubmitParent(bundle);
          navigate('admin/upload');
        }}
        onReloadDetail={() => void loadDetail(effectiveBundleId)}
        onUpdated={setDetail}
        onReloadList={bundlesRes.reload}
        onNotice={onNotice}
      />
    );
  }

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
