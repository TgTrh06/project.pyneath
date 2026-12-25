import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type {
  DemoAccountDescriptor,
  DemoEvaluateResponse,
  DemoSampleDescriptor,
  DemoSandboxResponse,
} from '@verune/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  FileCode2,
  FileImage,
  FileText,
  FlaskConical,
  Loader2,
  LogIn,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { expensesApi } from '../../shared/api/expenses';
import { login } from '../../shared/auth/auth';
import { VeruneLogo } from '../../shared/components/brand/BrandMark';
import { ActionMorphPill, type ActionMorphStatus } from '../../shared/components/ui/action-morph-pill';
import { CopyButton } from '../../shared/components/ui/copy-button';
import { FileDropzone } from '../../shared/components/ui/file-dropzone';
import { SlowLoadingNotice, useSlowLoading } from '../../shared/components/ui/loading-feedback';
import {
  getDemoSampleCopy,
  getFraudCodeLabel,
  getFraudFlagMessage,
  getMismatchReasonMessage,
  LanguageControl,
  useI18n,
} from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { formatVnd, getRoleLabel } from '../../shared/lib/format';
import { SOFT_EASE } from '../../shared/lib/motion';

const CATEGORY_META: Record<
  DemoSampleDescriptor['category'],
  { labelVi: string; labelEn: string; className: string }
> = {
  clean: {
    labelVi: 'Khớp chuẩn',
    labelEn: 'Clean Match',
    className: 'border-[#89ddb4]/30 bg-[#143528]/85 text-[#9ee7c3]',
  },
  mismatch: {
    labelVi: 'Lệch số tiền',
    labelEn: 'Variance',
    className: 'border-[#d3b77a]/35 bg-[#3c2d17]/80 text-[#ffce86]',
  },
  fraud: {
    labelVi: 'Cảnh báo gian lận',
    labelEn: 'Fraud Alert',
    className: 'border-[#ff9da1]/35 bg-[#49252a]/85 text-[#ffadb4]',
  },
};

const LAB_SPRING = {
  duration: 0.24,
  ease: SOFT_EASE,
};

function staggerStyle(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

function SampleIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.includes('xml')) return <FileCode2 className="size-4 text-[#7ce4ee]" aria-hidden="true" />;
  if (mimeType.startsWith('image/')) return <FileImage className="size-4 text-[#d3b77a]" aria-hidden="true" />;
  return <FileText className="size-4 text-[#bccdeb]" aria-hidden="true" />;
}

function formatLabel(mimeType: string): string {
  if (mimeType.includes('xml')) return 'XML';
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('png')) return 'PNG';
  return 'FILE';
}

