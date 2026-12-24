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
import { Badge, Button, Dialog, ErrorMessage, Input, Label } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { cn } from '../../shared/lib/cn';
import { formatDateVi, ROLE_LABELS, USER_STATUS_LABELS } from '../../shared/lib/format';

export function AdminUsersPage({
  session,
  onNotice,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
}) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState<AccountRole | 'all'>('all');
  const [search, setSearch] = useState('');

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AccountRole>('accountant');
  const [vendorId, setVendorId] = useState('');
  const [creating, setCreating] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminUserSummary | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [uRes, vRes] = await Promise.all([
        listAdminUsers(),
        expensesApi.listVendors().catch(() => ({ vendors: [] })),
      ]);
      setUsers(uRes.users);
      setVendors(vRes.vendors);
      if (vRes.vendors.length > 0 && !vendorId) {
        setVendorId(vRes.vendors[0].id);
      }
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải danh sách thành viên.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
    }
  }, [onNotice, vendorId]);

  useEffect(() => {
    void load();
  }, [load]);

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
    if (role === 'vendor' && !vendorId) {
      onNotice('Tài khoản Nhà cung cấp cần gắn với một nhà cung cấp trong danh mục.');
      return;
    }
    setCreating(true);
    try {
      await createAdminUser({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        vendorId: role === 'vendor' ? vendorId : null,
      });
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('accountant');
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
    try {
      await updateAdminUserStatus(user.id, { status: nextStatus });
      onNotice(nextStatus === 'disabled' ? `Đã khóa tài khoản ${user.email}.` : `Đã mở khóa ${user.email}.`);
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể cập nhật trạng thái tài khoản.');
    }
  };

  const handleToggleRole = async (user: AdminUserSummary) => {
    if (user.role === 'vendor') return;
    const nextRole = user.role === 'admin' ? 'accountant' : 'admin';
    try {
      await updateAdminUserRole(user.id, { role: nextRole });
      onNotice(`Đã chuyển quyền ${user.email} thành ${ROLE_LABELS[nextRole]}.`);
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đổi vai trò.');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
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
        title="Thành viên & Phân quyền"
        subtitle={`Quản lý tài khoản nội bộ và đối tác của ${session.organizationName}`}
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {users.length} tài khoản
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Làm mới</span>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)} data-testid="create-user-btn">
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Thêm thành viên</span>
            </Button>
          </div>
        }
      />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6">
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Lọc theo vai trò">
            {(['all', 'admin', 'accountant', 'vendor'] as const).map(r => {
              const active = roleFilter === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRoleFilter(r)}
                  className={cn(
                    'h-8 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-card text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  {r === 'all' ? 'Tất cả' : ROLE_LABELS[r]}
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-64">
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm họ tên, email…"
              startIcon={<Search className="size-3.5" aria-hidden="true" />}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-panel">
          {loading ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">Đang tải danh sách tài khoản…</div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              Không có thành viên nào phù hợp.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Thành viên</th>
                    <th className="px-4 py-2.5 font-medium">Vai trò</th>
                    <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                    <th className="px-4 py-2.5 font-medium">Ngày tạo</th>
                    <th className="px-4 py-2.5 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map(user => {
                    const isSelf = user.id === session.subject;
                    const linkedVendor = user.vendorId
                      ? vendors.find(v => v.id === user.vendorId)?.name
                      : null;
                    return (
                      <tr key={user.id} className="hover:bg-muted/40">
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {user.fullName}
                            {isSelf && (
                              <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                Bạn
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">{user.email}</div>
                          {linkedVendor && (
                            <div className="mt-0.5 text-[11px] text-muted-foreground">NCC: {linkedVendor}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                            {ROLE_LABELS[user.role]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>
                            {USER_STATUS_LABELS[user.status]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-muted-foreground tabular-nums">
                          {formatDateVi(user.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            {!isSelf && user.role !== 'vendor' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleToggleRole(user)}
                                title="Chuyển đổi quyền Admin ↔ Kế toán"
                              >
                                <Shield className="size-3.5" aria-hidden="true" />
                                <span>{user.role === 'admin' ? 'Chuyển Kế toán' : 'Cấp Admin'}</span>
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setResetTarget(user);
                                setNewPassword('');
                              }}
                              title="Đặt lại mật khẩu"
                            >
                              <KeyRound className="size-3.5" aria-hidden="true" />
                              <span>Đổi MK</span>
                            </Button>
                            {!isSelf && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleToggleStatus(user)}
                              >
                                {user.status === 'active' ? (
                                  <>
                                    <Lock className="size-3.5 text-rose" aria-hidden="true" />
                                    <span>Khóa</span>
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="size-3.5" aria-hidden="true" />
                                    <span>Mở khóa</span>
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <Dialog
          title="Thêm tài khoản mới"
          description="Tạo tài khoản cho nhân sự nội bộ (Quản trị viên / Kế toán) hoặc đối tác Nhà cung cấp."
          onClose={() => setCreateOpen(false)}
        >
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="u-name" className="text-xs">
                Họ và tên
              </Label>
              <Input
                id="u-name"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Nguyễn Minh Anh"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-email" className="text-xs">
                Email đăng nhập
              </Label>
              <Input
                id="u-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="ketoan@verune.vn"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-pass" className="text-xs">
                Mật khẩu khởi tạo (tối thiểu 12 ký tự)
              </Label>
              <Input
                id="u-pass"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={12}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-role" className="text-xs">
                Vai trò
              </Label>
              <select
                id="u-role"
                value={role}
                onChange={e => setRole(e.target.value as AccountRole)}
                className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
              >
                <option value="accountant">Kế toán (Đối chiếu &amp; đề xuất phê duyệt)</option>
                <option value="admin">Quản trị viên (Phê duyệt, quản trị thành viên &amp; audit)</option>
                <option value="vendor">Nhà cung cấp (Chỉ nộp hóa đơn cho khoản chi được giao)</option>
              </select>
            </div>
            {role === 'vendor' && (
              <div className="space-y-1">
                <Label htmlFor="u-vendor" className="text-xs">
                  Gắn với nhà cung cấp
                </Label>
                <select
                  id="u-vendor"
                  value={vendorId}
                  onChange={e => setVendorId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                  required
                >
                  <option value="">— Chọn nhà cung cấp —</option>
                  {vendors.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name} (MST: {v.taxCode})
                    </option>
                  ))}
                </select>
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
          <form onSubmit={handleResetPassword} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="reset-pass" className="text-xs">
                Mật khẩu mới (tối thiểu 12 ký tự)
              </Label>
              <Input
                id="reset-pass"
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                minLength={12}
                required
              />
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
    </section>
  );
}
