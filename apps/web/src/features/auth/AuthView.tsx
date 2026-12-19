import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { getDefaultViewForRole, login, register } from '../../shared/auth/auth';
import {
  ForestHorizonBackdrop,
  PixelCornerTicks,
  PixelGrassCtaAccent,
  PixelPineLogo,
} from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button, Input, Label } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ThemeSelect } from '../../shared/theme/ThemeSelect';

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
    <div className="ethereal-sky relative flex min-h-dvh flex-col overflow-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="ethereal-aurora pointer-events-none absolute -top-28 left-1/2 z-0 h-[340px] w-[min(720px,95vw)] -translate-x-1/2 rounded-full bg-[var(--canopy-glow)] blur-3xl"
      />

      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[2px] focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground"
        href="#auth-main"
        onClick={event => {
          event.preventDefault();
          document.getElementById('auth-main')?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      <header className="relative z-20 mx-auto mt-3 w-full max-w-6xl px-3 sm:px-5">
        <div className="ethereal-glass-pixel relative flex h-12 w-full items-center justify-between gap-3 rounded-[2px] px-4 sm:px-5">
          <PixelCornerTicks />
          <a
            className="relative z-10 inline-flex items-center gap-2 rounded-[2px] text-[15px] font-bold tracking-tight text-foreground"
            href="#home"
          >
            <PixelPineLogo className="h-5 w-5 text-primary" />
            <span>
              Pyneath<span className="text-primary">.</span>
            </span>
          </a>
          <div className="relative z-10 flex items-center gap-3">
            <ThemeSelect variant="window" side="bottom" align="end" />
            <a
              className="rounded-[2px] text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              href="#home"
            >
              Trang chủ
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 pb-20" id="auth-main" tabIndex={-1}>
        <div className="ethereal-glass-pixel relative grid w-full max-w-[468px] gap-4 rounded-[2px] p-6 sm:p-7">
          <PixelCornerTicks />

          <div className="grid gap-1.5">
            <div className="flex items-center gap-2">
              <StaticIcon name="shield" size={16} className="text-primary" />
              <span className="text-xs font-semibold text-primary">
                Pyneath · Đối chiếu Hóa đơn &amp; Chứng từ B2B
              </span>
            </div>

            <nav
              aria-label="Chọn hình thức xác thực"
              className="mt-1 mb-1 grid grid-cols-2 gap-1 rounded-[2px] border border-border bg-muted/60 p-1"
            >
              <a
                href="#login"
                aria-current={!creating ? 'page' : undefined}
                onClick={() => setActiveTab('login')}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-[2px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  !creating
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Đăng nhập
              </a>
              <a
                href="#register"
                aria-current={creating ? 'page' : undefined}
                onClick={() => setActiveTab('register')}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-[2px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  creating
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Đăng ký doanh nghiệp
              </a>
            </nav>

            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 text-xl font-semibold tracking-tight text-foreground focus:outline-none"
            >
              {creating ? 'Đăng ký Doanh nghiệp & Quản trị viên' : 'Đăng nhập Pyneath'}
            </h1>
            <p className="m-0 text-sm text-muted-foreground">
              {creating
                ? 'Khởi tạo không gian làm việc riêng cho doanh nghiệp với tài khoản Quản trị viên (Checker) đầu tiên.'
                : 'Sử dụng email công việc và mật khẩu để truy cập cổng Nhà cung cấp, Kế toán hoặc Quản trị.'}
            </p>
          </div>

          {connectionError && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive"
              role="alert"
            >
              <span>{connectionError}</span>
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                Thử kết nối lại
              </Button>
            </div>
          )}

          <form ref={formRef} onSubmit={submitForm} aria-busy={busy} className="grid gap-3.5">
            <fieldset disabled={busy} className="grid gap-3.5">
              {creating && (
                <>
                  <div className="grid gap-1.5">
                    <Label htmlFor={orgNameId}>Tên doanh nghiệp</Label>
                    <Input
                      id={orgNameId}
                      name="organizationName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={200}
                      placeholder="VD: Công ty TNHH Thương mại Hoàng Gia"
                    />
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor={taxCodeId}>Mã số thuế (MST)</Label>
                      <Input
                        id={taxCodeId}
                        name="taxCode"
                        type="text"
                        required
                        placeholder="0312345678"
                        pattern="^\d{10}(?:-\d{3})?$"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={fullNameId}>Họ tên Quản trị viên</Label>
                      <Input
                        id={fullNameId}
                        name="fullName"
                        type="text"
                        required
                        minLength={2}
                        maxLength={160}
                        placeholder="Nguyễn Minh Anh"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid gap-1.5">
                <Label htmlFor={emailId}>Email doanh nghiệp</Label>
                <Input
                  id={emailId}
                  name="email"
                  type="email"
                  required
                  maxLength={320}
                  autoComplete="email"
                  placeholder="ketoan@doanhnghiep.vn"
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="auth-password">Mật khẩu</Label>
                <div className="relative flex items-center">
                  <Input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={12}
                    maxLength={64}
                    autoComplete={creating ? 'new-password' : 'current-password'}
                    aria-describedby={creating ? 'password-hint' : undefined}
                    className="pr-9"
                  />
                  <button
                    className="absolute right-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                    type="button"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-controls={creating ? 'auth-password auth-confirm' : 'auth-password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(value => !value)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      />
                      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
                      {showPassword && <path d="m4 3 16 18" stroke="currentColor" strokeWidth="1.6" />}
                    </svg>
                  </button>
                </div>
                {creating && (
                  <p id="password-hint" className="m-0 text-[11px] text-muted-foreground">
                    Dùng từ 12 đến 64 ký tự.
                  </p>
                )}
              </div>

              {creating && (
                <div className="grid gap-1.5">
                  <Label htmlFor="auth-confirm">Nhập lại mật khẩu</Label>
                  <Input
                    id="auth-confirm"
                    name="confirm"
                    type={showPassword ? 'text' : 'password'}
                    aria-invalid={message === 'Mật khẩu xác nhận chưa khớp.'}
                    aria-describedby={message ? 'auth-error' : undefined}
                    required
                    minLength={12}
                    maxLength={64}
                    autoComplete="new-password"
                  />
                </div>
              )}

              <Button className="group relative mt-1 h-10 w-full overflow-visible rounded-[2px]" type="submit" data-testid="auth-submit-btn">
                <PixelGrassCtaAccent />
                <span className="relative z-10">
                  {busy ? 'Đang xử lý…' : creating ? 'Tạo tài khoản Doanh nghiệp' : 'Đăng nhập'}
                </span>
              </Button>
            </fieldset>
          </form>

          {message && (
            <p
              id="auth-error"
              className="m-0 rounded-[2px] border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive"
              role="alert"
            >
              {message}
            </p>
          )}
        </div>
      </main>

      <ForestHorizonBackdrop variant="auth" className="pointer-events-none shrink-0" />
    </div>
  );
}
