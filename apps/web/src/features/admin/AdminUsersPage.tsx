import { useState, type FormEventHandler } from 'react';
import { UserPlus } from 'lucide-react';
import type { AccountRole } from '@pyneath/contracts';
import {
  createAdminUser,
  listAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../../shared/api/clients/identity';
import { listVendors } from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import {
  AppSelect,
  Badge,
  Button,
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
} from '../../shared/components/ui';
import { formatDateTimeVi, ROLE_LABELS, USER_STATUS_LABELS } from '../../shared/lib/format';

export function AdminUsersPage({
  currentUserId,
  onNotice,
}: {
  currentUserId: string;
  onNotice: (text: string) => void;
}) {
  const [query, setQuery] = useState('');
  const usersRes = useResource(listAdminUsers);
  const vendorsRes = useResource(listVendors);

  const [modalOpen, setModalOpen] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [userFullName, setUserFullName] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<AccountRole>('accountant');
  const [userVendorId, setUserVendorId] = useState('');
  const [userError, setUserError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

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
      setModalOpen(false);
      usersRes.reload();
      onNotice('Đã tạo tài khoản nhân sự mới.');
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    } finally {
      setCreatingUser(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Thành viên và quyền truy cập</h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Quản lý thành viên doanh nghiệp, vai trò và trạng thái truy cập của từng người.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setUserError('');
            setModalOpen(true);
          }}
          className="gap-1.5"
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tạo tài khoản mới</span>
        </Button>
      </div>

      <ErrorMessage message={usersRes.error} retry={usersRes.reload} />

      <div className="mb-4 flex items-center gap-3"><Badge variant="secondary">{(usersRes.data?.users ?? []).filter(u => `${u.fullName} ${u.email}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))).length} thành viên</Badge><Input aria-label="Tìm thành viên" placeholder="Tìm tên hoặc email…" value={query} onChange={e => setQuery(e.target.value)} className="ml-auto max-w-sm" /></div>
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
          {(usersRes.data?.users ?? []).filter(u => `${u.fullName} ${u.email}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))).map(user => (
            <TableRow key={user.id}>
              <TableCell className="text-xs font-medium">{user.fullName}</TableCell>
              <TableCell className="font-mono text-xs">{user.email}</TableCell>
              <TableCell><Badge variant="secondary">{ROLE_LABELS[user.role] ?? user.role}</Badge></TableCell>
              <TableCell>
                <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>
                  {USER_STATUS_LABELS[user.status] ?? user.status}
                </Badge>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                {formatDateTimeVi(user.createdAt)}
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  {user.role !== 'vendor' && user.id !== currentUserId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid={`toggle-role-${user.id}`}
                      className="h-7 text-[11px]"
                      onClick={() => {
                        const nextRole = user.role === 'accountant' ? 'admin' : 'accountant';
                        void updateAdminUserRole(user.id, { role: nextRole })
                          .then(() => {
                            usersRes.reload();
                            onNotice(
                              nextRole === 'admin'
                                ? `Đã nâng quyền ${user.fullName} lên Admin.`
                                : `Đã chuyển ${user.fullName} về Kế toán.`,
                            );
                          })
                          .catch(err => {
                            onNotice(err instanceof Error ? err.message : 'Chưa thể đổi vai trò tài khoản.');
                          });
                      }}
                    >
                      {user.role === 'accountant' ? 'Nâng lên Admin' : 'Chuyển về Kế toán'}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={user.id === currentUserId}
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
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {modalOpen && (
        <Dialog
          title="Tạo tài khoản nhân sự / NCC"
          description="Phân quyền Admin (Checker), Accountant (Maker) hoặc Vendor gắn đúng Nhà cung cấp."
          onClose={() => {
            if (!creatingUser) setModalOpen(false);
          }}
        >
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
              <Input
                type="password"
                minLength={12}
                maxLength={64}
                value={userPassword}
                onChange={e => setUserPassword(e.target.value)}
                required
              />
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
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)} disabled={creatingUser}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={creatingUser}>
                {creatingUser ? 'Đang tạo…' : 'Tạo tài khoản'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
