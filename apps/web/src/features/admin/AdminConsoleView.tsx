import { useEffect, useState } from 'react';
import type { ReconciliationBundleDetail } from '@pyneath/contracts';
import { getBundle, listBundles } from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { AdminApprovalsPage } from './AdminApprovalsPage';
import { AdminAuditPage } from './AdminAuditPage';
import { AdminBundleDetailPage } from './AdminBundleDetailPage';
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
  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    if (!effectiveBundleId) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    void getBundle(effectiveBundleId)
      .then(res => {
        if (active) setDetail(res.bundle);
      })
      .catch(err => {
        if (active) {
          setDetail(null);
          setDetailError(err instanceof Error ? err.message : 'Không thể tải hồ sơ kiểm duyệt.');
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [effectiveBundleId]);

  const navigate = (hash: string) => onNavigate?.(hash);
  const bundles = bundlesRes.data?.bundles ?? [];

  if (effectiveBundleId) {
    return (
      <AdminBundleDetailPage
        detail={detail}
        loading={detailLoading}
        error={detailError}
        onBack={() => navigate('admin/approvals')}
        onUpdated={setDetail}
        onReloadList={bundlesRes.reload}
        onNotice={onNotice}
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
    return <AdminUsersPage onNotice={onNotice} />;
  }

  return (
    <AdminApprovalsPage
      organizationName={session.organizationName}
      bundles={bundles}
      loading={bundlesRes.loading}
      error={bundlesRes.error}
      onReload={bundlesRes.reload}
      onSelectBundle={id => navigate(`admin/bundles/${id}`)}
    />
  );
}
