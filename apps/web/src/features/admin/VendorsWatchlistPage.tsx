import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { VendorRecord, WatchlistEntry } from '@verune/contracts';
import { Building2, KeyRound, Pencil, Plus, RefreshCw, Search, ShieldAlert, Trash2 } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { createAdminUser } from '../../shared/api/clients/identity';
import { expensesApi } from '../../shared/api/expenses';
import { invalidateViewCache, readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  AppSelect,
  Badge,
  Button,
  CopyButton,
  Dialog,
  EmptyState,
  ErrorMessage,
  FieldError,
  FolderTabsCard,
  Input,
  Label,
  SlowLoadingNotice,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowsSkeleton,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { formatDateVi } from '../../shared/lib/format';

const MST_REGEX = /^\d{10}(?:-\d{3})?$/;

export function VendorsWatchlistPage({
  session,
  initialTab = 'vendors',
  onNotice,
}: {
  session: AuthSession;
  initialTab?: 'vendors' | 'watchlist';
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const isAdmin = session.role === 'admin';
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<{ vendors: VendorRecord[]; watchlist: WatchlistEntry[] }>(cacheOwner, 'vendors-watchlist');
  const [tab, setTab] = useState<'vendors' | 'watchlist'>(initialTab);
  const [vendors, setVendors] = useState<VendorRecord[]>(cached?.vendors ?? []);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(cached?.watchlist ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const slow = useSlowLoading(loading, 4000);

  // Vendor dialog
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<VendorRecord | null>(null);
  const [vCode, setVCode] = useState('');
  const [vName, setVName] = useState('');
  const [vTaxCode, setVTaxCode] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vStatus, setVStatus] = useState<'active' | 'inactive'>('active');
  const [createPortalAccount, setCreatePortalAccount] = useState(false);
  const [portalContactName, setPortalContactName] = useState('');
  const [issuedInvite, setIssuedInvite] = useState<{ vendorName: string; email: string; password: string } | null>(null);
  const [vErrors, setVErrors] = useState<{ name?: string; taxCode?: string; email?: string }>({});
  const [savingVendor, setSavingVendor] = useState(false);

  // Watchlist dialog
  const [watchModalOpen, setWatchModalOpen] = useState(false);
  const [wTaxCode, setWTaxCode] = useState('');
  const [wCompanyName, setWCompanyName] = useState('');
  const [wReason, setWReason] = useState('');
  const [wRisk, setWRisk] = useState<'medium' | 'high' | 'critical'>('high');
  const [wErrors, setWErrors] = useState<{ taxCode?: string; reason?: string }>({});
  const [savingWatch, setSavingWatch] = useState(false);
  const [deletingWatchId, setDeletingWatchId] = useState<string | null>(null);
  const [confirmRemoveWatch, setConfirmRemoveWatch] = useState<WatchlistEntry | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [vRes, wRes] = await Promise.all([
        expensesApi.listVendors(),
        expensesApi.listWatchlist(),
      ]);
      setVendors(vRes.vendors);
      setWatchlist(wRes.entries);
      writeViewCache(cacheOwner, 'vendors-watchlist', {
        vendors: vRes.vendors,
        watchlist: wRes.entries,
      });
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải danh sách nhà cung cấp & watchlist.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheOwner, onNotice]);

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'vendors-watchlist')));
  }, [cacheOwner, load]);

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      v =>
        v.code.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        v.taxCode.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q),
    );
  }, [vendors, search]);

  const filteredWatchlist = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return watchlist;
    return watchlist.filter(
      w =>
        w.taxCode.toLowerCase().includes(q) ||
        w.companyName.toLowerCase().includes(q) ||
        w.reason.toLowerCase().includes(q),
    );
  }, [watchlist, search]);

  const openCreateVendor = () => {
    setEditingVendor(null);
    setVCode('');
    setVName('');
    setVTaxCode('');
    setVEmail('');
    setVStatus('active');
    setCreatePortalAccount(false);
    setPortalContactName('');
    setVErrors({});
    setVendorModalOpen(true);
  };

  const openEditVendor = (v: VendorRecord) => {
    setEditingVendor(v);
    setVCode(v.code);
    setVName(v.name);
    setVTaxCode(v.taxCode);
    setVEmail(v.email);
    setVStatus(v.status);
    setVErrors({});
    setVendorModalOpen(true);
  };

  const handleSaveVendor = async (e: FormEvent) => {
    e.preventDefault();
    const errs: { name?: string; taxCode?: string; email?: string } = {};
    if (vName.trim().length < 2) errs.name = 'Tên nhà cung cấp cần tối thiểu 2 ký tự.';
    if (!MST_REGEX.test(vTaxCode.trim())) errs.taxCode = 'MST phải gồm 10 chữ số (hoặc 10-3 chữ số chi nhánh).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vEmail.trim())) errs.email = 'Định dạng email chưa hợp lệ.';
    setVErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingVendor(true);
    try {
      if (editingVendor) {
        await expensesApi.updateVendor(editingVendor.id, {
          name: vName.trim(),
          taxCode: vTaxCode.trim(),
          email: vEmail.trim(),
          status: vStatus,
        });
        invalidateViewCache(cacheOwner);
        onNotice(`Đã cập nhật nhà cung cấp ${vName.trim()}.`);
      } else {
        const created = await expensesApi.createVendor({
          code: vCode.trim() || undefined,
          name: vName.trim(),
          taxCode: vTaxCode.trim(),
          email: vEmail.trim(),
        });
        invalidateViewCache(cacheOwner);
        if (createPortalAccount) {
          const randHex = Array.from(crypto.getRandomValues(new Uint8Array(6)))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
          const tempPassword = `Vn-${randHex}!9`;
          try {
            await createAdminUser({
              email: created.vendor.email,
              fullName: portalContactName.trim() || `${created.vendor.name} (NCC)`,
              password: tempPassword,
              role: 'vendor',
              vendorId: created.vendor.id,
            });
            setIssuedInvite({
              vendorName: created.vendor.name,
              email: created.vendor.email,
              password: tempPassword,
            });
            onNotice(`Đã thêm nhà cung cấp ${created.vendor.name} và khởi tạo tài khoản Cổng đối tác.`);
          } catch (inviteErr) {
            onNotice(
              `Đã thêm nhà cung cấp ${created.vendor.name}, nhưng chưa thể tạo tài khoản cổng NCC: ${(inviteErr as Error).message}`,
            );
          }
        } else {
          onNotice(`Đã thêm nhà cung cấp ${vName.trim()}.`);
        }
      }
      setVendorModalOpen(false);
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể lưu thông tin nhà cung cấp.');
    } finally {
      setSavingVendor(false);
    }
  };

  const handleSaveWatchlist = async (e: FormEvent) => {
    e.preventDefault();
    const errs: { taxCode?: string; reason?: string } = {};
    if (!MST_REGEX.test(wTaxCode.trim())) errs.taxCode = 'MST phải gồm 10 chữ số (hoặc 10-3 chữ số chi nhánh).';
    if (wReason.trim().length < 3) errs.reason = 'Vui lòng mô tả lý do cảnh báo (tối thiểu 3 ký tự).';
    setWErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingWatch(true);
    try {
      await expensesApi.createWatchlist({
        taxCode: wTaxCode.trim(),
        companyName: wCompanyName.trim(),
        reason: wReason.trim(),
        riskLevel: wRisk,
      });
      invalidateViewCache(cacheOwner);
      setWatchModalOpen(false);
      setWTaxCode('');
      setWCompanyName('');
      setWReason('');
      setWRisk('high');
      setWErrors({});
      onNotice('Đã thêm mã số thuế vào Watchlist Fraud Shield.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể thêm vào Watchlist.');
    } finally {
      setSavingWatch(false);
    }
  };

  const handleDeleteWatchlist = async (entry: WatchlistEntry) => {
    setDeletingWatchId(entry.id);
    try {
      await expensesApi.deleteWatchlist(entry.id);
      invalidateViewCache(cacheOwner);
      onNotice(`Đã gỡ MST ${entry.taxCode} khỏi Watchlist.`);
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể xóa mục Watchlist.');
    } finally {
      setDeletingWatchId(null);
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="building"
        title={bi('Nhà cung cấp & Watchlist MST', 'Vendors & Tax ID Watchlist')}
        subtitle={bi(
          'Danh mục đối tác đã xác minh và danh sách cảnh báo mã số thuế rủi ro cho Fraud Shield',
          'Verified vendor directory and high-risk Tax ID watchlist monitored by Fraud Shield',
        )}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(vendors.length > 0 || watchlist.length > 0)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            {isAdmin &&
              (tab === 'vendors' ? (
                <Button size="sm" onClick={openCreateVendor}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>{bi('Thêm nhà cung cấp', 'Add Vendor')}</span>
                </Button>
              ) : (
                <Button size="sm" onClick={() => { setWErrors({}); setWatchModalOpen(true); }}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>{bi('Thêm MST cảnh báo', 'Add Watchlist Tax ID')}</span>
                </Button>
              ))}
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        <FolderTabsCard<'vendors' | 'watchlist'>
          ariaLabel={bi('Danh mục quản lý đối tác', 'Partner management tabs')}
          value={tab}
          onChange={setTab}
          items={[
            {
              value: 'vendors',
              label: bi('Nhà cung cấp', 'Vendors'),
              count: loading ? undefined : vendors.length,
              icon: <Building2 className="size-3.5" aria-hidden="true" />,
            },
            {
              value: 'watchlist',
              label: bi('Watchlist MST rủi ro', 'Risk Tax Watchlist'),
              count: loading ? undefined : watchlist.length,
              icon: <ShieldAlert className="size-3.5" aria-hidden="true" />,
            },
          ]}
          toolbar={
            <>
              <span className="text-[13px] text-muted-foreground">
                {bi('Hiển thị', 'Showing')}{' '}
                <strong className="font-semibold text-foreground tabular-nums">
                  {loading ? '…' : tab === 'vendors' ? filteredVendors.length : filteredWatchlist.length}
                </strong>{' '}
                {tab === 'vendors' ? bi('nhà cung cấp', 'vendors') : bi('mã số thuế cảnh báo', 'watchlist entries')}
              </span>
              <div className="w-full sm:w-80">
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={
                    tab === 'vendors'
                      ? bi('Tìm mã, tên NCC, MST, email…', 'Search code, vendor, tax ID, email…')
                      : bi('Tìm MST, đơn vị hoặc lý do…', 'Search tax ID, entity or reason…')
                  }
                  startIcon={<Search className="size-4" aria-hidden="true" />}
                  className="h-9 text-sm"
                />
              </div>
            </>
          }
        >
          {tab === 'vendors' ? (
            <div key="vendors" className="page-enter">
            {loading ? (
              <TableRowsSkeleton rows={5} columns={isAdmin ? 6 : 5} />
            ) : filteredVendors.length === 0 ? (
              <EmptyState
                title={search ? 'Không tìm thấy nhà cung cấp phù hợp' : 'Chưa có nhà cung cấp nào'}
                description={
                  search
                    ? 'Hãy thử xóa từ khóa tìm kiếm để xem toàn bộ đối tác.'
                    : 'Thêm đối tác cung cấp đầu tiên kèm MST để bắt đầu giao khoản chi và đối chiếu hóa đơn.'
                }
                action={
                  search ? (
                    <Button size="sm" variant="outline" onClick={() => setSearch('')}>
                      Xóa từ khóa
                    </Button>
                  ) : isAdmin ? (
                    <Button size="sm" onClick={openCreateVendor}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      <span>Thêm nhà cung cấp đầu tiên</span>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <Table embedded>
                <TableHeader>
                  <TableRow>
                    <TableHead>{bi('Mã NCC', 'Vendor Code')}</TableHead>
                    <TableHead>{bi('Nhà cung cấp', 'Vendor')}</TableHead>
                    <TableHead>{bi('Mã số thuế', 'Tax ID')}</TableHead>
                    <TableHead>{bi('Email liên hệ', 'Contact Email')}</TableHead>
                    <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                    {isAdmin && (
                      <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredVendors.map(v => (
                    <TableRow key={v.id}>
                      <TableCell className="whitespace-nowrap font-mono text-muted-foreground">{v.code}</TableCell>
                      <TableCell className="font-medium text-foreground">
                        <div className="max-w-[340px] truncate" title={v.name}>
                          {v.name}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-foreground">{v.taxCode}</span>
                          <CopyButton value={v.taxCode} label={`${bi('Sao chép MST', 'Copy Tax ID')} ${v.taxCode}`} compact />
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{v.email}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={v.status === 'active' ? 'success' : 'outline'}>
                          {v.status === 'active' ? bi('Hoạt động', 'Active') : bi('Tạm ngưng', 'Inactive')}
                        </Badge>
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="whitespace-nowrap text-right">
                          <Button size="sm" variant="ghost" onClick={() => openEditVendor(v)}>
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{bi('Sửa', 'Edit')}</span>
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        ) : (
          <div key="watchlist" className="page-enter">
            {loading ? (
              <TableRowsSkeleton rows={4} columns={isAdmin ? 6 : 5} />
            ) : filteredWatchlist.length === 0 ? (
              <EmptyState
                title={search ? 'Không tìm thấy MST rủi ro phù hợp' : 'Danh sách Watchlist đang trống'}
                description={
                  search
                    ? 'Hãy thử xóa từ khóa tìm kiếm.'
                    : 'Thêm các mã số thuế có dấu hiệu rủi ro để Fraud Shield tự động cảnh báo ngay khi hóa đơn được tải lên.'
                }
                action={
                  search ? (
                    <Button size="sm" variant="outline" onClick={() => setSearch('')}>
                      Xóa từ khóa
                    </Button>
                  ) : isAdmin ? (
                    <Button size="sm" onClick={() => { setWErrors({}); setWatchModalOpen(true); }}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      <span>Thêm MST cảnh báo</span>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <Table embedded>
                <TableHeader>
                  <TableRow>
                    <TableHead>{bi('Mã số thuế', 'Tax ID')}</TableHead>
                    <TableHead>{bi('Tên đơn vị', 'Entity Name')}</TableHead>
                    <TableHead>{bi('Mức rủi ro', 'Risk Level')}</TableHead>
                    <TableHead>{bi('Lý do cảnh báo', 'Reason')}</TableHead>
                    <TableHead>{bi('Ngày thêm', 'Added Date')}</TableHead>
                    {isAdmin && (
                      <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredWatchlist.map(w => (
                    <TableRow key={w.id}>
                      <TableCell className="whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-foreground">{w.taxCode}</span>
                          <CopyButton value={w.taxCode} label={`${bi('Sao chép MST', 'Copy Tax ID')} ${w.taxCode}`} compact />
                        </div>
                      </TableCell>
                      <TableCell className="text-foreground">
                        <div className="max-w-[280px] truncate" title={w.companyName || undefined}>
                          {w.companyName || '—'}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={w.riskLevel === 'medium' ? 'chestnut' : 'destructive'}>
                          {w.riskLevel === 'critical'
                            ? bi('Nghiêm trọng', 'Critical')
                            : w.riskLevel === 'high'
                              ? bi('Rủi ro cao', 'High Risk')
                              : bi('Trung bình', 'Medium')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <div className="max-w-[360px] truncate" title={w.reason}>
                          {w.reason}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-muted-foreground tabular-nums">
                        {formatDateVi(w.createdAt, locale)}
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="whitespace-nowrap text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={deletingWatchId === w.id}
                            onClick={() => setConfirmRemoveWatch(w)}
                          >
                            {deletingWatchId !== w.id && <Trash2 className="size-3.5 text-rose" aria-hidden="true" />}
                            <span>{bi('Gỡ', 'Remove')}</span>
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}
        </FolderTabsCard>
      </div>

      {vendorModalOpen && (
        <Dialog
          title={editingVendor ? 'Cập nhật nhà cung cấp' : 'Thêm nhà cung cấp mới'}
          description="Thông tin MST và email được dùng để đối chiếu hóa đơn và gửi thông báo tự động."
          onClose={() => setVendorModalOpen(false)}
        >
          <form onSubmit={handleSaveVendor} className="space-y-3" noValidate>
            {!editingVendor && (
              <div className="space-y-1">
                <Label htmlFor="v-code" className="text-xs">
                  Mã nhà cung cấp (tùy chọn)
                </Label>
                <Input
                  id="v-code"
                  value={vCode}
                  onChange={e => setVCode(e.target.value)}
                  placeholder="VD: NCC-003 (để trống sẽ tự sinh)"
                  className="font-mono"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="v-name" className="text-xs">
                Tên nhà cung cấp
              </Label>
              <Input
                id="v-name"
                value={vName}
                onChange={e => {
                  setVName(e.target.value);
                  if (vErrors.name) setVErrors(p => ({ ...p, name: undefined }));
                }}
                aria-invalid={Boolean(vErrors.name) || undefined}
                aria-describedby={vErrors.name ? 'v-name-err' : undefined}
                required
              />
              <FieldError id="v-name-err" message={vErrors.name} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="v-tax" className="text-xs">
                Mã số thuế (10 hoặc 10-3 chữ số)
              </Label>
              <Input
                id="v-tax"
                value={vTaxCode}
                onChange={e => {
                  setVTaxCode(e.target.value);
                  if (vErrors.taxCode) setVErrors(p => ({ ...p, taxCode: undefined }));
                }}
                placeholder="0101243150"
                className="font-mono"
                aria-invalid={Boolean(vErrors.taxCode) || undefined}
                aria-describedby={vErrors.taxCode ? 'v-tax-err' : undefined}
                required
              />
              <FieldError id="v-tax-err" message={vErrors.taxCode} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="v-email" className="text-xs">
                Email liên hệ
              </Label>
              <Input
                id="v-email"
                type="email"
                value={vEmail}
                onChange={e => {
                  setVEmail(e.target.value);
                  if (vErrors.email) setVErrors(p => ({ ...p, email: undefined }));
                }}
                placeholder="billing@vendor.vn"
                aria-invalid={Boolean(vErrors.email) || undefined}
                aria-describedby={vErrors.email ? 'v-email-err' : undefined}
                required
              />
              <FieldError id="v-email-err" message={vErrors.email} />
            </div>
            {editingVendor ? (
              <div className="space-y-1">
                <Label htmlFor="v-status" className="text-xs">
                  Trạng thái
                </Label>
                <AppSelect
                  id="v-status"
                  value={vStatus}
                  onValueChange={val => setVStatus(val as 'active' | 'inactive')}
                  ariaLabel={bi('Trạng thái nhà cung cấp', 'Vendor status')}
                  options={[
                    { value: 'active', label: bi('Hoạt động', 'Active') },
                    { value: 'inactive', label: bi('Tạm ngưng', 'Inactive') },
                  ]}
                />
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-3">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={createPortalAccount}
                    onChange={e => setCreatePortalAccount(e.target.checked)}
                    className="mt-0.5 size-4 cursor-pointer accent-[var(--primary)]"
                  />
                  <span>
                    <strong className="block text-foreground">
                      Tạo luôn tài khoản Cổng Nhà cung cấp (1-Click Invite)
                    </strong>
                    <span className="text-muted-foreground">
                      Tự động tạo tài khoản đăng nhập gắn với email trên và sinh mật khẩu tạm bảo mật.
                    </span>
                  </span>
                </label>
                {createPortalAccount && (
                  <div className="space-y-1 pt-1">
                    <Label htmlFor="v-contact" className="text-xs">
                      Tên người phụ trách phía NCC (tùy chọn)
                    </Label>
                    <Input
                      id="v-contact"
                      value={portalContactName}
                      onChange={e => setPortalContactName(e.target.value)}
                      placeholder="VD: Trần Hoàng Nam"
                    />
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setVendorModalOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" loading={savingVendor}>
                {savingVendor ? 'Đang lưu…' : 'Lưu nhà cung cấp'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {issuedInvite && (
        <Dialog
          title="Thông tin đăng nhập Cổng Nhà cung cấp"
          description={`Sao chép và gửi thông tin đăng nhập tạm thời cho ${issuedInvite.vendorName}. Mật khẩu chỉ hiển thị một lần tại đây.`}
          onClose={() => setIssuedInvite(null)}
        >
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono">
              <span className="truncate">{issuedInvite.email}</span>
              <CopyButton value={issuedInvite.email} label="Sao chép email" compact />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 font-mono">
              <span className="inline-flex items-center gap-1.5 truncate font-semibold text-foreground">
                <KeyRound className="size-3.5 text-primary" aria-hidden="true" />
                {issuedInvite.password}
              </span>
              <CopyButton value={issuedInvite.password} label="Sao chép mật khẩu tạm" compact />
            </div>
            <div className="flex justify-end pt-1">
              <Button size="sm" onClick={() => setIssuedInvite(null)}>
                Đã lưu thông tin
              </Button>
            </div>
          </div>
        </Dialog>
      )}

      {watchModalOpen && (
        <Dialog
          title="Thêm mã số thuế vào Watchlist"
          description="Mọi hóa đơn mang mã số thuế này sẽ bị Fraud Shield gắn cảnh báo ngay khi trích xuất."
          onClose={() => setWatchModalOpen(false)}
        >
          <form onSubmit={handleSaveWatchlist} className="space-y-3" noValidate>
            <div className="space-y-1">
              <Label htmlFor="w-tax" className="text-xs">
                Mã số thuế rủi ro
              </Label>
              <Input
                id="w-tax"
                value={wTaxCode}
                onChange={e => {
                  setWTaxCode(e.target.value);
                  if (wErrors.taxCode) setWErrors(p => ({ ...p, taxCode: undefined }));
                }}
                placeholder="0312345679"
                className="font-mono"
                aria-invalid={Boolean(wErrors.taxCode) || undefined}
                aria-describedby={wErrors.taxCode ? 'w-tax-err' : undefined}
                required
              />
              <FieldError id="w-tax-err" message={wErrors.taxCode} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="w-company" className="text-xs">
                Tên đơn vị (tùy chọn)
              </Label>
              <Input
                id="w-company"
                value={wCompanyName}
                onChange={e => setWCompanyName(e.target.value)}
                placeholder="Công ty TNHH ABC"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="w-risk" className="text-xs">
                Mức độ rủi ro
              </Label>
              <AppSelect
                id="w-risk"
                value={wRisk}
                onValueChange={val => setWRisk(val as 'medium' | 'high' | 'critical')}
                ariaLabel={bi('Mức độ rủi ro', 'Risk level')}
                options={[
                  { value: 'medium', label: bi('Trung bình', 'Medium') },
                  { value: 'high', label: bi('Rủi ro cao', 'High Risk') },
                  { value: 'critical', label: bi('Nghiêm trọng', 'Critical') },
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="w-reason" className="text-xs">
                Lý do cảnh báo
              </Label>
              <Input
                id="w-reason"
                value={wReason}
                onChange={e => {
                  setWReason(e.target.value);
                  if (wErrors.reason) setWErrors(p => ({ ...p, reason: undefined }));
                }}
                placeholder="VD: Doanh nghiệp bỏ địa chỉ kinh doanh theo thông báo cơ quan thuế"
                aria-invalid={Boolean(wErrors.reason) || undefined}
                aria-describedby={wErrors.reason ? 'w-reason-err' : undefined}
                required
              />
              <FieldError id="w-reason-err" message={wErrors.reason} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setWatchModalOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" loading={savingWatch}>
                {savingWatch ? 'Đang lưu…' : 'Thêm cảnh báo'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {confirmRemoveWatch && (
        <Dialog
          title={bi('Xác nhận gỡ MST khỏi Watchlist', 'Confirm Watchlist Removal')}
          description={bi(
            `Gỡ mã số thuế ${confirmRemoveWatch.taxCode}${confirmRemoveWatch.companyName ? ` (${confirmRemoveWatch.companyName})` : ''} khỏi Watchlist Fraud Shield? Các hóa đơn mới mang MST này sẽ không còn bị cảnh báo tự động.`,
            `Remove Tax ID ${confirmRemoveWatch.taxCode}${confirmRemoveWatch.companyName ? ` (${confirmRemoveWatch.companyName})` : ''} from the Fraud Shield watchlist? Future invoices from this Tax ID will no longer trigger watchlist alerts.`,
          )}
          onClose={() => setConfirmRemoveWatch(null)}
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmRemoveWatch(null)}>
              {bi('Hủy', 'Cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              loading={deletingWatchId === confirmRemoveWatch.id}
              onClick={async () => {
                const target = confirmRemoveWatch;
                setConfirmRemoveWatch(null);
                await handleDeleteWatchlist(target);
              }}
            >
              {bi('Gỡ khỏi Watchlist', 'Remove from Watchlist')}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
