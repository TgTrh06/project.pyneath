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
  ShieldCheck,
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
  CopyButton,
  FieldError,
  FolderTabsCard,
  Input,
  Label,
  Skeleton,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { LanguageControl, useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { getRoleLabel } from '../../shared/lib/format';
import { VIEW_TRANSITION } from '../../shared/lib/motion';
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
  const [tolerancePct, setTolerancePct] = useState('2');
  const [toleranceVnd, setToleranceVnd] = useState('50000');
  const [selfApproveMaxVnd, setSelfApproveMaxVnd] = useState('0');
  const [enforceSoD, setEnforceSoD] = useState(false);
  const [orgErrors, setOrgErrors] = useState<{ name?: string; taxCode?: string }>({});
  const [savingOrg, setSavingOrg] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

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
      const pol = res.organization.approvalPolicy;
      if (pol) {
        setTolerancePct(String(pol.tolerancePct ?? 2));
        setToleranceVnd(String(pol.toleranceVnd ?? 50000));
        setSelfApproveMaxVnd(String(pol.accountantSelfApproveMaxVnd ?? 0));
        setEnforceSoD(Boolean(pol.enforceSeparationOfDuties));
      }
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

  const handleSavePolicy = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingPolicy(true);
    try {
      const res = await updateOrganization({
        name: orgName.trim() || session.organizationName,
        taxCode: orgTaxCode.trim() || org?.taxCode || '0101245486',
        approvalPolicy: {
          tolerancePct: Math.max(0, Math.min(20, Number.parseFloat(tolerancePct) || 0)),
          toleranceVnd: Math.max(0, Math.min(10_000_000, Number.parseInt(toleranceVnd, 10) || 0)),
          accountantSelfApproveMaxVnd: Math.max(0, Number.parseInt(selfApproveMaxVnd, 10) || 0),
          enforceSeparationOfDuties: enforceSoD,
        },
      });
      setOrg(res.organization);
      onNotice(bi('Đã lưu chính sách phê duyệt & dung sai đối chiếu.', 'Approval policy & tolerances saved.'));
    } catch (err) {
      onNotice(
        (err as Error).message ||
          bi('Không thể lưu chính sách phê duyệt.', 'Could not save approval policy.'),
      );
    } finally {
      setSavingPolicy(false);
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

  const navItems = [
    {
      value: 'account' as SettingsTabId,
      label: bi('Tài khoản & Bảo mật', 'Account & Security'),
      icon: <UserCheck className="size-4" aria-hidden="true" />,
    },
    {
      value: 'appearance' as SettingsTabId,
      label: bi('Giao diện & Ngôn ngữ', 'Appearance & Language'),
      icon: <Palette className="size-4" aria-hidden="true" />,
    },
    ...(isStaff
      ? [
          {
            value: 'workspace' as SettingsTabId,
            label: bi('Doanh nghiệp & Hệ thống', 'Enterprise & System'),
            icon: <Building2 className="size-4" aria-hidden="true" />,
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

      <div className="page-block-enter mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        <FolderTabsCard<SettingsTabId>
          ariaLabel={bi('Danh mục cài đặt', 'Settings categories')}
          value={activeTab}
          onChange={setActiveTab}
          items={navItems}
          tabTestIdPrefix="settings-tab"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={VIEW_TRANSITION}
              className="min-w-0"
            >
              {activeTab === 'account' && (
                <div className="grid divide-y divide-border xl:grid-cols-12 xl:divide-x xl:divide-y-0">
                  {/* Left Column: Account Profile Overview */}
                  <div className="p-6 sm:p-8 xl:col-span-5">
                    <div className="flex items-start gap-3.5 border-b border-border pb-5">
                      <span
                        className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#0c2b30] text-[17px] font-bold text-[#f7fbfc] ring-1 ring-[#2ec4d6]/35 dark:bg-[#133c44]"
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

                    <dl className="m-0 mt-5 grid gap-3 text-[13.5px]">
                      <div className="rounded-xl border border-border/80 bg-background/60 p-3.5">
                        <dt className="text-[12px] text-muted-foreground">
                          {bi('Email đăng nhập', 'Sign-in email')}
                        </dt>
                        <dd className="m-0 mt-1 flex items-center justify-between gap-2 font-mono text-foreground">
                          <span className="truncate">{session.email}</span>
                          <CopyButton value={session.email} label={bi('Sao chép email', 'Copy email')} compact />
                        </dd>
                      </div>
                      <div className="rounded-xl border border-border/80 bg-background/60 p-3.5">
                        <dt className="text-[12px] text-muted-foreground">
                          {bi('Doanh nghiệp', 'Organization')}
                        </dt>
                        <dd className="m-0 mt-1 font-semibold text-foreground">{session.organizationName}</dd>
                      </div>
                      <div className="rounded-xl border border-border/80 bg-background/60 p-3.5">
                        <dt className="text-[12px] text-muted-foreground">{bi('Vai trò', 'Role')}</dt>
                        <dd className="m-0 mt-1 font-semibold text-foreground">{roleLabel}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Right Column: Password & Security */}
                  <div className="p-6 sm:p-8 xl:col-span-7">
                    <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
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
                                pwLongEnough ? 'font-semibold text-primary' : 'text-muted-foreground',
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

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                        <div className="flex flex-wrap items-center gap-3 text-[12px]">
                          <span className={cn('inline-flex items-center gap-1', pwLongEnough ? 'text-primary' : 'text-muted-foreground')}>
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            <span>{bi('Tối thiểu 12 ký tự', '12+ characters')}</span>
                          </span>
                          <span className={cn('inline-flex items-center gap-1', pwMatches ? 'text-primary' : 'text-muted-foreground')}>
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            <span>{bi('Khớp mật khẩu xác nhận', 'Confirmation matches')}</span>
                          </span>
                        </div>
                        <Button type="submit" size="sm" loading={changingPass}>
                          {changingPass ? bi('Đang cập nhật…', 'Updating…') : bi('Cập nhật mật khẩu', 'Update password')}
                        </Button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {activeTab === 'appearance' && (
                <div className="divide-y divide-border">
                  <div className="p-6 sm:p-8">
                    <div className="mb-5">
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
                  </div>

                  <div className="p-6 sm:p-8">
                    <div className="mb-5 flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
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
                    <div className="max-w-lg">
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
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'workspace' && isStaff && (
                <div className="divide-y divide-border">
                  <div className="grid divide-y divide-border xl:grid-cols-12 xl:divide-x xl:divide-y-0">
                    {/* Enterprise Legal Profile */}
                    <div className="p-6 sm:p-8 xl:col-span-6">
                      <div className="mb-5 flex items-start gap-2.5">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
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
                    </div>

                    {/* OCR Threshold Section */}
                    <div className="p-6 sm:p-8 xl:col-span-6">
                      <div className="mb-5 flex items-start gap-2.5">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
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
                    </div>
                  </div>

                  {/* Approval Policy & Separation of Duties (SoD) */}
                  <div className="p-6 sm:p-8" data-testid="approval-policy-section">
                    <div className="mb-5 flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                        <ShieldCheck className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="m-0 text-[16px] font-semibold text-foreground">
                          {bi('Chính sách Phê duyệt & Phân tách nhiệm vụ (SoD)', 'Approval Policy & Separation of Duties')}
                        </h2>
                        <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                          {bi(
                            'Cấu hình ngưỡng dung sai đối chiếu tiền (áp dụng đồng thời MIN(% , VND)), hạn mức Kế toán tự duyệt và chế độ kiểm soát nội bộ SoD.',
                            'Configure invoice matching tolerance (strict MIN(% , VND) cap), Accountant self-approval ceiling, and internal SoD enforcement.',
                          )}
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleSavePolicy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="pol-pct" className="text-[13px]">
                          {bi('Dung sai phần trăm tối đa (%)', 'Max percentage tolerance (%)')}
                        </Label>
                        <Input
                          id="pol-pct"
                          type="number"
                          min={0}
                          max={20}
                          step="0.5"
                          value={tolerancePct}
                          onChange={e => setTolerancePct(e.target.value)}
                          disabled={!isAdmin || savingPolicy}
                          className="font-mono tabular-nums"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pol-vnd" className="text-[13px]">
                          {bi('Dung sai tuyệt đối tối đa (VND)', 'Max absolute tolerance (VND)')}
                        </Label>
                        <Input
                          id="pol-vnd"
                          type="number"
                          min={0}
                          max={10000000}
                          step={1000}
                          value={toleranceVnd}
                          onChange={e => setToleranceVnd(e.target.value)}
                          disabled={!isAdmin || savingPolicy}
                          className="font-mono tabular-nums"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pol-self" className="text-[13px]">
                          {bi('Hạn mức Kế toán tự duyệt (VND · 0 = tắt)', 'Accountant self-approve cap (VND · 0 = off)')}
                        </Label>
                        <Input
                          id="pol-self"
                          type="number"
                          min={0}
                          step={100000}
                          value={selfApproveMaxVnd}
                          onChange={e => setSelfApproveMaxVnd(e.target.value)}
                          disabled={!isAdmin || savingPolicy}
                          className="font-mono tabular-nums"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background/60 p-4 sm:col-span-2 lg:col-span-3">
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={enforceSoD}
                            onChange={e => setEnforceSoD(e.target.checked)}
                            disabled={!isAdmin || savingPolicy}
                            className="mt-1 size-4 cursor-pointer accent-[var(--primary)]"
                          />
                          <span className="text-[13px]">
                            <strong className="block font-semibold text-foreground">
                              {bi(
                                'Bật Phân tách nhiệm vụ (Separation of Duties)',
                                'Enforce Separation of Duties (SoD)',
                              )}
                            </strong>
                            <span className="text-muted-foreground">
                              {bi(
                                'Chặn người gửi đề xuất phê duyệt tự phê duyệt cùng khoản chi đó. Mặc định tắt ở chế độ Demo 1 quản trị viên.',
                                'Blocks the proposer from approving the same expense. Disabled by default for single-admin Demo convenience.',
                              )}
                            </span>
                          </span>
                        </label>
                        {isAdmin && (
                          <Button type="submit" size="sm" loading={savingPolicy}>
                            {savingPolicy ? bi('Đang lưu…', 'Saving…') : bi('Lưu chính sách', 'Save policy')}
                          </Button>
                        )}
                      </div>
                    </form>
                  </div>

                  {/* Admin-only OpenAPI Integration Footer Row */}
                  {isAdmin && (
                    <div className="bg-background/40 p-6 sm:px-8">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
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
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </FolderTabsCard>
      </div>
    </section>
  );
}
