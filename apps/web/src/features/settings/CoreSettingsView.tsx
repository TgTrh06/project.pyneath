import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { OrganizationRecord } from '@verune/contracts';
import {
  Building2,
  ExternalLink,
  KeyRound,
  Palette,
  SlidersHorizontal,
  Terminal,
  User,
} from 'lucide-react';
import {
  changeMyPassword,
  getOrganization,
  updateOrganization,
} from '../../shared/api/clients/identity';
import { openApiDocsUrl } from '../../shared/api/expenses';
import { refreshSession, type AuthSession } from '../../shared/auth/auth';
import { Badge, Button, Card, Input, Label } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { cn } from '../../shared/lib/cn';
import { ROLE_LABELS } from '../../shared/lib/format';
import { ThemeSettingsSection } from '../../shared/theme/ThemeSelect';
import { PreferencesSettings } from './PreferencesSettings';

type SettingsSectionId = 'profile' | 'enterprise' | 'appearance' | 'ocr' | 'security' | 'api';

export function CoreSettingsView({
  session,
  onNotice,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
}) {
  const isAdmin = session.role === 'admin';
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('profile');

  // Enterprise profile state
  const [org, setOrg] = useState<OrganizationRecord | null>(null);
  const [orgName, setOrgName] = useState(session.organizationName);
  const [orgTaxCode, setOrgTaxCode] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const loadOrg = useCallback(async () => {
    try {
      const res = await getOrganization();
      setOrg(res.organization);
      setOrgName(res.organization.name);
      setOrgTaxCode(res.organization.taxCode ?? '');
    } catch {
      // Fall back to session organizationName
    }
  }, []);

  useEffect(() => {
    void loadOrg();
  }, [loadOrg]);

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingOrg(true);
    try {
      const res = await updateOrganization({
        name: orgName.trim(),
        taxCode: orgTaxCode.trim(),
      });
      setOrg(res.organization);
      await refreshSession();
      onNotice('Đã cập nhật thông tin doanh nghiệp.');
    } catch (err) {
      onNotice((err as Error).message || 'Không thể cập nhật thông tin doanh nghiệp.');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onNotice('Mật khẩu xác nhận không khớp.');
      return;
    }
    setChangingPass(true);
    try {
      await changeMyPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotice('Đã đổi mật khẩu thành công.');
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đổi mật khẩu.');
    } finally {
      setChangingPass(false);
    }
  };

  const allNavItems: Array<{ id: SettingsSectionId; label: string; icon: typeof User; adminOnly?: boolean }> = [
    { id: 'profile', label: 'Hồ sơ cá nhân', icon: User },
    { id: 'enterprise', label: 'Doanh nghiệp', icon: Building2 },
    { id: 'appearance', label: 'Giao diện', icon: Palette },
    { id: 'ocr', label: 'Ngưỡng OCR', icon: SlidersHorizontal },
    { id: 'security', label: 'Bảo mật & Mật khẩu', icon: KeyRound },
    { id: 'api', label: 'Tài liệu API', icon: Terminal, adminOnly: true },
  ];
  const navItems = allNavItems.filter(item => !item.adminOnly || isAdmin);

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="settings"
        title="Cài đặt"
        subtitle="Quản lý tài khoản, thông tin doanh nghiệp, giao diện và cấu hình đối chiếu"
      />

      <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)]">
        {/* Mainline Sticky Left Sub-nav */}
        <nav aria-label="Danh mục cài đặt" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="m-0 flex list-none flex-wrap gap-1 p-0 lg:flex-col">
            {navItems.map(item => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors',
                      active
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Main Settings Content Panel */}
        <div className="min-w-0 space-y-5">
          {activeSection === 'profile' && (
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="m-0 text-sm font-semibold text-foreground">Hồ sơ cá nhân</h2>
                  <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                    Thông tin tài khoản đang sử dụng trong hệ thống.
                  </p>
                </div>
                <Badge variant="secondary">{ROLE_LABELS[session.role]}</Badge>
              </div>
              <dl className="m-0 grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-background p-3">
                  <dt className="text-muted-foreground">Họ và tên</dt>
                  <dd className="m-0 mt-1 font-medium text-foreground">{session.fullName}</dd>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <dt className="text-muted-foreground">Email đăng nhập</dt>
                  <dd className="m-0 mt-1 font-mono text-foreground">{session.email}</dd>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <dt className="text-muted-foreground">Vai trò</dt>
                  <dd className="m-0 mt-1 font-medium text-foreground">{ROLE_LABELS[session.role]}</dd>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <dt className="text-muted-foreground">Doanh nghiệp</dt>
                  <dd className="m-0 mt-1 font-medium text-foreground">{session.organizationName}</dd>
                </div>
              </dl>
            </Card>
          )}

          {activeSection === 'enterprise' && (
            <Card className="p-5">
              <div className="mb-4">
                <h2 className="m-0 text-sm font-semibold text-foreground">Thông tin doanh nghiệp</h2>
                <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                  Tên pháp lý và mã số thuế bên mua được dùng tự động để đối chiếu hóa đơn đầu vào.
                </p>
              </div>
              <form onSubmit={handleSaveOrg} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="org-name" className="text-xs">
                    Tên doanh nghiệp
                  </Label>
                  <Input
                    id="org-name"
                    value={orgName}
                    onChange={e => setOrgName(e.target.value)}
                    disabled={!isAdmin || savingOrg}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-tax" className="text-xs">
                    Mã số thuế doanh nghiệp (MST bên mua)
                  </Label>
                  <Input
                    id="org-tax"
                    value={orgTaxCode}
                    onChange={e => setOrgTaxCode(e.target.value)}
                    placeholder="0109998888"
                    className="font-mono"
                    disabled={!isAdmin || savingOrg}
                    required
                  />
                </div>
                {org && (
                  <p className="m-0 font-mono text-[11px] text-muted-foreground">
                    Mã doanh nghiệp: {org.id.slice(0, 8)}
                  </p>
                )}
                {isAdmin ? (
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={savingOrg}>
                      {savingOrg ? 'Đang lưu…' : 'Lưu thông tin doanh nghiệp'}
                    </Button>
                  </div>
                ) : (
                  <p className="m-0 text-xs text-muted-foreground">
                    Chỉ Quản trị viên mới có quyền chỉnh sửa thông tin doanh nghiệp.
                  </p>
                )}
              </form>
            </Card>
          )}

          {activeSection === 'appearance' && (
            <Card className="p-5">
              <div className="mb-4">
                <h2 className="m-0 text-sm font-semibold text-foreground">Giao diện hiển thị</h2>
                <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                  Chọn chế độ Sáng (mặc định), Tối hoặc đồng bộ theo hệ điều hành.
                </p>
              </div>
              <ThemeSettingsSection />
            </Card>
          )}

          {activeSection === 'ocr' && (
            <Card className="p-5">
              <div className="mb-4">
                <h2 className="m-0 text-sm font-semibold text-foreground">Ngưỡng tin cậy OCR &amp; Ngôn ngữ</h2>
                <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                  Tùy chỉnh cách hệ thống nhắc kiểm tra các trường hóa đơn được trích xuất tự động.
                </p>
              </div>
              <PreferencesSettings onNotice={onNotice} />
            </Card>
          )}

          {activeSection === 'security' && (
            <Card className="p-5">
              <div className="mb-4">
                <h2 className="m-0 text-sm font-semibold text-foreground">Đổi mật khẩu</h2>
                <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                  Nên dùng mật khẩu mạnh tối thiểu 12 ký tự kết hợp chữ hoa, chữ thường và chữ số.
                </p>
              </div>
              <form onSubmit={handleChangePassword} className="space-y-3.5">
                <div className="space-y-1">
                  <Label htmlFor="pw-current" className="text-xs">
                    Mật khẩu hiện tại
                  </Label>
                  <Input
                    id="pw-current"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pw-new" className="text-xs">
                    Mật khẩu mới
                  </Label>
                  <Input
                    id="pw-new"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    minLength={12}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pw-confirm" className="text-xs">
                    Xác nhận mật khẩu mới
                  </Label>
                  <Input
                    id="pw-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    minLength={12}
                    required
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <Button type="submit" size="sm" loading={changingPass}>
                    {changingPass ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {activeSection === 'api' && isAdmin && (
            <Card className="p-5">
              <div className="mb-4">
                <h2 className="m-0 text-sm font-semibold text-foreground">Tài liệu OpenAPI &amp; Tích hợp</h2>
                <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                  Tra cứu đặc tả REST API v1 của Verune để kết nối ERP hoặc hệ thống kế toán nội bộ.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4 text-xs">
                <div>
                  <div className="font-semibold text-foreground">OpenAPI 3.1 Specification</div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{openApiDocsUrl}</div>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <a href={openApiDocsUrl} target="_blank" rel="noreferrer">
                    <span>Mở OpenAPI Docs</span>
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
