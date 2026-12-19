import { useEffect, useState, type FormEventHandler } from 'react';
import type { AccountRole, ReconciliationBundleDetail } from '@pyneath/contracts';
import {
  createAdminUser,
  listAdminUsers,
  updateAdminUserStatus,
} from '../../shared/api/clients/identity';
import {
  getBundle,
  listBundles,
  listVendors,
  submitCheckerDecision,
} from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import {
  BUNDLE_STATUS_META,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  RISK_LEVEL_META,
  ROLE_LABELS,
  USER_STATUS_LABELS,
} from '../../shared/lib/format';
import { AdminAuditTrailTab, AdminMetricsTab } from './AdminAuditMetricsTab';
import { AdminMasterDataTab } from './AdminMasterDataTab';

type AdminTab = 'checker' | 'master' | 'users' | 'audit' | 'metrics';

export function AdminConsoleView({
  session,
  initialBundleId,
  onNotice,
}: {
  session: AuthSession;
  initialBundleId?: string;
  onNotice: (text: string) => void;
}) {
  const [tab, setTab] = useState<AdminTab>('checker');

  // Checker state
  const bundlesRes = useResource(() => listBundles());
  const [selectedId, setSelectedId] = useState<string | null>(initialBundleId ?? null);
  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [decisionModal, setDecisionModal] = useState<'reject' | 'override' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  // Users state
  const usersRes = useResource(listAdminUsers);
  const vendorsRes = useResource(listVendors);
  const [userEmail, setUserEmail] = useState('');
  const [userFullName, setUserFullName] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<AccountRole>('accountant');
  const [userVendorId, setUserVendorId] = useState('');
  const [userError, setUserError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  const bundles = bundlesRes.data?.bundles ?? [];

  useEffect(() => {
    if (!selectedId && bundles.length > 0) {
      const preferred = bundles.find(b => b.status === 'proposed_approval') ?? bundles[0];
      setSelectedId(preferred.id);
    }
  }, [bundles, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    void getBundle(selectedId)
      .then(res => {
        if (active) setDetail(res.bundle);
      })
      .catch(() => {
        if (active) setDetail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const executeDecision = async (decision: 'approve' | 'reject' | 'override', reason: string) => {
    if (!detail || deciding) return;
    if (decision !== 'approve' && reason.trim().length < 5) {
      setDecisionError('Bắt buộc nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setDeciding(true);
    setDecisionError('');
    try {
      const res = await submitCheckerDecision(detail.id, { decision, reason: reason.trim() });
      setDetail(res.bundle);
      setDecisionModal(null);
      setDecisionReason('');
      bundlesRes.reload();
      onNotice(
        decision === 'approve'
          ? 'Checker đã phê duyệt bộ chứng từ.'
          : decision === 'reject'
            ? 'Checker đã từ chối bộ chứng từ.'
            : 'Checker đã phê duyệt ngoại lệ (Override).',
      );
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Không thể ghi nhận quyết định Checker.');
    } finally {
      setDeciding(false);
    }
  };

  const handleCreateUser: FormEventHandler<HTMLFormElement> = async e => {
    e.preventDefault();
    if (creatingUser) return;
    setCreatingUser(true);
    setUserError('');
    try {
      await createAdminUser({
        email: userEmail.trim(),
        fullName: userFullName.trim(),
        password: userPassword,
        role: userRole,
        vendorId: userRole === 'vendor' ? userVendorId || null : null,
      });
      setUserEmail('');
      setUserFullName('');
      setUserPassword('');
      usersRes.reload();
      onNotice('Đã tạo tài khoản nhân sự mới.');
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    } finally {
      setCreatingUser(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="admin-heading">
      <WorkspaceHeader
        icon="shield"
        title="Bảng Kiểm duyệt & Quản trị (Checker)"
        headingId="admin-heading"
        badge={<Badge variant="secondary">{session.organizationName}</Badge>}
        guide={{
          summary: 'Thực hiện phê duyệt cuối cùng (Checker), quản trị dữ liệu chuẩn PO/GRN/Ngân hàng/Watchlist, phân quyền và kiểm chứng chuỗi băm SHA-256.',
          steps: [
            'Mục Kiểm duyệt: chọn hồ sơ Maker đã đề xuất để Phê duyệt, Từ chối hoặc Duyệt ngoại lệ (bắt buộc nhập lý do >= 5 ký tự).',
            'Mục Dữ liệu chuẩn: khai báo Nhà cung cấp, STK xác thực, MST Watchlist, Dung sai, PO & GRN.',
            'Mục Chuỗi băm: chạy Kiểm tra toàn vẹn chuỗi và xuất CSV/JSON.',
          ],
        }}
      />

      <div className="mx-auto grid w-full max-w-[1440px] gap-4 px-3 py-4 sm:px-6">
        {/* Sub-navigation Tabs */}
        <nav
          aria-label="Phân hệ Quản trị"
          className="flex flex-wrap gap-1.5 rounded-[2px] border border-border bg-muted/40 p-1"
        >
          {[
            { id: 'checker' as const, label: 'Kiểm duyệt (Checker)', icon: 'fileCheck' as const },
            { id: 'master' as const, label: 'Dữ liệu chuẩn', icon: 'layers' as const },
            { id: 'users' as const, label: 'Nhân sự & Phân quyền', icon: 'users' as const },
            { id: 'audit' as const, label: 'Chuỗi băm SHA-256', icon: 'lock' as const },
            { id: 'metrics' as const, label: 'Chỉ số & Pipeline', icon: 'dashboard' as const },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              data-testid={`admin-tab-${item.id}`}
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] px-3 text-xs font-semibold transition-colors',
                tab === item.id
                  ? 'border border-primary/40 bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <StaticIcon name={item.icon} size={13} className={tab === item.id ? 'text-primary' : ''} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Tab 1: Checker Approval Queue */}
        {tab === 'checker' && (
          <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Danh sách hồ sơ ({bundles.length})</CardTitle>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Làm mới hàng đợi kiểm duyệt"
                    title="Làm mới hàng đợi kiểm duyệt"
                    className="h-7 px-2"
                    onClick={bundlesRes.reload}
                  >
                    <StaticIcon name="refresh" size={12} />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid max-h-[640px] gap-2 overflow-y-auto">
                <ErrorMessage message={bundlesRes.error} retry={bundlesRes.reload} />
                {bundles.map(b => (
                  <button
                    key={b.id}
                    type="button"
                    data-testid={`admin-bundle-${b.id}`}
                    onClick={() => setSelectedId(b.id)}
                    className={cn(
                      'grid cursor-pointer gap-1 rounded-[2px] border p-2.5 text-left transition-colors',
                      selectedId === b.id
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-background hover:bg-muted/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-xs font-semibold">{b.bundleCode} · v{b.version}</span>
                      <Badge variant={BUNDLE_STATUS_META[b.status].variant} dot>
                        {BUNDLE_STATUS_META[b.status].label}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>HĐ: {b.invoiceNumber ?? '—'}</span>
                      <span>{RISK_LEVEL_META[b.riskLevel].label}</span>
                    </div>
                  </button>
                ))}
              </CardContent>
            </Card>

            <div className="grid content-start gap-4 min-w-0">
              {!detail ? (
                <Card>
                  <CardContent className="p-8 text-center text-xs text-muted-foreground">
                    Chọn một hồ sơ để kiểm tra và ra quyết định Checker.
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="grid gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="font-mono text-sm">{detail.bundleCode} (v{detail.version})</strong>
                          <Badge variant={BUNDLE_STATUS_META[detail.status].variant} dot>
                            {BUNDLE_STATUS_META[detail.status].label}
                          </Badge>
                          <Badge variant={RISK_LEVEL_META[detail.riskLevel].variant}>
                            {RISK_LEVEL_META[detail.riskLevel].label}
                          </Badge>
                          <Badge variant="outline">Sửa OCR: {formatPct(detail.fieldCorrectionRate)}</Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          Tổng HĐ: {formatVnd(detail.matchResult?.threeWaySummary.invoiceTotalVnd)} · PO: {formatVnd(detail.matchResult?.threeWaySummary.poTotalVnd)}
                          {detail.decisionReason ? ` · Lý do: ${detail.decisionReason}` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={deciding}
                          data-testid="checker-approve-btn"
                          onClick={() => void executeDecision('approve', '')}
                        >
                          <StaticIcon name="check" size={13} className="mr-1" />
                          <span>Phê duyệt</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={deciding}
                          data-testid="checker-override-btn"
                          onClick={() => {
                            setDecisionError('');
                            setDecisionReason('');
                            setDecisionModal('override');
                          }}
                        >
                          Ghi đè ngoại lệ
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={deciding}
                          data-testid="checker-reject-btn"
                          onClick={() => {
                            setDecisionError('');
                            setDecisionReason('');
                            setDecisionModal('reject');
                          }}
                        >
                          Từ chối
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  <ErrorMessage message={decisionError} />

                  <Card>
                    <CardContent className="p-4">
                      <XmlPdfPreviewer documents={detail.documents} />
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Master Data */}
        {tab === 'master' && <AdminMasterDataTab onNotice={onNotice} />}

        {/* Tab 3: Users & RBAC */}
        {tab === 'users' && (
          <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Tạo tài khoản nhân sự / NCC</CardTitle>
                <CardDescription>Phân quyền Admin (Checker), Accountant (Maker) hoặc Vendor.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateUser} className="grid gap-3 text-xs">
                  <div className="grid gap-1">
                    <Label>Họ và tên</Label>
                    <Input value={userFullName} onChange={e => setUserFullName(e.target.value)} required />
                  </div>
                  <div className="grid gap-1">
                    <Label>Email</Label>
                    <Input type="email" value={userEmail} onChange={e => setUserEmail(e.target.value)} required />
                  </div>
                  <div className="grid gap-1">
                    <Label>Mật khẩu (12–64 ký tự)</Label>
                    <Input type="password" minLength={12} maxLength={64} value={userPassword} onChange={e => setUserPassword(e.target.value)} required />
                  </div>
                  <div className="grid gap-1">
                    <Label>Vai trò</Label>
                    <AppSelect
                      ariaLabel="Chọn vai trò"
                      value={userRole}
                      onValueChange={val => setUserRole(val as AccountRole)}
                      options={[
                        { value: 'accountant', label: 'Kế toán viên (Maker)' },
                        { value: 'admin', label: 'Quản trị viên (Checker)' },
                        { value: 'vendor', label: 'Nhà cung cấp (Vendor)' },
                      ]}
                    />
                  </div>
                  {userRole === 'vendor' && (
                    <div className="grid gap-1">
                      <Label>Gắn với Nhà cung cấp</Label>
                      <AppSelect
                        ariaLabel="Chọn Nhà cung cấp liên kết"
                        value={userVendorId}
                        onValueChange={setUserVendorId}
                        options={[
                          { value: '', label: '— Chọn NCC —' },
                          ...(vendorsRes.data?.vendors ?? []).map(v => ({
                            value: v.id,
                            label: `${v.code} · ${v.name}`,
                          })),
                        ]}
                      />
                    </div>
                  )}
                  <ErrorMessage message={userError} />
                  <Button type="submit" size="sm" disabled={creatingUser}>
                    {creatingUser ? 'Đang tạo…' : 'Tạo tài khoản'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Danh sách người dùng trong doanh nghiệp</CardTitle>
              </CardHeader>
              <CardContent>
                <ErrorMessage message={usersRes.error} retry={usersRes.reload} />
                <div
                  tabIndex={0}
                  className="overflow-x-auto rounded-[2px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Họ tên</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Vai trò</TableHead>
                        <TableHead>Trạng thái</TableHead>
                        <TableHead>Ngày tạo</TableHead>
                        <TableHead className="text-right">Thao tác</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(usersRes.data?.users ?? []).map(user => (
                        <TableRow key={user.id}>
                          <TableCell className="text-xs font-medium">{user.fullName}</TableCell>
                          <TableCell className="font-mono text-xs">{user.email}</TableCell>
                          <TableCell><Badge variant="secondary">{ROLE_LABELS[user.role] ?? user.role}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>
                              {USER_STATUS_LABELS[user.status] ?? user.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{formatDateTimeVi(user.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() =>
                                void updateAdminUserStatus(user.id, {
                                  status: user.status === 'active' ? 'disabled' : 'active',
                                })
                                  .then(() => {
                                    usersRes.reload();
                                    onNotice('Đã cập nhật trạng thái tài khoản.');
                                  })
                                  .catch(err => {
                                    onNotice(err instanceof Error ? err.message : 'Chưa thể cập nhật trạng thái tài khoản.');
                                  })
                              }
                            >
                              {user.status === 'active' ? 'Khóa' : 'Mở khóa'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Tab 4: SHA-256 Hash-Chained Audit Trail */}
        {tab === 'audit' && <AdminAuditTrailTab onNotice={onNotice} />}

        {/* Tab 5: Metrics & Pipeline Logs */}
        {tab === 'metrics' && <AdminMetricsTab />}
      </div>

      {/* Mandatory Reason Modal for Reject / Override */}
      {decisionModal && detail && (
        <Dialog
          title={decisionModal === 'reject' ? 'Từ chối bộ chứng từ' : 'Ghi đè ngoại lệ (Override)'}
          description={`Bộ chứng từ ${detail.bundleCode} (v${detail.version}). Bắt buộc ghi rõ lý do tối thiểu 5 ký tự để lưu vết kiểm toán SHA-256.`}
          onClose={() => {
            if (!deciding) setDecisionModal(null);
          }}
        >
          <form
            className="grid gap-3"
            onSubmit={e => {
              e.preventDefault();
              void executeDecision(decisionModal, decisionReason);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="checker-reason-input">Lý do quyết định</Label>
              <Textarea
                id="checker-reason-input"
                rows={3}
                required
                minLength={5}
                value={decisionReason}
                onChange={e => setDecisionReason(e.target.value)}
                placeholder="Nhập lý do chi tiết (tối thiểu 5 ký tự)…"
              />
            </div>
            <ErrorMessage message={decisionError} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setDecisionModal(null)} disabled={deciding}>
                Hủy
              </Button>
              <Button
                type="submit"
                size="sm"
                variant={decisionModal === 'reject' ? 'destructive' : 'default'}
                disabled={deciding || decisionReason.trim().length < 5}
                data-testid="confirm-decision-btn"
              >
                {deciding ? 'Đang lưu…' : 'Xác nhận quyết định'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