export function ShowcaseView({
  signedIn,
  defaultSignedInHash = '#overview',
  onNotice,
  onSignedIn,
  onNavigate,
  sharedStage = false,
}: {
  signedIn: boolean;
  defaultSignedInHash?: string;
  onNotice?: (text: string) => void;
  onSignedIn?: () => void;
  onNavigate?: (hash: string) => void;
  sharedStage?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { locale, bi } = useI18n();
  const [samples, setSamples] = useState<DemoSampleDescriptor[]>([]);
  const [presetAccounts, setPresetAccounts] = useState<DemoAccountDescriptor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Isolated sandbox provisioning
  const [sandbox, setSandbox] = useState<DemoSandboxResponse | null>(null);
  const [sandboxStatus, setSandboxStatus] = useState<ActionMorphStatus>('idle');
  const [sandboxError, setSandboxError] = useState('');
  const [loggingInEmail, setLoggingInEmail] = useState<string | null>(null);

  // Interactive 2-column OCR & Fraud lab (+ ephemeral real user upload)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [result, setResult] = useState<DemoEvaluateResponse | null>(null);

  const slowInitial = useSlowLoading(loading, 4000);
  const slowSandbox = useSlowLoading(sandboxStatus === 'loading', 4000);
  const slowEval = useSlowLoading(runningId !== null, 4000);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
  }, []);

  const loadSamples = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sampleRes, cfgRes] = await Promise.all([
        expensesApi.listDemoSamples(),
        expensesApi.getDemoConfig().catch(() => ({ demoMode: false, accounts: [] })),
      ]);
      setSamples(sampleRes.samples);
      if (sampleRes.samples.length > 0) {
        setSelectedId(prev => prev ?? sampleRes.samples[0].id);
      }
      setPresetAccounts(cfgRes.demoMode ? cfgRes.accounts : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bi('Không thể tải danh sách hóa đơn mẫu.', 'Unable to load sample invoices.'),
      );
    } finally {
      setLoading(false);
    }
  }, [bi]);

  useEffect(() => {
    document.title = bi('Sandbox OCR & Tài khoản Demo · Verune', 'OCR Sandbox & Demo Accounts · Verune');
    void loadSamples();
  }, [bi, loadSamples]);

  const handleCreateSandbox = async () => {
    if (sandboxStatus === 'loading') return;
    setSandboxStatus('loading');
    setSandboxError('');
    try {
      const created = await expensesApi.createDemoSandbox();
      setSandbox(created);
      setSandboxStatus('success');
      onNotice?.(
        bi(
          'Đã khởi tạo không gian Demo độc lập với 3 tài khoản vai trò và 6 hồ sơ mẫu.',
          'Provisioned isolated Demo Sandbox with 3 role accounts and 6 seeded invoices.',
        ),
      );
      timersRef.current.push(window.setTimeout(() => setSandboxStatus('idle'), 2600));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : bi('Không thể tạo tài khoản Demo lúc này.', 'Unable to provision Demo Sandbox right now.');
      setSandboxError(msg);
      setSandboxStatus('error');
      onNotice?.(msg);
      timersRef.current.push(window.setTimeout(() => setSandboxStatus('idle'), 2200));
    }
  };

  const handleQuickSignIn = async (acc: DemoAccountDescriptor) => {
    setLoggingInEmail(acc.email);
    try {
      await login({ email: acc.email, password: acc.password });
      onNotice?.(
        bi(
          `Đã đăng nhập ${getRoleLabel(acc.role, locale)}.`,
          `Signed in as ${getRoleLabel(acc.role, locale)}.`,
        ),
      );
      onSignedIn?.();
    } catch (err) {
      onNotice?.(
        err instanceof Error
          ? err.message
          : bi('Đăng nhập nhanh thất bại.', 'Quick sign-in failed.'),
      );
    } finally {
      setLoggingInEmail(null);
    }
  };

  const handleEvaluate = async (sampleId: string) => {
    setSelectedId(sampleId);
    setUploadedFile(null);
    setRunningId(sampleId);
    try {
      const evaluated = await expensesApi.evaluateDemoSample(sampleId);
      setResult(evaluated);
    } catch (err) {
      onNotice?.(
        err instanceof Error
          ? err.message
          : bi('Không thể chạy trích xuất hóa đơn mẫu.', 'Unable to run sample invoice OCR.'),
      );
    } finally {
      setRunningId(null);
    }
  };

  const handleUserUpload = async (file: File) => {
    setUploadedFile(file);
    setSelectedId('user-upload');
    setRunningId('user-upload');
    try {
      const evaluated = await expensesApi.evaluateDemoUpload(file);
      setResult(evaluated);
      onNotice?.(
        bi(
          `Đã trích xuất tệp "${file.name}" trực tiếp trong bộ nhớ (không lưu trữ).`,
          `Parsed "${file.name}" ephemerally in memory (not stored).`,
        ),
      );
    } catch (err) {
      onNotice?.(
        err instanceof Error
          ? err.message
          : bi('Không thể đọc tệp hóa đơn vừa tải lên.', 'Unable to parse uploaded invoice file.'),
      );
    } finally {
      setRunningId(null);
    }
  };

  const go = (hash: string) => {
    if (onNavigate) onNavigate(hash);
    else location.hash = hash.startsWith('#') ? hash : `#${hash}`;
  };

  const activeSample = samples.find(s => s.id === selectedId) ?? samples[0] ?? null;

  return (
    <div
      className={cn(
        'relative min-h-dvh w-full overflow-x-hidden text-[#f4fafb]',
        !sharedStage && 'bg-[#061417]',
      )}
    >
      {!sharedStage && (
        <>
          <img
            src="/login-stage-vero.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 h-full w-full object-cover object-[70%_40%] opacity-42 select-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(12,43,48,0.48)_0%,rgba(6,20,23,0.88)_58%,rgba(4,13,16,0.96)_100%)]"
          />
        </>
      )}

      {/* Frosted Glass Topbar */}
      <header className="sticky top-0 z-30 border-b border-white/12 bg-[#08191e]/88 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <a
            href="#login"
            onClick={e => {
              e.preventDefault();
              go(signedIn ? defaultSignedInHash : 'login');
            }}
            className="inline-flex items-center text-[#f6fafb] no-underline transition-opacity hover:opacity-90"
          >
            <VeruneLogo
              iconClassName="size-7 rounded-lg ring-1 ring-white/15"
              wordmarkClassName="h-[18px] w-auto text-[#f6fafb]"
            />
          </a>

          <div className="flex items-center gap-2.5">
            <LanguageControl variant="glass" />
            {signedIn ? (
              <button
                type="button"
                onClick={() => go(defaultSignedInHash)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#f6fafb] px-4 text-[13.5px] font-semibold text-[#0c2b30] transition-[background-color,transform] duration-150 hover:bg-[#dff6f9] active:scale-[0.985]"
              >
                <span>{bi('Vào không gian làm việc', 'Open Workspace')}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => go('login')}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.06] px-4 text-[13.5px] font-medium text-[#f2fafb] transition-[background-color,border-color,transform] duration-150 hover:border-[#2ec4d6]/55 hover:bg-white/[0.11] active:scale-[0.985]"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>{bi('Đăng nhập doanh nghiệp', 'Enterprise Sign In')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1600px] space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {/* Bento Section 1: Hero + 1-Click Isolated 3-Role Sandbox Generator */}
        <section
          className="auth-stagger relative overflow-hidden rounded-[24px] border border-white/14 shadow-[0_24px_70px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.08)]"
          style={staggerStyle(30)}
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#09181c]/88 backdrop-blur-lg" />
          <div className="relative z-10 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-2.5">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#2ec4d6]/34 bg-[#0d2e35]/85 px-3 py-1 font-mono text-[11.5px] font-medium text-[#7ce4ee]">
                  <FlaskConical className="size-3.5" aria-hidden="true" />
                  <span>{bi('Sandbox trực tuyến · Không cần đăng ký', 'Live Sandbox · No sign-up required')}</span>
                </div>
                <h1 className="m-0 text-2xl leading-tight font-semibold tracking-tight text-balance text-[#f6fafb] sm:text-[28px]">
                  {bi('Tạo tài khoản Demo & Thử nghiệm OCR 8 trường', 'Instant Demo Sandbox & 8-Field OCR Lab')}
                </h1>
                <p className="m-0 text-[14px] leading-relaxed text-[#9cbac1]">
                  {bi(
                    'Khởi tạo ngay một doanh nghiệp mẫu tách biệt kèm đầy đủ 3 vai trò (Quản trị viên, Kế toán, Nhà cung cấp), 6 hồ sơ chi phí đa trạng thái (đã duyệt TT80, chờ duyệt, lệch số tiền, cảnh báo Fraud, quá hạn) và thử nghiệm bộ trích xuất NĐ123 trực tiếp.',
                    'Provision an isolated demo enterprise with all 3 roles (Admin, Accountant, Vendor), 6 rich multi-status invoices (TT80 approved, proposed, variance, fraud alert, overdue), and test Decree 123 OCR live.',
                  )}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
                <ActionMorphPill
                  surface="forest"
                  size="md"
                  status={sandboxStatus}
                  idleLabel={
                    sandbox
                      ? bi('Tạo bộ tài khoản Demo mới', 'Generate New Demo Sandbox')
                      : bi('Tạo tài khoản Demo 1 chạm', 'Create 1-Click Demo Sandbox')
                  }
                  loadingLabel={bi('Đang khởi tạo doanh nghiệp…', 'Provisioning enterprise…')}
                  successLabel={bi('Đã tạo 3 tài khoản!', 'Created 3 accounts!')}
                  errorLabel={bi('Khởi tạo thất bại · Thử lại', 'Failed · Try again')}
                  idleIcon={<Sparkles className="size-4 text-[#0c6b78]" aria-hidden="true" />}
                  onClick={() => void handleCreateSandbox()}
                  data-testid="create-demo-sandbox-btn"
                />
                <span className="text-[12px] text-[#84a6ae]">
                  {bi(
                    'Mật khẩu ngẫu nhiên bảo mật · Đăng nhập 1 chạm ngay bên dưới',
                    'Secure random passwords · 1-click sign-in below',
                  )}
                </span>
              </div>
            </div>

            {slowSandbox && (
              <div className="mt-4">
                <SlowLoadingNotice visible={slowSandbox} />
              </div>
            )}

            {sandboxError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#ff9da1]/35 bg-[#49252a]/75 px-4 py-3 text-[13.5px] text-[#ffd2d6]"
              >
                {sandboxError}
              </div>
            )}

            <AnimatePresence initial={false}>
              {sandbox && (
                <m.div
                  key={sandbox.organizationId}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={LAB_SPRING}
                  data-testid="demo-sandbox-credentials"
                  className="mt-6 space-y-4 border-t border-white/12 pt-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
                    <div className="flex items-center gap-2 font-semibold text-[#f4fafb]">
                      <Building2 className="size-4 text-[#7ce4ee]" aria-hidden="true" />
                      <span>{sandbox.organizationName}</span>
                      <span className="rounded-md border border-white/14 bg-white/[0.05] px-2 py-0.5 font-mono text-[12px] text-[#d3b77a]">
                        {bi('MST', 'Tax ID')} {sandbox.taxCode}
                      </span>
                    </div>
                    <span className="text-[12.5px] text-[#92b4bc]">
                      {bi(
                        `Sẵn ${sandbox.seededVendorsCount} nhà cung cấp · ${sandbox.seededExpensesCount} khoản chi phí mẫu`,
                        `Seeded ${sandbox.seededVendorsCount} vendors · ${sandbox.seededExpensesCount} sample expenses`,
                      )}
                    </span>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    {sandbox.accounts.map(acc => {
                      const busy = loggingInEmail === acc.email;
                      return (
                        <div
                          key={acc.email}
                          className="flex flex-col justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-4 transition-[border-color,background-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[#2ec4d6]/45 hover:bg-white/[0.07]"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-semibold text-[#f6fafb]">
                                {getRoleLabel(acc.role, locale)}
                              </span>
                              <span className="rounded-md border border-[#2ec4d6]/34 bg-[#0d2e35]/85 px-2 py-0.5 font-mono text-[11px] uppercase text-[#7ce4ee]">
                                {acc.role}
                              </span>
                            </div>
                            <div className="space-y-1.5 font-mono text-[12px]">
                              <div className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-[#061417]/75 px-2.5 py-1.5">
                                <span className="truncate text-[#e2f1f4]">{acc.email}</span>
                                <CopyButton value={acc.email} label={bi('Sao chép email', 'Copy email')} compact />
                              </div>
                              <div className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-[#061417]/75 px-2.5 py-1.5">
                                <span className="truncate text-[#a9c7cc]">{acc.password}</span>
                                <CopyButton
                                  value={acc.password}
                                  label={bi('Sao chép mật khẩu', 'Copy password')}
                                  compact
                                />
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={loggingInEmail !== null}
                            onClick={() => void handleQuickSignIn(acc)}
                            className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f6fafb] px-3 text-[13.5px] font-semibold text-[#0c2b30] transition-[background-color,transform] duration-150 hover:bg-[#dff6f9] active:scale-[0.985] disabled:opacity-55"
                          >
                            {busy ? (
                              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <LogIn className="size-4" aria-hidden="true" />
                            )}
                            <span>
                              {busy
                                ? bi('Đang đăng nhập…', 'Signing in…')
                                : bi('Đăng nhập vai trò này', 'Sign in as this role')}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </m.div>
              )}
            </AnimatePresence>

            {!sandbox && presetAccounts.length > 0 && (
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="m-0 mb-2.5 text-[12px] font-medium uppercase tracking-wider text-[#9bb3a7]">
                  {bi('Hoặc đăng nhập nhanh tài khoản Demo dùng chung', 'Or quick sign-in with shared demo accounts')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {presetAccounts.map(acc => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={loggingInEmail !== null}
                      onClick={() => void handleQuickSignIn(acc)}
                      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-white/14 bg-white/[0.05] px-3.5 text-[13px] font-medium text-[#e6f4f7] transition-[border-color,background-color] hover:border-[#2ec4d6]/55 hover:bg-white/[0.1] disabled:opacity-55"
                    >
                      <LogIn className="size-3.5 text-[#7ce4ee]" aria-hidden="true" />
                      <span>{getRoleLabel(acc.role, locale)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Bento Section 2: Interactive 2-Column OCR & Fraud Shield Lab */}
        <section
          className="auth-stagger grid gap-5 lg:grid-cols-[44%_minmax(0,1fr)]"
          style={staggerStyle(140)}
        >
          {/* Left Column: Real User Invoice Upload Dropzone + 4 Sample Invoices Selector */}
          <div
            data-testid="demo-samples-grid"
            className="flex flex-col gap-4 rounded-[24px] border border-white/14 bg-[#09181c]/92 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:p-6"
          >
            <div>
              <h2 className="m-0 text-[17px] font-semibold tracking-tight text-[#f8f7f2]">
                {bi('Phòng Lab OCR & Fraud Shield', 'OCR & Fraud Shield Lab')}
              </h2>
              <p className="m-0 mt-0.5 text-[13px] text-[#9eb6aa]">
                {bi(
                  'Kéo thả hóa đơn XML/PDF/ảnh thật của bạn hoặc chọn 1 trong 4 mẫu NĐ123 bên dưới.',
                  'Drop your own XML/PDF/image invoice or pick any of the 4 Decree 123 samples below.',
                )}
              </p>
            </div>

            {/* Ephemeral User Invoice Dropzone */}
            <FileDropzone
              compact
              data-testid="demo-upload-dropzone"
              file={uploadedFile}
              loading={runningId === 'user-upload'}
              onFileSelect={file => void handleUserUpload(file)}
              onClear={() => setUploadedFile(null)}
              onError={msg => onNotice?.(msg)}
              title={bi('Thử kéo thả hóa đơn thật của bạn (XML / PDF / Ảnh)', 'Drop your own invoice (XML / PDF / Image)')}
              subtitle={bi(
                'Quét tạm thời trong bộ nhớ — không lưu vào cơ sở dữ liệu',
                'Scanned ephemerally in memory — never stored on disk or DB',
              )}
              className="border-white/20 bg-white/[0.04] text-[#f4fafb] hover:border-[#2ec4d6]/60 hover:bg-white/[0.08]"
            />

            {slowInitial && <SlowLoadingNotice visible={slowInitial} onRetry={() => void loadSamples()} />}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#ff9da1]/35 bg-[#49252a]/75 p-3.5 text-[13px] text-[#ffd2d6]"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="skeleton-shimmer h-4 w-40 rounded-md bg-white/10" />
                    <div className="skeleton-shimmer mt-2 h-3 w-full rounded-md bg-white/10" />
                    <div className="skeleton-shimmer mt-3 h-8 w-32 rounded-lg bg-white/10" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {samples.map(sample => {
                  const cat = CATEGORY_META[sample.category];
                  const copy = getDemoSampleCopy(sample, locale);
                  const isSelected = activeSample?.id === sample.id && selectedId !== 'user-upload';
                  const isRunning = runningId === sample.id;
                  return (
                    <div
                      key={sample.id}
                      className={cn(
                        'relative rounded-2xl border p-4 transition-colors',
                        isSelected
                          ? 'border-[#2ec4d6]/50 bg-white/[0.08]'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/22 hover:bg-white/[0.055]',
                      )}
                    >
                      {isSelected && (
                        <m.span
                          layoutId={prefersReducedMotion ? undefined : 'demo-sample-highlight'}
                          transition={LAB_SPRING}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-[#2ec4d6]/55"
                        />
                      )}
                      <div className="relative z-10 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(sample.id)}
                            className="inline-flex cursor-pointer items-center gap-2 text-left text-[14px] font-semibold text-[#f8f7f2] hover:text-[#7ce4ee]"
                          >
                            <SampleIcon mimeType={sample.mimeType} />
                            <span>{copy.title}</span>
                          </button>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium',
                              cat.className,
                            )}
                          >
                            {locale === 'en' ? cat.labelEn : cat.labelVi}
                          </span>
                        </div>
                        <p className="m-0 text-[13px] leading-relaxed text-[#a8beb3]">{copy.subtitle}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="font-mono text-[12px] text-[#d3b77a] tabular-nums">
                            {formatLabel(sample.mimeType)} · {formatVnd(sample.expectedTotalVnd, locale)}
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={expensesApi.downloadDemoSampleUrl(sample.id)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 text-[12px] font-medium text-[#cfe2d8] no-underline hover:border-white/25 hover:text-white"
                            >
                              <Download className="size-3.5" aria-hidden="true" />
                              <span>{bi('Tải tệp', 'Download')}</span>
                            </a>
                            <button
                              type="button"
                              disabled={runningId !== null}
                              onClick={() => void handleEvaluate(sample.id)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2ec4d6] px-3 text-[12.5px] font-semibold text-[#052026] transition-[background-color,transform] duration-150 hover:bg-[#4dd2e2] active:scale-[0.98] disabled:opacity-55"
                            >
                              {isRunning ? (
                                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Play className="size-3.5" aria-hidden="true" />
                              )}
                              <span>{isRunning ? bi('Đang quét…', 'Scanning…') : bi('Chạy OCR', 'Run OCR')}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Live OCR 8-Field, Line Items, Signature & Fraud Shield Result Panel */}
          <div className="flex flex-col rounded-[24px] border border-white/14 bg-[#09181c]/92 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4.5 text-[#7ce4ee]" aria-hidden="true" />
                <h2 className="m-0 text-[17px] font-semibold tracking-tight text-[#f8f7f2]">
                  {bi('Kết quả trích xuất 8 trường & Fraud Shield', '8-Field Extraction & Fraud Shield Results')}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                {result?.taxAuthorityCode && (
                  <span className="rounded-full border border-[#89ddb4]/35 bg-[#143528]/80 px-2.5 py-0.5 font-mono text-[11px] text-[#9ee7c3]">
                    MCCQT
                  </span>
                )}
                {result && (
                  <span className="rounded-full border border-white/14 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11.5px] text-[#d3b77a]">
                    {result.extractionProvider}
                  </span>
                )}
              </div>
            </div>

            {slowEval && (
              <div className="mb-4">
                <SlowLoadingNotice visible={slowEval} />
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              {runningId ? (
                <m.div
                  key="eval-loading"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={LAB_SPRING}
                  className="my-auto space-y-4 py-8"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center justify-center gap-2.5 text-[14px] font-medium text-[#7ce4ee]">
                    <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                    <span>
                      {bi(
                        'Đang trích xuất 8 trường NĐ123 & quét 5 luật Fraud Shield…',
                        'Extracting 8 Decree 123 fields & scanning 5 Fraud Shield rules…',
                      )}
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="skeleton-shimmer h-14 rounded-xl bg-white/[0.06]" />
                    ))}
                  </div>
                </m.div>
              ) : result ? (
                <m.div
                  key={`eval-${result.sample.id}-${result.sample.filename}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={LAB_SPRING}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-3">
                    <div>
                      <div className="text-[14px] font-semibold text-[#f8f7f2]">
                        {getDemoSampleCopy(result.sample, locale).title}
                      </div>
                      <div className="font-mono text-[12px] text-[#9eb6aa]">{result.sample.filename}</div>
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold',
                        result.matchStatus === 'matched' && result.fraudFindings.length === 0
                          ? 'border-[#89ddb4]/40 bg-[#143528] text-[#9ee7c3]'
                          : 'border-[#ff9da1]/40 bg-[#49252a] text-[#ffadb4]',
                      )}
                    >
                      {result.matchStatus === 'matched' && result.fraudFindings.length === 0 ? (
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="size-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {result.fraudFindings.length > 0
                          ? bi(
                              `${result.fraudFindings.length} cảnh báo Fraud Shield`,
                              `${result.fraudFindings.length} Fraud Shield alerts`,
                            )
                          : result.matchStatus === 'matched'
                            ? bi('Khớp toàn bộ 8 trường', 'All 8 fields matched')
                            : bi(
                                `Lệch ${result.mismatchReasons.length} trường`,
                                `${result.mismatchReasons.length} field variances`,
                              )}
                      </span>
                    </span>
                  </div>

                  {/* 8 Extracted Fields Grid with per-field OCR confidence pills */}
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {[
                      { key: 'invoiceNumber', label: bi('Số hóa đơn', 'Invoice No.'), value: result.extractedFields.invoiceNumber || '—' },
                      { key: 'invoiceSeries', label: bi('Ký hiệu hóa đơn', 'Series'), value: result.extractedFields.invoiceSeries || '—' },
                      { key: 'issueDate', label: bi('Ngày lập', 'Issue Date'), value: result.extractedFields.issueDate || '—' },
                      { key: 'sellerTaxCode', label: bi('MST bên bán', 'Seller Tax ID'), value: result.extractedFields.sellerTaxCode || '—' },
                      { key: 'buyerTaxCode', label: bi('MST bên mua', 'Buyer Tax ID'), value: result.extractedFields.buyerTaxCode || '—' },
                      { key: 'subtotalVnd', label: bi('Tiền trước thuế', 'Subtotal'), value: formatVnd(result.extractedFields.subtotalVnd, locale) },
                      { key: 'vatAmountVnd', label: bi('Thuế GTGT', 'VAT Amount'), value: formatVnd(result.extractedFields.vatAmountVnd, locale) },
                      { key: 'totalVnd', label: bi('Tổng thanh toán', 'Grand Total'), value: formatVnd(result.extractedFields.totalVnd, locale) },
                    ].map(row => {
                      const conf = result.fieldConfidences?.[row.key];
                      const confPct = typeof conf === 'number' ? Math.round(conf * 100) : null;
                      return (
                        <div
                          key={row.key}
                          className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[12px] text-[#9bb3a7]">
                            <span>{row.label}</span>
                            {confPct !== null && (
                              <span
                                className={cn(
                                  'rounded px-1.5 py-0.5 font-mono text-[10.5px]',
                                  confPct >= 85
                                    ? 'bg-[#143528]/80 text-[#9ee7c3]'
                                    : 'bg-[#3c2d17]/80 text-[#ffce86]',
                                )}
                              >
                                {confPct}%
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[13.5px] font-semibold text-[#f4faf6] tabular-nums">
                            {row.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Extracted Line Items Preview when available */}
                  {result.lineItems && result.lineItems.length > 0 && (
                    <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5">
                      <div className="mb-2 text-[12.5px] font-semibold text-[#d7edf0]">
                        {bi(
                          `Chi tiết hàng hóa / dịch vụ (${result.lineItems.length} dòng)`,
                          `Extracted Line Items (${result.lineItems.length})`,
                        )}
                      </div>
                      <div className="divide-y divide-white/10 text-[12.5px]">
                        {result.lineItems.slice(0, 6).map(item => (
                          <div key={item.lineNo} className="flex items-center justify-between gap-2 py-1.5">
                            <span className="truncate text-[#e6f4f7]">
                              {item.lineNo}. {item.description} ({item.quantity} {item.unit})
                            </span>
                            <span className="shrink-0 font-mono text-[#7ce4ee] tabular-nums">
                              {formatVnd(item.lineTotalVnd, locale)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Mismatch Reasons */}
                  {result.mismatchReasons.length > 0 && (
                    <div className="space-y-2 rounded-2xl border border-[#d3b77a]/35 bg-[#3c2d17]/45 p-4">
                      <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#ffce86]">
                        <AlertTriangle className="size-4" aria-hidden="true" />
                        <span>
                          {bi('Điểm lệch dữ liệu', 'Data Variances')} ({result.mismatchReasons.length})
                        </span>
                      </div>
                      <ul className="m-0 list-disc space-y-1 pl-5 text-[13px] text-[#f4dfc0]">
                        {result.mismatchReasons.map((reason, idx) => (
                          <li key={`${reason.code}-${idx}`}>{getMismatchReasonMessage(reason, locale)}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Fraud Shield Findings */}
                  {result.fraudFindings.length > 0 && (
                    <div className="space-y-2 rounded-2xl border border-[#ff9da1]/35 bg-[#49252a]/55 p-4">
                      <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#ffadb4]">
                        <ShieldAlert className="size-4" aria-hidden="true" />
                        <span>
                          {bi('Cảnh báo Fraud Shield', 'Fraud Shield Alerts')} ({result.fraudFindings.length})
                        </span>
                      </div>
                      <div className="space-y-2">
                        {result.fraudFindings.map((flag, idx) => (
                          <div
                            key={`${flag.code}-${idx}`}
                            className="rounded-xl border border-white/10 bg-[#07161a]/75 px-3.5 py-2.5 text-[13px]"
                          >
                            <div className="flex items-center justify-between gap-2 font-semibold text-[#ffd2d6]">
                              <span>{locale === 'en' ? getFraudCodeLabel(flag.code, locale) : flag.titleVi}</span>
                              <span className="font-mono text-[11px] uppercase text-[#ffadb4]">
                                {flag.severity}
                              </span>
                            </div>
                            <p className="m-0 mt-1 text-[#d8b8bc]">{getFraudFlagMessage(flag, locale)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </m.div>
              ) : (
                <m.div
                  key="eval-empty"
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="my-auto flex flex-col items-center justify-center gap-3 py-12 text-center"
                >
                  <div className="grid size-14 place-items-center rounded-2xl border border-white/12 bg-white/[0.04] text-[#7ce4ee]">
                    <FlaskConical className="size-6" aria-hidden="true" />
                  </div>
                  <div className="max-w-sm space-y-1">
                    <p className="m-0 text-[15px] font-semibold text-[#f6fafb]">
                      {bi('Sẵn sàng chạy thử OCR & Fraud Shield', 'Ready to test OCR & Fraud Shield')}
                    </p>
                    <p className="m-0 text-[13.5px] leading-relaxed text-[#9cbac1]">
                      {bi(
                        'Kéo thả hóa đơn XML/PDF/ảnh thật hoặc bấm nút Chạy OCR trên bất kỳ hóa đơn mẫu nào bên trái để xem hệ thống trích xuất 8 trường NĐ123 và phát hiện gian lận theo thời gian thực.',
                        'Drop your own invoice or click Run OCR on any sample on the left to extract 8 Decree 123 fields and detect fraud in real time.',
                      )}
                    </p>
                  </div>
                  {activeSample && (
                    <button
                      type="button"
                      onClick={() => void handleEvaluate(activeSample.id)}
                      className="mt-1 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#2ec4d6] px-5 text-[13.5px] font-semibold text-[#052026] transition-[background-color,transform] hover:bg-[#4dd2e2] active:scale-[0.985]"
                    >
                      <Play className="size-3.5" aria-hidden="true" />
                      <span>{bi('Chạy thử mẫu đầu tiên', 'Run first sample')}</span>
                    </button>
                  )}
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </main>
    </div>
  );
}
