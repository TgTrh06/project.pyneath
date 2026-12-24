import { useEffect, useState, type FormEvent } from 'react';
import { credentialsSchema, type DemoAccountDescriptor } from '@verune/contracts';
import { ArrowRight, Eye, EyeOff, FlaskConical, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { expensesApi } from '../../shared/api/expenses';
import { isAuthConfigured, login } from '../../shared/auth/auth';
import { VeruneWordmark } from '../../shared/components/brand/BrandMark';
import { Button, ErrorMessage, Input, Label } from '../../shared/components/ui';
import { ROLE_LABELS } from '../../shared/lib/format';
import { ThemeToggle } from '../../shared/theme/ThemeSelect';

export function AuthView({
  onSuccess,
  connectionError,
  onRetry,
  onNavigate,
}: {
  onSuccess: () => void;
  connectionError?: string;
  onRetry?: () => void;
  onNavigate?: (hash: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountDescriptor[]>([]);

  useEffect(() => {
    let active = true;
    expensesApi
      .getDemoConfig()
      .then(cfg => {
        if (active && cfg.demoMode && Array.isArray(cfg.accounts)) {
          setDemoAccounts(cfg.accounts);
        }
      })
      .catch(() => {
        // Demo config is optional; login form works independently.
      });
    return () => {
      active = false;
    };
  }, []);

  const performLogin = async (creds: { email: string; password: string }) => {
    setError('');
    const parsed = credentialsSchema.safeParse(creds);
    if (!parsed.success) {
      setError('Vui lòng nhập email hợp lệ và mật khẩu từ 8 ký tự trở lên.');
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
    void performLogin({ email: email.trim(), password });
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-sidebar text-foreground">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <a
          href="#login"
          onClick={e => {
            e.preventDefault();
            onNavigate?.('login');
          }}
          className="inline-flex items-center gap-2 text-foreground no-underline"
        >
          <VeruneWordmark className="h-5" />
        </a>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate?.('demo')}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            <FlaskConical className="size-3.5" aria-hidden="true" />
            <span>Chế độ dùng thử</span>
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-[400px] space-y-5">
          <div className="rounded-xl border border-border bg-card p-6 shadow-panel sm:p-7">
            <div className="mb-6 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <ShieldCheck className="size-3 text-foreground" aria-hidden="true" />
                <span>Cổng quản trị nội bộ doanh nghiệp</span>
              </div>
              <h1 className="m-0 text-xl font-semibold tracking-tight text-foreground">
                Đăng nhập Verune
              </h1>
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                Đối chiếu hóa đơn tự động, Fraud Shield và sổ nhật ký băm SHA-256 dành riêng cho doanh nghiệp của bạn.
              </p>
            </div>

            {connectionError && (
              <div className="mb-4 rounded-lg border border-rose/30 bg-rose-soft/60 p-3 text-xs text-rose">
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
              <div className="space-y-1.5">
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
                  disabled={submitting}
                  required
                />
              </div>

              <div className="space-y-1.5">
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
                    {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {error && <ErrorMessage message={error} />}

              <Button type="submit" className="w-full" loading={submitting} disabled={!isAuthConfigured}>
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
            <p className="m-0">
              Tài khoản được cấp trực tiếp bởi Quản trị viên doanh nghiệp.
            </p>
            <button
              type="button"
              onClick={() => onNavigate?.('demo')}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline"
            >
              <span>Trải nghiệm OCR &amp; Fraud Shield (Demo)</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
