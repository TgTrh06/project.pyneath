import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { login, register } from '../../shared/auth/auth';
import { ForestHorizonBackdrop, MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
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
  onSuccess: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submissionGeneration = useRef(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const creating = mode === 'register';
  const emailId = useId();

  useEffect(() => {
    submissionGeneration.current++;
    setBusy(false);
    setMessage('');
    setShowPassword(false);
    formRef.current?.reset();
    document.title = `${creating ? 'Đăng ký' : 'Đăng nhập'} — Pyneath`;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [creating]);

  const submit: SubmitEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy) return;
    const generation = submissionGeneration.current;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get('password'));
    if (creating && password !== data.get('confirm')) {
      setMessage('Mật khẩu xác nhận chưa khớp.');
      (form.elements.namedItem('confirm') as HTMLInputElement)?.focus();
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await (creating ? register : login)({ email: String(data.get('email')), password });
      if (generation === submissionGeneration.current) {
        form.reset();
        onSuccess();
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
    <div className="botanical-mist relative flex min-h-dvh flex-col overflow-hidden bg-background text-foreground">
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

      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
        <a className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-foreground" href="#home">
          <svg width="18" height="20" viewBox="0 0 32 36" fill="none" aria-hidden="true" className="text-primary">
            <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2.4" />
          </svg>
          <span>
            Pyneath<span className="text-primary">.</span>
          </span>
        </a>
        <div className="flex items-center gap-3">
          <ThemeSelect variant="window" side="bottom" align="end" />
          <a className="text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground" href="#home">
            Trang chủ
          </a>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8" id="auth-main" tabIndex={-1}>
        <div className="grid w-full max-w-[400px] gap-6 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-7">
          <div className="grid gap-1.5">
            <div className="flex items-center gap-3">
              <div className="flex shrink-0 flex-col items-center">
                <MartenMascot size="xs" pose="idle" />
                <MartenMeadowCluster className="-mt-1 scale-75" />
              </div>
              <span className="text-xs font-medium text-muted-foreground">Không gian năng suất cá nhân</span>
            </div>
            <nav
              aria-label="Chế độ tài khoản"
              className="mt-2 mb-1 grid grid-cols-2 gap-1 rounded-md border border-border bg-muted/60 p-1"
            >
              <a
                href="#register"
                aria-current={creating ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-[5px] px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  creating
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Tạo tài khoản
              </a>
              <a
                href="#login"
                aria-current={!creating ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-[5px] px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  !creating
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Đăng nhập
              </a>
            </nav>
            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 text-xl font-semibold tracking-tight text-foreground focus:outline-none"
            >
              {creating ? 'Tạo tài khoản Pyneath' : 'Đăng nhập vào Pyneath'}
            </h1>
            <p className="m-0 text-sm text-muted-foreground">
              {creating
                ? 'Quản lý dự án, sắp lịch thông minh và giữ nhịp tập trung riêng tư.'
                : 'Tiếp tục ngay từ ghi chú bàn giao ngữ cảnh gần nhất.'}
            </p>
          </div>

          {connectionError && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive"
              role="alert"
            >
              <span>{connectionError}</span>
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                Thử kết nối lại
              </Button>
            </div>
          )}

          <form ref={formRef} onSubmit={submit} aria-busy={busy} className="grid gap-3.5">
            <fieldset disabled={busy} className="grid gap-3.5">
              <div className="grid gap-1.5">
                <Label htmlFor={emailId}>Email</Label>
                <Input id={emailId} name="email" type="email" required maxLength={320} autoComplete="email" />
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
                    className="absolute right-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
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

              <Button className="mt-1 h-9 w-full" type="submit">
                {busy ? 'Đang xử lý…' : creating ? 'Tạo tài khoản' : 'Đăng nhập'}
              </Button>
            </fieldset>
          </form>

          {message && (
            <p
              id="auth-error"
              className="m-0 rounded-md border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive"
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
