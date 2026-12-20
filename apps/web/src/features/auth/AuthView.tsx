import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { getDefaultViewForRole, login, register } from '../../shared/auth/auth';
import { PyneathLogo } from '../../shared/components/brand/BrandMark';
import { Button, Input, Label } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ThemeToggle } from '../../shared/theme/ThemeSelect';

export function AuthView({
  mode,
  connectionError,
  onRetry,
  onSuccess,
}: {
  mode: 'login' | 'register';
  connectionError: string;
  onRetry: () => void;
  onSuccess: (preferredDestination?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>(mode);
  const heading = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submissionGeneration = useRef(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const orgNameId = useId();
  const taxCodeId = useId();
  const fullNameId = useId();
  const emailId = useId();

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

  const creating = activeTab === 'register';

  useEffect(() => {
    submissionGeneration.current++;
    setBusy(false);
    setMessage('');
    setShowPassword(false);
    formRef.current?.reset();
    document.title = `${creating ? 'Đăng ký doanh nghiệp' : 'Đăng nhập'} — Pyneath`;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [activeTab, creating]);

  const submitForm: SubmitEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy) return;
    const generation = submissionGeneration.current;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');

    if (creating) {
      if (password !== String(data.get('confirm') ?? '')) {
        setMessage('Mật khẩu xác nhận chưa khớp.');
        (form.elements.namedItem('confirm') as HTMLInputElement | null)?.focus();
        return;
      }
      const taxCode = String(data.get('taxCode') ?? '').trim();
      if (!/^\d{10}(?:-\d{3})?$/.test(taxCode)) {
        setMessage('Mã số thuế phải gồm 10 chữ số hoặc dạng 10-3 chữ số.');
        (form.elements.namedItem('taxCode') as HTMLInputElement | null)?.focus();
        return;
      }
    }

    setBusy(true);
    setMessage('');
    try {
      const session = creating
        ? await register({
            organizationName: String(data.get('organizationName') ?? '').trim(),
            taxCode: String(data.get('taxCode') ?? '').trim(),
            fullName: String(data.get('fullName') ?? '').trim(),
            email,
            password,
          })
        : await login({ email, password });

      if (generation === submissionGeneration.current) {
        form.reset();
        onSuccess(getDefaultViewForRole(session.role));
      }
    } catch (error) {
      if (generation === submissionGeneration.current) {
        setMessage(error instanceof Error ? error.message : 'Chưa thể kết nối dịch vụ tài khoản.');
      }
    } finally {
      if (generation === submissionGeneration.current) setBusy(false);
    }
  };

  return (
    <div className="fintech-grid-bg flex min-h-dvh flex-col bg-background text-foreground">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground"
        href="#auth-main"
        onClick={event => {
          event.preventDefault();
          document.getElementById('auth-main')?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      <header className="w-full border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <a
            href="#home"
            className="inline-flex items-center gap-2 text-[15px] font-bold tracking-tight text-foreground"
            aria-label="Pyneath, về trang chủ"
          >
            <PyneathLogo className="h-6 w-6 text-primary" />
            <span>Pyneath</span>
          </a>
          <div className="flex items-center gap-2">
            <a
              href="#home"
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main
        id="auth-main"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-4 py-10 focus:outline-none"
      >
        <div className="w-full max-w-[440px] rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="mb-5 grid gap-1.5">
            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 text-xl font-bold tracking-tight text-foreground focus:outline-none"
            >
              {creating ? 'Đăng ký doanh nghiệp' : 'Đăng nhập Pyneath'}
            </h1>
            <p className="m-0 text-xs text-muted-foreground">
              {creating
                ? 'Khởi tạo không gian đối chiếu hóa đơn B2B và tài khoản Quản trị (Checker).'
                : 'Sử dụng tài khoản doanh nghiệp (Admin, Kế toán hoặc Nhà cung cấp) để tiếp tục.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Chọn đăng nhập hoặc đăng ký"
            className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/60 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!creating}
              onClick={() => {
                setActiveTab('login');
                window.location.hash = 'login';
              }}
              className={cn(
                'h-8 cursor-pointer rounded-md text-xs font-semibold transition-colors',
                !creating ? 'bg-card text-foreground shadow-xs border border-border/70' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={creating}
              onClick={() => {
                setActiveTab('register');
                window.location.hash = 'register';
              }}
              className={cn(
                'h-8 cursor-pointer rounded-md text-xs font-semibold transition-colors',
                creating ? 'bg-card text-foreground shadow-xs border border-border/70' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Đăng ký doanh nghiệp
            </button>
          </div>

          {connectionError && (
            <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs text-destructive">
              <span>{connectionError}</span>
              <Button type="button" variant="outline" size="sm" onClick={onRetry} className="h-7 text-[11px]">
                Thử lại
              </Button>
            </div>
          )}

          {message && (
            <div role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive">
              {message}
            </div>
          )}

          <form ref={formRef} onSubmit={submitForm} className="grid gap-3.5" noValidate={false}>
            {creating && (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor={orgNameId}>Tên doanh nghiệp</Label>
                  <Input
                    id={orgNameId}
                    name="organizationName"
                    placeholder="VD: Công ty TNHH Thương Mại Minh Phát"
                    required
                    minLength={2}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={taxCodeId}>Mã số thuế (10 hoặc 10-3 số)</Label>
                  <Input
                    id={taxCodeId}
                    name="taxCode"
                    placeholder="0100109106"
                    className="font-mono tabular-nums"
                    required
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={fullNameId}>Họ và tên Quản trị viên (Checker)</Label>
                  <Input
                    id={fullNameId}
                    name="fullName"
                    placeholder="Nguyễn Minh Quân"
                    required
                    minLength={2}
                  />
                </div>
              </>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor={emailId}>Email công việc</Label>
              <Input
                id={emailId}
                name="email"
                type="email"
                autoComplete="email"
                placeholder="name@company.vn"
                required
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="auth-password">Mật khẩu</Label>
              <div className="relative flex items-center">
                <Input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={creating ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  minLength={creating ? 8 : 1}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {creating && (
              <div className="grid gap-1.5">
                <Label htmlFor="auth-confirm">Xác nhận mật khẩu</Label>
                <Input
                  id="auth-confirm"
                  name="confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  minLength={8}
                  required
                />
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={busy}
              data-testid="auth-submit-btn"
              className="mt-1 h-10 w-full font-semibold"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>
                {busy
                  ? 'Đang xử lý…'
                  : creating
                    ? 'Tạo không gian doanh nghiệp'
                    : 'Đăng nhập'}
              </span>
            </Button>
          </form>

          <p className="mt-5 mb-0 border-t border-border pt-4 text-center text-[11px] text-muted-foreground">
            Hệ thống bảo mật bằng phiên HTTP-only, CSRF token và phân quyền RBAC tách biệt.
          </p>
        </div>
      </main>
    </div>
  );
}
