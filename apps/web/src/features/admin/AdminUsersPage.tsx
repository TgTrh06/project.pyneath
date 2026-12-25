import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AccountRole, AdminUserSummary, VendorRecord } from '@verune/contracts';
import { KeyRound, Lock, Plus, RefreshCw, Search, Shield, Unlock } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import {
  createAdminUser,
  listAdminUsers,
  resetAdminUserPassword,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../../shared/api/clients/identity';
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
import { formatDateVi, getRoleLabel, getUserStatusLabel } from '../../shared/lib/format';

export function AdminUsersPage({
  session,
  onNotice,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<{ users: AdminUserSummary[]; vendors: VendorRecord[] }>(cacheOwner, 'admin-users');
  const [users, setUsers] = useState<AdminUserSummary[]>(cached?.users ?? []);
  const [vendors, setVendors] = useState<VendorRecord[]>(cached?.vendors ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState<AccountRole | 'all'>('all');
  const [search, setSearch] = useState('');
  const slow = useSlowLoading(loading, 4000);

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AccountRole>('accountant');
  const [vendorId, setVendorId] = useState('');
  const [createErrors, setCreateErrors] = useState<{ fullName?: string; email?: string; password?: string; vendorId?: string }>({});
  const [creating, setCreating] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminUserSummary | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);

  // Inline action busy state + confirmation dialogs for destructive actions
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    { kind: 'status' | 'role'; user: AdminUserSummary } | null
  >(null);

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [uRes, vRes] = await Promise.all([
        listAdminUsers(),
        expensesApi.listVendors().catch(() => ({ vendors: [] })),
      ]);
      setUsers(uRes.users);
      setVendors(vRes.vendors);
      writeViewCache(cacheOwner, 'admin-users', {
        users: uRes.users,
        vendors: vRes.vendors,
      });
      if (vRes.vendors.length > 0) {
        setVendorId(prev => prev || vRes.vendors[0].id);
      }
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải danh sách thành viên.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheOwner, onNotice]);

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'admin-users')));
  }, [cacheOwner, load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [users, roleFilter, search]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const errs: { fullName?: string; email?: string; password?: string; vendorId?: string } = {};
    if (fullName.trim().length < 2) errs.fullName = 'Họ tên cần tối thiểu 2 ký tự.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = 'Định dạng email chưa hợp lệ.';
    if (password.length < 12) errs.password = 'Mật khẩu khởi tạo cần tối thiểu 12 ký tự.';
    if (role === 'vendor' && !vendorId) errs.vendorId = 'Cần gắn tài khoản này với một nhà cung cấp.';
    setCreateErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setCreating(true);
    try {
      await createAdminUser({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        vendorId: role === 'vendor' ? vendorId : null,
      });
      invalidateViewCache(cacheOwner);
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('accountant');
      setCreateErrors({});
      onNotice('Đã tạo tài khoản thành viên mới.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể tạo tài khoản.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (user: AdminUserSummary) => {
    const nextStatus = user.status === 'active' ? 'disabled' : 'active';
    setBusyUserId(user.id);
    try {
      await updateAdminUserStatus(user.id, { status: nextStatus });
      invalidateViewCache(cacheOwner);
      onNotice(nextStatus === 'disabled' ? `Đã khóa tài khoản ${user.email}.` : `Đã mở khóa ${user.email}.`);
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể cập nhật trạng thái tài khoản.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleRole = async (user: AdminUserSummary) => {
    if (user.role === 'vendor') return;
    const nextRole = user.role === 'admin' ? 'accountant' : 'admin';
    setBusyUserId(user.id);
    try {
      await updateAdminUserRole(user.id, { role: nextRole });
      invalidateViewCache(cacheOwner);
      onNotice(
        bi(
          `Đã chuyển quyền ${user.email} thành ${getRoleLabel(nextRole, locale)}.`,
          `Updated ${user.email} role to ${getRoleLabel(nextRole, locale)}.`,
        ),
      );
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đổi vai trò.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 12) {
      setResetError('Mật khẩu mới cần tối thiểu 12 ký tự.');
      return;
    }
    setResetError('');
    setResetting(true);
    try {
      await resetAdminUserPassword(resetTarget.id, { newPassword });
      onNotice(`Đã đặt lại mật khẩu và thu hồi phiên đăng nhập của ${resetTarget.email}.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đặt lại mật khẩu.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="users"
        title={bi('Thành viên & Phân quyền', 'Members & Roles')}
        subtitle={bi(
          `Quản lý tài khoản nội bộ và đối tác của ${session.organizationName}`,
          `Manage internal staff and vendor accounts for ${session.organizationName}`,
        )}
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {loading ? '…' : `${users.length} ${bi('tài khoản', 'accounts')}`}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(users.length > 0)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setCreateErrors({});
                setCreateOpen(true);
              }}
              data-testid="create-user-btn"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{bi('Thêm thành viên', 'Add Member')}</span>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        <FolderTabsCard<'all' | 'admin' | 'accountant' | 'vendor'>
          ariaLabel={bi('Lọc theo vai trò', 'Filter by role')}
          value={roleFilter}
          onChange={setRoleFilter}
          items={[
            { value: 'all', label: bi('Tất cả', 'All') },
            { value: 'admin', label: getRoleLabel('admin', locale) },
            { value: 'accountant', label: getRoleLabel('accountant', locale) },
            { value: 'vendor', label: getRoleLabel('vendor', locale) },
          ]}
          toolbar={
            <>
              <span className="text-[13px] text-muted-foreground">
                {bi('Hiển thị', 'Showing')}{' '}
                <strong className="font-semibold text-foreground tabular-nums">
                  {loading ? '…' : filtered.length}
                </strong>{' '}
                {bi('thành viên', 'members')}
              </span>
              <div className="w-full sm:w-80">
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={bi('Tìm họ tên, email…', 'Search name, email…')}
                  startIcon={<Search className="size-4" aria-hidden="true" />}
                  className="h-9 text-sm"
                />
              </div>
            </>
          }
        >
          {loading ? (
            <TableRowsSkeleton rows={5} columns={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Không có thành viên nào phù hợp"
              description="Thử đặt lại bộ lọc vai trò hoặc thêm thành viên mới vào doanh nghiệp."
              action={
                roleFilter !== 'all' || search ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRoleFilter('all');
                      setSearch('');
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="size-3.5" aria-hidden="true" />
                    <span>Thêm thành viên</span>
                  </Button>
                )
              }
            />
          ) : (
            <Table embedded>
              <TableHeader>
                <TableRow>
                  <TableHead>{bi('Thành viên', 'Member')}</TableHead>
                  <TableHead>{bi('Vai trò', 'Role')}</TableHead>
                  <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                  <TableHead>{bi('Ngày tạo', 'Created')}</TableHead>
                  <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(user => {
                  const isSelf = user.id === session.subject;
                  const busy = busyUserId === user.id;
                  const linkedVendor = user.vendorId
                    ? vendors.find(v => v.id === user.vendorId)?.name
                    : null;
                  return (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <span className="max-w-[240px] truncate" title={user.fullName}>
                            {user.fullName}
                          </span>
                          {isSelf && (
                            <span className="shrink-0 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {bi('Bạn', 'You')}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                          <span>{user.email}</span>
                          <CopyButton value={user.email} label={`${bi('Sao chép email', 'Copy email')} ${user.email}`} compact />
                        </div>
                        {linkedVendor && (
                          <div className="mt-0.5 max-w-[260px] truncate text-[11px] text-muted-foreground" title={linkedVendor}>
                            {bi('NCC', 'Vendor')}: {linkedVendor}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                          {getRoleLabel(user.role, locale)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>
                          {getUserStatusLabel(user.status, locale)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-muted-foreground tabular-nums">
                        {formatDateVi(user.createdAt, locale)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          {!isSelf && user.role !== 'vendor' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => setConfirmAction({ kind: 'role', user })}
                              title={bi('Chuyển đổi quyền Admin ↔ Kế toán', 'Switch Admin ↔ Accountant role')}
                            >
                              <Shield className="size-3.5" aria-hidden="true" />
                              <span>
                                {user.role === 'admin'
                                  ? bi('Chuyển Kế toán', 'Make Accountant')
                                  : bi('Cấp Admin', 'Grant Admin')}
                              </span>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => {
                              setResetTarget(user);
                              setNewPassword('');
                              setResetError('');
                            }}
                            title={bi('Đặt lại mật khẩu', 'Reset password')}
                          >
                            <KeyRound className="size-3.5" aria-hidden="true" />
                            <span>{bi('Đổi MK', 'Reset PW')}</span>
                          </Button>
                          {!isSelf && (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busy}
                              onClick={() => setConfirmAction({ kind: 'status', user })}
                            >
                              {!busy &&
                                (user.status === 'active' ? (
                                  <Lock className="size-3.5 text-rose" aria-hidden="true" />
                                ) : (
                                  <Unlock className="size-3.5" aria-hidden="true" />
                                ))}
                              <span>
                                {user.status === 'active' ? bi('Khóa', 'Lock') : bi('Mở khóa', 'Unlock')}
                              </span>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </FolderTabsCard>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <Dialog
          title="Thêm tài khoản mới"
          description="Tạo tài khoản cho nhân sự nội bộ (Quản trị viên / Kế toán) hoặc đối tác Nhà cung cấp."
          onClose={() => setCreateOpen(false)}
        >
          <form onSubmit={handleCreate} className="space-y-3" noValidate>
            <div className="space-y-1">
              <Label htmlFor="u-name" className="text-xs">
                Họ và tên
              </Label>
              <Input
                id="u-name"
                value={fullName}
                onChange={e => {
                  setFullName(e.target.value);
                  if (createErrors.fullName) setCreateErrors(p => ({ ...p, fullName: undefined }));
                }}
                placeholder="Nguyễn Minh Anh"
                aria-invalid={Boolean(createErrors.fullName) || undefined}
                aria-describedby={createErrors.fullName ? 'u-name-err' : undefined}
                required
              />
              <FieldError id="u-name-err" message={createErrors.fullName} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-email" className="text-xs">
                Email đăng nhập
              </Label>
              <Input
                id="u-email"
                type="email"
                value={email}
                onChange={e => {
                  setEmail(e.target.value);
                  if (createErrors.email) setCreateErrors(p => ({ ...p, email: undefined }));
                }}
                placeholder="ketoan@verune.vn"
                aria-invalid={Boolean(createErrors.email) || undefined}
                aria-describedby={createErrors.email ? 'u-email-err' : undefined}
                required
              />
              <FieldError id="u-email-err" message={createErrors.email} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-pass" className="text-xs">
                Mật khẩu khởi tạo (tối thiểu 12 ký tự)
              </Label>
              <Input
                id="u-pass"
                type="password"
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  if (createErrors.password) setCreateErrors(p => ({ ...p, password: undefined }));
                }}
                minLength={12}
                aria-invalid={Boolean(createErrors.password) || undefined}
                aria-describedby={createErrors.password ? 'u-pass-err' : undefined}
                required
              />
              <FieldError id="u-pass-err" message={createErrors.password} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-role" className="text-xs">
                Vai trò
              </Label>
              <AppSelect
                id="u-role"
                value={role}
                onValueChange={val => setRole(val as AccountRole)}
                ariaLabel={bi('Vai trò thành viên', 'Member role')}
                options={[
                  {
                    value: 'accountant',
                    label: bi('Kế toán (Đối chiếu & đề xuất phê duyệt)', 'Accountant (Reconcile & propose)'),
                  },
                  {
                    value: 'admin',
                    label: bi(
                      'Quản trị viên (Phê duyệt, quản trị thành viên & audit)',
                      'Admin (Approve, manage members & audit)',
                    ),
                  },
                  {
                    value: 'vendor',
                    label: bi(
                      'Nhà cung cấp (Chỉ nộp hóa đơn cho khoản chi được giao)',
                      'Vendor (Upload invoices for assigned expenses)',
                    ),
                  },
                ]}
              />
            </div>
            {role === 'vendor' && (
              <div className="space-y-1">
                <Label htmlFor="u-vendor" className="text-xs">
                  {bi('Gắn với nhà cung cấp', 'Link to Vendor')}
                </Label>
                <AppSelect
                  id="u-vendor"
                  value={vendorId}
                  onValueChange={val => {
                    setVendorId(val);
                    if (createErrors.vendorId) setCreateErrors(p => ({ ...p, vendorId: undefined }));
                  }}
                  ariaLabel={bi('Chọn nhà cung cấp', 'Select vendor')}
                  placeholder={bi('— Chọn nhà cung cấp —', '— Select vendor —')}
                  options={[
                    { value: '', label: bi('— Chọn nhà cung cấp —', '— Select vendor —') },
                    ...vendors.map(v => ({ value: v.id, label: `${v.name} (MST: ${v.taxCode})` })),
                  ]}
                />
                <FieldError id="u-vendor-err" message={createErrors.vendorId} />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" loading={creating}>
                {creating ? 'Đang tạo…' : 'Tạo tài khoản'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <Dialog
          title="Đặt lại mật khẩu thành viên"
          description={`Đặt mật khẩu mới cho ${resetTarget.fullName} (${resetTarget.email}). Các phiên đăng nhập cũ sẽ tự động bị đăng xuất.`}
          onClose={() => setResetTarget(null)}
        >
          <form onSubmit={handleResetPassword} className="space-y-3" noValidate>
            <div className="space-y-1">
              <Label htmlFor="reset-pass" className="text-xs">
                Mật khẩu mới (tối thiểu 12 ký tự)
              </Label>
              <Input
                id="reset-pass"
                type="password"
                value={newPassword}
                onChange={e => {
                  setNewPassword(e.target.value);
                  if (resetError) setResetError('');
                }}
                minLength={12}
                aria-invalid={Boolean(resetError) || undefined}
                aria-describedby={resetError ? 'reset-pass-err' : undefined}
                required
              />
              <FieldError id="reset-pass-err" message={resetError} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setResetTarget(null)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" loading={resetting}>
                {resetting ? 'Đang cập nhật…' : 'Xác nhận đặt lại'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {/* Destructive Action Confirmation Dialog (Lock/Unlock or Role Switch) */}
      {confirmAction && (
        <Dialog
          title={
            confirmAction.kind === 'role'
              ? bi('Xác nhận thay đổi vai trò', 'Confirm Role Change')
              : confirmAction.user.status === 'active'
                ? bi('Xác nhận khóa tài khoản', 'Confirm Account Lock')
                : bi('Xác nhận mở khóa tài khoản', 'Confirm Account Unlock')
          }
          description={
            confirmAction.kind === 'role'
              ? bi(
                  `Chuyển quyền của ${confirmAction.user.fullName} (${confirmAction.user.email}) từ ${getRoleLabel(confirmAction.user.role, locale)} sang ${getRoleLabel(confirmAction.user.role === 'admin' ? 'accountant' : 'admin', locale)}? Thao tác sẽ được ghi vào sổ kiểm toán SHA-256.`,
                  `Switch ${confirmAction.user.fullName} (${confirmAction.user.email}) from ${getRoleLabel(confirmAction.user.role, locale)} to ${getRoleLabel(confirmAction.user.role === 'admin' ? 'accountant' : 'admin', locale)}? This will be recorded in the SHA-256 audit log.`,
                )
              : confirmAction.user.status === 'active'
                ? bi(
                    `Khóa tài khoản ${confirmAction.user.email}? Mọi phiên đăng nhập hiện tại của người dùng này sẽ bị thu hồi ngay lập tức.`,
                    `Disable ${confirmAction.user.email}? All active sessions for this user will be revoked immediately.`,
                  )
                : bi(
                    `Mở khóa tài khoản ${confirmAction.user.email} để cho phép đăng nhập trở lại?`,
                    `Re-enable ${confirmAction.user.email} so they can sign in again?`,
                  )
          }
          onClose={() => setConfirmAction(null)}
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction(null)}>
              {bi('Hủy', 'Cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={
                confirmAction.kind === 'status' && confirmAction.user.status === 'active'
                  ? 'destructive'
                  : 'default'
              }
              loading={busyUserId === confirmAction.user.id}
              onClick={async () => {
                const target = confirmAction;
                setConfirmAction(null);
                if (target.kind === 'role') await handleToggleRole(target.user);
                else await handleToggleStatus(target.user);
              }}
            >
              {bi('Xác nhận', 'Confirm')}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
