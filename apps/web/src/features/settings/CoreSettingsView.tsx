import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { OrganizationRecord } from '@verune/contracts';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Palette,
  SlidersHorizontal,
  Terminal,
  UserCheck,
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
import { LanguageControl, useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { getRoleLabel } from '../../shared/lib/format';
import { UI_SPRING, VIEW_TRANSITION } from '../../shared/lib/motion';
import { ThemeSettingsSection } from '../../shared/theme/ThemeSelect';
import { PreferencesSettings } from './PreferencesSettings';

type SettingsTabId = 'account' | 'appearance' | 'workspace';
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
  const { locale, bi } = useI18n();
  const isAdmin = session.role === 'admin';
  const isStaff = session.role === 'admin' || session.role === 'accountant';

  const resolveTab = useCallback(
    (section?: string): SettingsTabId => {
      if (!section) return 'account';
      if (section === 'appearance') return 'appearance';
      if (section === 'workspace' || section === 'enterprise' || section === 'ocr' || section === 'api') {
        return isStaff ? 'workspace' : 'account';
      }
      return 'account';
    },
    [isStaff],
  );

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => resolveTab(initialSection));
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    if (initialSection) {
      setActiveTab(resolveTab(initialSection));
    }
  }, [initialSection, resolveTab]);

  // Enterprise profile state (loaded only for staff)
  const [org, setOrg] = useState<OrganizationRecord | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(isStaff);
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
    if (!isStaff) {
      setLoadingOrg(false);
      return;
    }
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
  }, [isStaff]);

  useEffect(() => {
    void loadOrg();
  }, [loadOrg]);

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const errs: { name?: string; taxCode?: string } = {};
    if (orgName.trim().length < 2) {
      errs.name = bi('Tên doanh nghiệp cần tối thiểu 2 ký tự.', 'Company name must be at least 2 characters.');
    }
    if (!MST_REGEX.test(orgTaxCode.trim())) {
      errs.taxCode = bi(
        'Mã số thuế phải gồm 10 chữ số (hoặc 10-3 chữ số).',
        'Tax ID must have 10 digits (or 10-3 branch digits).',
      );
    }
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
      onNotice(bi('Đã cập nhật thông tin doanh nghiệp.', 'Enterprise details updated.'));
    } catch (err) {
      onNotice(
        (err as Error).message ||
          bi('Không thể cập nhật thông tin doanh nghiệp.', 'Could not update enterprise details.'),
      );
    } finally {
      setSavingOrg(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    const errs: { current?: string; next?: string; confirm?: string } = {};
    if (currentPassword.length < 8) {
      errs.current = bi(
        'Vui lòng nhập mật khẩu hiện tại (tối thiểu 8 ký tự).',
        'Enter your current password (at least 8 characters).',
      );
    }
    if (newPassword.length < 12) {
      errs.next = bi('Mật khẩu mới cần tối thiểu 12 ký tự.', 'New password must be at least 12 characters.');
    }
    if (newPassword !== confirmPassword) {
      errs.confirm = bi('Mật khẩu xác nhận không khớp.', 'Password confirmation does not match.');
    }
    setPwErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setChangingPass(true);
    try {
      await changeMyPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwErrors({});
      onNotice(bi('Đã đổi mật khẩu thành công.', 'Password changed successfully.'));
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể đổi mật khẩu.', 'Could not update password.'));
    } finally {
      setChangingPass(false);
    }
  };

  const navItems: Array<{
    id: SettingsTabId;
    label: string;
    desc: string;
    icon: typeof UserCheck;
  }> = [
    {
      id: 'account',
      label: bi('Tài khoản & Bảo mật', 'Account & Security'),
      desc: bi('Hồ sơ & đổi mật khẩu', 'Profile & password'),
      icon: UserCheck,
    },
    {
      id: 'appearance',
      label: bi('Giao diện & Ngôn ngữ', 'Appearance & Language'),
      desc: bi('Sáng/Tối & VI/EN', 'Theme & VI/EN locale'),
      icon: Palette,
    },
    ...(isStaff
      ? [
          {
            id: 'workspace' as const,
            label: bi('Doanh nghiệp & Hệ thống', 'Enterprise & System'),
            desc: bi('MST, ngưỡng OCR & API', 'Tax ID, OCR & API'),
            icon: Building2,
          },
        ]
      : []),
  ];

  const initial = session.fullName.trim().charAt(0).toUpperCase() || 'V';
  const roleLabel = getRoleLabel(session.role, locale);
  const pwLongEnough = newPassword.length >= 12;
  const pwMatches = confirmPassword.length > 0 && newPassword === confirmPassword;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="settings"
        title={bi('Cài đặt', 'Settings')}
        subtitle={bi(
          'Quản lý tài khoản, giao diện, ngôn ngữ hiển thị và cấu hình đối chiếu doanh nghiệp',
          'Manage your account, appearance, display language and enterprise verification settings',
        )}
      />

      <div className="page-block-enter mx-auto grid w-full max-w-[1600px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:px-8">
        {/* Consolidated 3-Tab Settings Sidebar with High-Contrast Primary Active Pill */}
        <nav aria-label={bi('Danh mục cài đặt', 'Settings categories')} className="lg:sticky lg:top-6 lg:self-start">
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 lg:flex-col">
            {navItems.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <li key={item.id} className="min-w-[180px] flex-1 lg:min-w-0">
                  <button
                    type="button"
                    data-testid={`settings-tab-${item.id}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={cn(
                      'relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors active:scale-[0.99]',
                      active
                        ? 'text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={prefersReducedMotion ? undefined : 'settings-nav-pill'}
                        transition={UI_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl bg-primary shadow-sm"
                      />
                    )}
                    <Icon className="relative z-10 size-4 shrink-0" aria-hidden="true" />
                    <span className="relative z-10 min-w-0 flex-1">
                      <span className={cn('block truncate text-[13.5px]', active ? 'font-semibold' : 'font-medium')}>
                        {item.label}
                      </span>
                      <span
                        className={cn(
                          'hidden truncate text-[11.5px] lg:block',
                          active ? 'text-primary-foreground/75' : 'text-muted-foreground/80',
                        )}
                      >
                        {item.desc}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Main Settings Content */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={VIEW_TRANSITION}
            className="min-w-0 space-y-5"
          >
            {activeTab === 'account' && (
              <div className="grid gap-5 xl:grid-cols-12">
                {/* Profile Overview Card */}
                <Card className="p-5 sm:p-6 xl:col-span-5">
                  <div className="flex items-start gap-3.5 border-b border-border pb-4">
                    <span
                      className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#102f28] text-[17px] font-bold text-[#f8f7f2] ring-1 ring-[#89ddb4]/30 dark:bg-[#174035]"
                      aria-hidden="true"
                    >
                      {initial}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="m-0 truncate text-[16px] font-semibold text-foreground">{session.fullName}</h2>
                        <Badge variant="secondary">{roleLabel}</Badge>
                      </div>
                      <p className="m-0 mt-1 text-[13px] text-muted-foreground">
                        {bi(
                          'Tài khoản đã xác thực trong không gian doanh nghiệp.',
                          'Authenticated account within your enterprise workspace.',
                        )}
                      </p>
                    </div>
                  </div>

                  <dl className="m-0 mt-4 grid gap-3 text-[13.5px]">
                    <div className="rounded-xl border border-border bg-background p-3.5">
                      <dt className="text-[12px] text-muted-foreground">
                        {bi('Email đăng nhập', 'Sign-in email')}
                      </dt>
                      <dd className="m-0 mt-1 flex items-center justify-between gap-2 font-mono text-foreground">
                        <span className="truncate">{session.email}</span>
                        <CopyButton value={session.email} label={bi('Sao chép email', 'Copy email')} compact />
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-background p-3.5">
                      <dt className="text-[12px] text-muted-foreground">
                        {bi('Doanh nghiệp', 'Organization')}
                      </dt>
                      <dd className="m-0 mt-1 font-semibold text-foreground">{session.organizationName}</dd>
                    </div>
                    <div className="rounded-xl border border-border bg-background p-3.5">
                      <dt className="text-[12px] text-muted-foreground">{bi('Vai trò', 'Role')}</dt>
                      <dd className="m-0 mt-1 font-semibold text-foreground">{roleLabel}</dd>
                    </div>
                  </dl>
                </Card>

                {/* Password & Security Card */}
                <Card className="p-5 sm:p-6 xl:col-span-7">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                        <KeyRound className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="m-0 text-[16px] font-semibold text-foreground">
                          {bi('Đổi mật khẩu', 'Change Password')}
                        </h2>
                        <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                          {bi(
                            'Dùng mật khẩu mạnh tối thiểu 12 ký tự để bảo vệ tài khoản thanh toán.',
                            'Use a strong password of at least 12 characters to protect payment approvals.',
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPasswords(v => !v)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      {showPasswords ? (
                        <EyeOff className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{showPasswords ? bi('Ẩn mật khẩu', 'Hide passwords') : bi('Hiện mật khẩu', 'Show passwords')}</span>
                    </button>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
                    <div className="space-y-1.5">
                      <Label htmlFor="pw-current" className="text-[13px]">
                        {bi('Mật khẩu hiện tại', 'Current password')}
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

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="pw-new" className="text-[13px]">
                            {bi('Mật khẩu mới', 'New password')}
                          </Label>
                          <span
                            className={cn(
                              'font-mono text-[12px] tabular-nums',
                              pwLongEnough ? 'font-semibold text-emerald' : 'text-muted-foreground',
                            )}
                          >
                            {newPassword.length}/12+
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
                          {bi('Xác nhận mật khẩu mới', 'Confirm new password')}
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
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5">
                      <div className="flex flex-wrap items-center gap-3 text-[12px]">
                        <span className={cn('inline-flex items-center gap-1', pwLongEnough ? 'text-emerald' : 'text-muted-foreground')}>
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          <span>{bi('Tối thiểu 12 ký tự', '12+ characters')}</span>
                        </span>
                        <span className={cn('inline-flex items-center gap-1', pwMatches ? 'text-emerald' : 'text-muted-foreground')}>
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          <span>{bi('Khớp mật khẩu xác nhận', 'Confirmation matches')}</span>
                        </span>
                      </div>
                      <Button type="submit" size="sm" loading={changingPass}>
                        {changingPass ? bi('Đang cập nhật…', 'Updating…') : bi('Cập nhật mật khẩu', 'Update password')}
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="space-y-5">
                <Card className="p-5 sm:p-6">
                  <div className="mb-4">
                    <h2 className="m-0 text-[16px] font-semibold text-foreground">
                      {bi('Chế độ giao diện', 'Color Theme')}
                    </h2>
                    <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                      {bi(
                        'Chọn bảng màu Forest & Ink (Sáng), Forest Graphite (Tối) hoặc tự động đồng bộ theo thiết bị.',
                        'Choose Forest & Ink (Light), Forest Graphite (Dark), or sync automatically with your OS.',
                      )}
                    </p>
                  </div>
                  <ThemeSettingsSection variant="cards" />
                </Card>

                <Card className="p-5 sm:p-6">
                  <div className="mb-4 flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                      <Globe className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="m-0 text-[16px] font-semibold text-foreground">
                        {bi('Ngôn ngữ hiển thị', 'Display Language')}
                      </h2>
                      <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                        {bi(
                          'Chuyển đổi tức thì toàn bộ giao diện, định dạng ngày và nhãn đối chiếu giữa Tiếng Việt và Tiếng Anh.',
                          'Instantly switch the entire interface, date formats, and invoice labels between Vietnamese and English.',
                        )}
                      </p>
                    </div>
                  </div>
                  <LanguageControl
                    variant="segmented"
                    persistServer
                    onChanged={next =>
                      onNotice(
                        next === 'en'
                          ? 'Switched display language to English.'
                          : 'Đã chuyển ngôn ngữ hiển thị sang Tiếng Việt.',
                      )
                    }
                  />
                </Card>
              </div>
            )}

            {activeTab === 'workspace' && isStaff && (
              <div className="space-y-5">
                <div className="grid gap-5 xl:grid-cols-12">
                  {/* Enterprise Legal Profile */}
                  <Card className="p-5 sm:p-6 xl:col-span-6">
                    <div className="mb-4 flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                        <Building2 className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="m-0 text-[16px] font-semibold text-foreground">
                          {bi('Thông tin doanh nghiệp', 'Enterprise Profile')}
                        </h2>
                        <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                          {bi(
                            'Tên pháp lý và MST bên mua dùng để tự động đối chiếu hóa đơn đầu vào.',
                            'Legal name and buyer Tax ID used automatically for incoming invoice matching.',
                          )}
                        </p>
                      </div>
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
                            {bi('Tên doanh nghiệp', 'Company name')}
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
                            {bi('Mã số thuế doanh nghiệp (MST bên mua)', 'Enterprise Tax ID (Buyer MST)')}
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
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {org && (
                            <p className="m-0 font-mono text-[12px] text-muted-foreground">
                              {bi('Mã tổ chức:', 'Org ID:')} {org.id.slice(0, 8)}
                            </p>
                          )}
                          {isAdmin ? (
                            <Button type="submit" size="sm" loading={savingOrg}>
                              {savingOrg ? bi('Đang lưu…', 'Saving…') : bi('Lưu thông tin', 'Save changes')}
                            </Button>
                          ) : (
                            <p className="m-0 text-[12.5px] text-muted-foreground">
                              {bi(
                                'Chỉ Quản trị viên mới có quyền chỉnh sửa.',
                                'Only Admins can edit enterprise details.',
                              )}
                            </p>
                          )}
                        </div>
                      </form>
                    )}
                  </Card>

                  {/* OCR Threshold Card */}
                  <Card className="p-5 sm:p-6 xl:col-span-6">
                    <div className="mb-4 flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                        <SlidersHorizontal className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="m-0 text-[16px] font-semibold text-foreground">
                          {bi('Ngưỡng đối chiếu OCR', 'OCR Verification Threshold')}
                        </h2>
                        <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                          {bi(
                            'Kiểm soát độ nhạy đánh dấu cảnh báo cho các trường trích xuất tự động.',
                            'Control warning sensitivity for automatically extracted invoice fields.',
                          )}
                        </p>
                      </div>
                    </div>
                    <PreferencesSettings onNotice={onNotice} />
                  </Card>
                </div>

                {/* Admin-only OpenAPI Integration Card */}
                {isAdmin && (
                  <Card className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                          <Terminal className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="m-0 text-[15.5px] font-semibold text-foreground">
                            {bi('Tài liệu OpenAPI 3.1 & Tích hợp ERP', 'OpenAPI 3.1 & ERP Integration')}
                          </h2>
                          <div className="mt-1 flex items-center gap-1.5 font-mono text-[12.5px] text-muted-foreground">
                            <span className="truncate">{openApiDocsUrl}</span>
                            <CopyButton
                              value={openApiDocsUrl}
                              label={bi('Sao chép đường dẫn OpenAPI', 'Copy OpenAPI URL')}
                              compact
                            />
                          </div>
                        </div>
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <a href={openApiDocsUrl} target="_blank" rel="noreferrer">
                          <span>{bi('Mở tài liệu API', 'Open API Docs')}</span>
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                      </Button>
                    </div>
                  </Card>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
