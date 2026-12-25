import { useEffect, useState, type FormEvent } from 'react';
import { credentialsSchema, type DemoAccountDescriptor } from '@verune/contracts';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileScan,
  FlaskConical,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { expensesApi } from '../../shared/api/expenses';
import { isAuthConfigured, login } from '../../shared/auth/auth';
import { VeruneLogo } from '../../shared/components/brand/BrandMark';
import { Button, ErrorMessage, FieldError, Input, Label } from '../../shared/components/ui';
import { ROLE_LABELS } from '../../shared/lib/format';
import { ThemeToggle } from '../../shared/theme/ThemeSelect';

const PILLARS = [
  {
    icon: FileScan,
    title: 'Trích xuất 8 trường hóa đơn NĐ123',
    desc: 'Đọc tự động XML, PDF và ảnh scan; phát hiện chênh lệch tiền hàng, thuế GTGT và mã số thuế ngay lập tức.',
  },
  {
    icon: ShieldAlert,
    title: 'Fraud Shield luôn hoạt động',
    desc: 'Kiểm tra chữ ký số <DSCKS>, checksum MST mod-11, công thức VAT, trùng lặp SHA-256 và Watchlist rủi ro.',
  },
  {
    icon: KeyRound,
    title: 'Sổ nhật ký kiểm toán SHA-256',
    desc: 'Mọi thao tác tải lên, chỉnh sửa và phê duyệt đều nối chuỗi băm chống sửa đổi, xác minh toàn vẹn một chạm.',
  },
] as const;

function validateEmail(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Vui lòng nhập email doanh nghiệp.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Định dạng email chưa hợp lệ.';
  return '';
}

function validatePassword(raw: string): string {
  if (!raw) return 'Vui lòng nhập mật khẩu.';
  if (raw.length < 8) return 'Mật khẩu cần tối thiểu 8 ký tự.';
  return '';
}

