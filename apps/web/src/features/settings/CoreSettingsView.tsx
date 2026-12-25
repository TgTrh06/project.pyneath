import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { OrganizationRecord } from '@verune/contracts';
import {
  Building2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Palette,
  SlidersHorizontal,
  Terminal,
  User,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  changeMyPassword,
  getOrganization,
  updateOrganization,
} from '../../shared/api/clients/identity';
import { openApiDocsUrl } from '../../shared/api/expenses';
import { refreshSession, type AuthSession } from '../../shared/auth/auth';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  FieldError,
  Input,
  Label,
  Skeleton,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { cn } from '../../shared/lib/cn';
import { ROLE_LABELS } from '../../shared/lib/format';
import { UI_SPRING, VIEW_TRANSITION } from '../../shared/lib/motion';
import { ThemeSettingsSection } from '../../shared/theme/ThemeSelect';
import { PreferencesSettings } from './PreferencesSettings';

type SettingsSectionId = 'profile' | 'enterprise' | 'appearance' | 'ocr' | 'security' | 'api';
const MST_REGEX = /^\d{10}(?:-\d{3})?$/;

export function CoreSettingsView({
  session,
  initialSection,
  onNotice,
}: {
  session: AuthSession;
  initialSection?: string;
  onNotice: (text: string) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const isAdmin = session.role === 'admin';
  const resolveSection = useCallback(
    (section?: string): SettingsSectionId => {
      const valid: SettingsSectionId[] = ['profile', 'enterprise', 'appearance', 'ocr', 'security', 'api'];
      if (section && valid.includes(section as SettingsSectionId)) {
        if (section === 'api' && !isAdmin) return 'profile';
        return section as SettingsSectionId;
      }
      return 'profile';
    },
    [isAdmin],
  );
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(() => resolveSection(initialSection));

  useEffect(() => {
    if (initialSection) {
      setActiveSection(resolveSection(initialSection));
    }
  }, [initialSection, resolveSection]);
  const [showPasswords, setShowPasswords] = useState(false);

  // Enterprise profile state
  const [org, setOrg] = useState<OrganizationRecord | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(true);
  const [orgName, setOrgName] = useState(session.organizationName);
  const [orgTaxCode, setOrgTaxCode] = useState('');
  const [orgErrors, setOrgErrors] = useState<{ name?: string; taxCode?: string }>({});
  const [savingOrg, setSavingOrg] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErrors, setPwErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [changingPass, setChangingPass] = useState(false);

  const loadOrg = useCallback(async () => {
    setLoadingOrg(true);
    try {
      const res = await getOrganization();
      setOrg(res.organization);
      setOrgName(res.organization.name);
      setOrgTaxCode(res.organization.taxCode ?? '');
    } catch {
      // Fall back to session organizationName
    } finally {
      setLoadingOrg(false);
    }
  }, []);

  useEffect(() => {
    void loadOrg();
  }, [loadOrg]);

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const errs: { name?: string; taxCode?: string } = {};
    if (orgName.trim().length < 2) errs.name = 'Tên doanh nghiệp cần tối thiểu 2 ký tự.';
    if (!MST_REGEX.test(orgTaxCode.trim())) errs.taxCode = 'Mã số thuế phải gồm 10 chữ số (hoặc 10-3 chữ số).';
    setOrgErrors(errs);
    if (Object.keys(errs).length > 0) return;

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
    const errs: { current?: string; next?: string; confirm?: string } = {};
    if (currentPassword.length < 8) errs.current = 'Vui lòng nhập mật khẩu hiện tại (tối thiểu 8 ký tự).';
    if (newPassword.length < 12) errs.next = 'Mật khẩu mới cần tối thiểu 12 ký tự.';
    if (newPassword !== confirmPassword) errs.confirm = 'Mật khẩu xác nhận không khớp.';
    setPwErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setChangingPass(true);
    try {
      await changeMyPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwErrors({});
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

      <div className="page-block-enter mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[228px_minmax(0,1fr)]">
        {/* Mainline Sticky Left Sub-nav with Sliding Spring Indicator */}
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
                      'relative flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium transition-colors',
                      active
                        ? 'text-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={prefersReducedMotion ? undefined : 'settings-nav-pill'}
                        transition={UI_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg border border-border/80 bg-secondary shadow-xs"
                      />
                    )}
                    <Icon className="relative z-10 size-4 shrink-0" aria-hidden="true" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Main Settings Content Panel with smooth Spring Swap */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeSection}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={VIEW_TRANSITION}
            className="min-w-0 space-y-5"
          >
          {activeSection === 'profile' && (
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="m-0 text-[16px] font-semibold text-foreground">Hồ sơ cá nhân</h2>
                  <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                    Thông tin tài khoản đang sử dụng trong hệ thống.
                  </p>
                </div>
                <Badge variant="secondary">{ROLE_LABELS[session.role]}</Badge>
              </div>
              <dl className="m-0 grid gap-3 text-[13.5px] sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="text-[12.5px] text-muted-foreground">Họ và tên</dt>
                  <dd className="m-0 mt-1 font-semibold text-foreground">{session.fullName}</dd>
                </div>
                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="text-[12.5px] text-muted-foreground">Email đăng nhập</dt>
                  <dd className="m-0 mt-1 flex items-center justify-between gap-2 font-mono text-foreground">
                    <span className="truncate">{session.email}</span>
                    <CopyButton value={session.email} label="Sao chép email" compact />
                  </dd>
                </div>
                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="text-[12.5px] text-muted-foreground">Vai trò</dt>
                  <dd className="m-0 mt-1 font-semibold text-foreground">{ROLE_LABELS[session.role]}</dd>
                </div>
                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="text-[12.5px] text-muted-foreground">Doanh nghiệp</dt>
                  <dd className="m-0 mt-1 font-semibold text-foreground">{session.organizationName}</dd>
                </div>
              </dl>
            </Card>
          )}

          {activeSection === 'enterprise' && (
            <Card className="p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="m-0 text-[16px] font-semibold text-foreground">Thông tin doanh nghiệp</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Tên pháp lý và mã số thuế bên mua được dùng tự động để đối chiếu hóa đơn đầu vào.
                </p>
              </div>
              {loadingOrg ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-11 w-full rounded-lg" />
                  </div>
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="h-11 w-full rounded-lg" />
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveOrg} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-name" className="text-[13px]">
                      Tên doanh nghiệp
                    </Label>
                    <Input
                      id="org-name"
                      value={orgName}
                      onChange={e => {
                        setOrgName(e.target.value);
                        if (orgErrors.name) setOrgErrors(p => ({ ...p, name: undefined }));
                      }}
                      aria-invalid={Boolean(orgErrors.name) || undefined}
                      aria-describedby={orgErrors.name ? 'org-name-err' : undefined}
                      disabled={!isAdmin || savingOrg}
                      required
                    />
                    <FieldError id="org-name-err" message={orgErrors.name} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-tax" className="text-[13px]">
                      Mã số thuế doanh nghiệp (MST bên mua)
                    </Label>
                    <Input
                      id="org-tax"
                      value={orgTaxCode}
                      onChange={e => {
                        setOrgTaxCode(e.target.value);
                        if (orgErrors.taxCode) setOrgErrors(p => ({ ...p, taxCode: undefined }));
                      }}
                      placeholder="0109998888"
                      className="font-mono"
                      aria-invalid={Boolean(orgErrors.taxCode) || undefined}
                      aria-describedby={orgErrors.taxCode ? 'org-tax-err' : undefined}
                      disabled={!isAdmin || savingOrg}
                      required
                    />
                    <FieldError id="org-tax-err" message={orgErrors.taxCode} />
                  </div>
                  {org && (
                    <p className="m-0 font-mono text-[12px] text-muted-foreground">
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
                    <p className="m-0 text-[13px] text-muted-foreground">
                      Chỉ Quản trị viên mới có quyền chỉnh sửa thông tin doanh nghiệp.
                    </p>
                  )}
                </form>
              )}
            </Card>
          )}

          {activeSection === 'appearance' && (
            <Card className="p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="m-0 text-[16px] font-semibold text-foreground">Giao diện hiển thị</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Chọn bảng màu Forest &amp; Ink (Sáng), Forest Graphite (Tối) hoặc đồng bộ theo hệ điều hành.
                </p>
              </div>
              <ThemeSettingsSection />
            </Card>
          )}

          {activeSection === 'ocr' && (
            <Card className="p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="m-0 text-[16px] font-semibold text-foreground">Ngưỡng tin cậy OCR &amp; Ngôn ngữ</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Tùy chỉnh cách hệ thống nhắc kiểm tra các trường hóa đơn được trích xuất tự động.
                </p>
              </div>
              <PreferencesSettings onNotice={onNotice} />
            </Card>
          )}

          {activeSection === 'security' && (
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="m-0 text-[16px] font-semibold text-foreground">Đổi mật khẩu</h2>
                  <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                    Nên dùng mật khẩu mạnh tối thiểu 12 ký tự kết hợp chữ hoa, chữ thường và chữ số.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords(v => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {showPasswords ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
                  <span>{showPasswords ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</span>
                </button>
              </div>
              <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="pw-current" className="text-[13px]">
                    Mật khẩu hiện tại
                  </Label>
                  <Input
                    id="pw-current"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={e => {
                      setCurrentPassword(e.target.value);
                      if (pwErrors.current) setPwErrors(p => ({ ...p, current: undefined }));
                    }}
                    aria-invalid={Boolean(pwErrors.current) || undefined}
                    aria-describedby={pwErrors.current ? 'pw-current-err' : undefined}
                    required
                  />
                  <FieldError id="pw-current-err" message={pwErrors.current} />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="pw-new" className="text-[13px]">
                      Mật khẩu mới
                    </Label>
                    <span
                      className={cn(
                        'font-mono text-[12px] tabular-nums',
                        newPassword.length >= 12 ? 'font-semibold text-emerald' : 'text-muted-foreground',
                      )}
                    >
                      {newPassword.length}/12+ ký tự
                    </span>
                  </div>
                  <Input
                    id="pw-new"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={e => {
                      setNewPassword(e.target.value);
                      if (pwErrors.next) setPwErrors(p => ({ ...p, next: undefined }));
                    }}
                    minLength={12}
                    aria-invalid={Boolean(pwErrors.next) || undefined}
                    aria-describedby={pwErrors.next ? 'pw-new-err' : undefined}
                    required
                  />
                  <FieldError id="pw-new-err" message={pwErrors.next} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pw-confirm" className="text-[13px]">
                    Xác nhận mật khẩu mới
                  </Label>
                  <Input
                    id="pw-confirm"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => {
                      setConfirmPassword(e.target.value);
                      if (pwErrors.confirm) setPwErrors(p => ({ ...p, confirm: undefined }));
                    }}
                    minLength={12}
                    aria-invalid={Boolean(pwErrors.confirm) || undefined}
                    aria-describedby={pwErrors.confirm ? 'pw-confirm-err' : undefined}
                    required
                  />
                  <FieldError id="pw-confirm-err" message={pwErrors.confirm} />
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
            <Card className="p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="m-0 text-[16px] font-semibold text-foreground">Tài liệu OpenAPI &amp; Tích hợp</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Tra cứu đặc tả REST API v1 của Verune để kết nối ERP hoặc hệ thống kế toán nội bộ.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4 text-[13.5px]">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">OpenAPI 3.1 Specification</div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[12.5px] text-muted-foreground">
                    <span className="truncate">{openApiDocsUrl}</span>
                    <CopyButton value={openApiDocsUrl} label="Sao chép đường dẫn OpenAPI" compact />
                  </div>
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
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