export function AuthView({
  onSuccess,
  connectionError,
  onRetry,
  onNavigate,
  onPrefetch,
}: {
  onSuccess: () => void;
  connectionError?: string;
  onRetry?: () => void;
  onNavigate?: (hash: string) => void;
  onPrefetch?: (hash: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountDescriptor[]>([]);

  useEffect(() => {
    document.title = 'Đăng nhập · Verune';
    let active = true;
    expensesApi
      .getDemoConfig()
      .then(cfg => {
        if (active && cfg.demoMode && Array.isArray(cfg.accounts)) {
          setDemoAccounts(cfg.accounts);
        }
      })
      .catch(() => {
        // Optional demo quick-login hints.
      });
    return () => {
      active = false;
    };
  }, []);

  const emailError = touched.email ? validateEmail(email) : '';
  const passwordError = touched.password ? validatePassword(password) : '';

  const performLogin = async (creds: { email: string; password: string }) => {
    setError('');
    const parsed = credentialsSchema.safeParse(creds);
    if (!parsed.success) {
      setTouched({ email: true, password: true });
      return;
    }
    setSubmitting(true);
    try {
      await login(parsed.data);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập lúc này.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    if (eErr || pErr) return;
    void performLogin({ email: email.trim(), password });
  };

  const openDemo = () => onNavigate?.('demo');
  const prefetchDemo = () => onPrefetch?.('demo');

  return (
    <div className="grid min-h-dvh bg-background text-foreground lg:grid-cols-[1.12fr_minmax(0,1fr)]">
      {/* Left Column: Forest & Ink Mini Landing Showcase (Desktop first, Mobile below login) */}
      <aside className="order-2 flex flex-col justify-between bg-sidebar px-6 py-8 text-sidebar-foreground sm:px-10 lg:order-1 lg:px-12 lg:py-10">
        <div className="hidden items-center justify-between lg:flex">
          <a
            href="#login"
            onClick={e => {
              e.preventDefault();
              onNavigate?.('login');
            }}
            className="inline-flex items-center text-sidebar-foreground no-underline"
          >
            <VeruneLogo
              iconClassName="size-7 rounded-lg ring-1 ring-white/15"
              wordmarkClassName="h-3.5 w-auto text-sidebar-foreground"
            />
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar-hover/80 px-2.5 py-1 font-mono text-[11px] text-brass">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>NĐ123 · Fraud Shield · SHA-256</span>
          </span>
        </div>

        <div className="my-auto max-w-xl space-y-6 py-4 lg:py-8">
          <div className="space-y-3">
            <p className="m-0 font-mono text-[11px] font-medium uppercase tracking-widest text-brass">
              Nền tảng kiểm soát chi phí &amp; hóa đơn doanh nghiệp
            </p>
            <h1 className="m-0 text-2xl font-semibold tracking-tight text-sidebar-foreground sm:text-3xl lg:text-[32px] lg:leading-[1.2]">
              Đối chiếu hóa đơn tự động, minh bạch đến từng bản ghi kiểm toán.
            </h1>
            <p className="m-0 text-sm leading-relaxed text-sidebar-muted">
              Verune hợp nhất quy trình giao khoản chi, nhận hóa đơn điện tử từ nhà cung cấp, quét rủi ro gian lận và phê duyệt tập trung trong một không gian duy nhất của doanh nghiệp.
            </p>
          </div>

          {/* Compact Pipeline Preview Card */}
          <div className="rounded-xl border border-sidebar-border bg-sidebar-hover/65 p-4 backdrop-blur-xs">
            <div className="mb-2.5 flex items-center justify-between text-[11px] text-sidebar-muted">
              <span className="font-medium text-sidebar-foreground">Luồng kiểm soát tự động</span>
              <span className="font-mono text-brass">v1 → OCR → Audit Chain</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { step: '01 · Nộp hóa đơn', status: 'XML / PDF / PNG', ok: true },
                { step: '02 · Đối chiếu 8 trường', status: 'Khớp tự động', ok: true },
                { step: '03 · Fraud & SHA-256', status: 'Đã niêm phong', ok: true },
              ].map(node => (
                <div
                  key={node.step}
                  className="rounded-lg border border-sidebar-border/80 bg-sidebar/70 px-3 py-2 text-xs"
                >
                  <div className="font-mono text-[10px] text-sidebar-muted">{node.step}</div>
                  <div className="mt-1 flex items-center gap-1.5 font-medium text-sidebar-foreground">
                    <CheckCircle2 className="size-3.5 shrink-0 text-[#89ddb4]" aria-hidden="true" />
                    <span className="truncate">{node.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Product Pillars */}
          <ul className="m-0 grid list-none gap-3.5 p-0">
            {PILLARS.map(pillar => {
              const Icon = pillar.icon;
              return (
                <li key={pillar.title} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-sidebar-border bg-sidebar-hover text-brass">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-sidebar-foreground">{pillar.title}</div>
                    <p className="m-0 mt-0.5 text-xs leading-relaxed text-sidebar-muted">{pillar.desc}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Prominent CTA to Demo Sandbox */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={openDemo}
              onMouseEnter={prefetchDemo}
              onFocus={prefetchDemo}
              data-testid="landing-demo-cta"
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#f8f7f2] px-4 text-xs font-semibold text-[#102f28] transition-colors hover:bg-[#e9efeb]"
            >
              <FlaskConical className="size-3.5" aria-hidden="true" />
              <span>Trải nghiệm OCR &amp; Tạo tài khoản Demo</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
            <span className="text-xs text-sidebar-muted">
              Không cần đăng ký · Có sẵn 4 hóa đơn mẫu
            </span>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-sidebar-border/70 pt-4 text-[11px] text-sidebar-muted">
          <span>© 2026 Verune Enterprise</span>
          <span>Bảo mật phiên HttpOnly · CSRF · RBAC 3 vai trò</span>
        </footer>
      </aside>

      {/* Right Column: Crisp Enterprise Login Card (Mobile prioritized first) */}
      <main className="order-1 flex flex-col bg-background lg:order-2">
        <header className="flex items-center justify-between px-4 py-4 sm:px-8">
          <a
            href="#login"
            onClick={e => {
              e.preventDefault();
              onNavigate?.('login');
            }}
            className="inline-flex items-center text-foreground no-underline lg:invisible"
          >
            <VeruneLogo
              iconClassName="size-6 rounded-md"
              wordmarkClassName="h-3.5 w-auto text-foreground"
            />
          </a>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={openDemo}
              onMouseEnter={prefetchDemo}
              onFocus={prefetchDemo}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <FlaskConical className="size-3.5" aria-hidden="true" />
              <span>Sandbox Demo</span>
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8">
          <div className="w-full max-w-[404px] space-y-5">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-panel sm:p-7">
              <div className="mb-5 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  <ShieldCheck className="size-3 text-emerald" aria-hidden="true" />
                  <span>Cổng đăng nhập nội bộ</span>
                </div>
                <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground">
                  Đăng nhập Verune
                </h2>
                <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                  Sử dụng tài khoản Quản trị viên, Kế toán hoặc Nhà cung cấp được cấp trong doanh nghiệp.
                </p>
              </div>

              {connectionError && (
                <div className="mb-4 rounded-lg border border-rose/30 bg-rose-soft/70 p-3 text-xs text-rose">
                  <p className="m-0 font-medium">{connectionError}</p>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold underline"
                    >
                      <RefreshCw className="size-3" aria-hidden="true" />
                      Thử kết nối lại
                    </button>
                  )}
                </div>
              )}

              {!isAuthConfigured && (
                <ErrorMessage message="Dịch vụ xác thực chưa được cấu hình (VITE_API_URL)." />
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-1">
                  <Label htmlFor="login-email" className="text-xs font-medium text-foreground">
                    Email doanh nghiệp
                  </Label>
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@verune.vn"
                    startIcon={<Mail className="size-4" aria-hidden="true" />}
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    onBlur={() => setTouched(prev => ({ ...prev, email: true }))}
                    aria-invalid={Boolean(emailError) || undefined}
                    aria-describedby={emailError ? 'login-email-error' : undefined}
                    disabled={submitting}
                    required
                  />
                  <FieldError id="login-email-error" message={emailError} />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="login-password" className="text-xs font-medium text-foreground">
                    Mật khẩu
                  </Label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Nhập mật khẩu"
                      startIcon={<Lock className="size-4" aria-hidden="true" />}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      onBlur={() => setTouched(prev => ({ ...prev, password: true }))}
                      aria-invalid={Boolean(passwordError) || undefined}
                      aria-describedby={passwordError ? 'login-password-error' : undefined}
                      disabled={submitting}
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <FieldError id="login-password-error" message={passwordError} />
                </div>

                {error && <ErrorMessage message={error} />}

                <Button
                  type="submit"
                  className="w-full"
                  loading={submitting}
                  disabled={!isAuthConfigured}
                  data-testid="auth-submit-btn"
                >
                  {submitting ? 'Đang xác thực…' : 'Đăng nhập'}
                </Button>
              </form>

              {demoAccounts.length > 0 && (
                <div className="mt-5 border-t border-border pt-4">
                  <p className="m-0 mb-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Đăng nhập nhanh (Chế độ Demo)
                  </p>
                  <div className="grid gap-1.5">
                    {demoAccounts.map(acc => (
                      <button
                        key={acc.email}
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setEmail(acc.email);
                          setPassword(acc.password);
                          void performLogin({ email: acc.email, password: acc.password });
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-left text-xs transition-colors hover:bg-muted/70 disabled:opacity-50"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-foreground">{ROLE_LABELS[acc.role] ?? acc.labelVi}</div>
                          <div className="truncate font-mono text-[11px] text-muted-foreground">{acc.email}</div>
                        </div>
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center gap-2 text-center text-xs text-muted-foreground">
              <p className="m-0">Chưa có tài khoản nội bộ? Bạn có thể tạo ngay không gian dùng thử độc lập.</p>
              <button
                type="button"
                onClick={openDemo}
                onMouseEnter={prefetchDemo}
                onFocus={prefetchDemo}
                className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-emerald underline-offset-4 hover:underline"
              >
                <span>Mở Sandbox &amp; Tạo tài khoản Demo</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
