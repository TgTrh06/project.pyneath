import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { login, register } from '../../shared/auth/auth';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, Input, Label } from '../../shared/components/ui';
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
    <div className="flex min-h-screen flex-col bg-pine-frame p-3 md:p-5">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
        href="#auth-main"
        onClick={event => {
          event.preventDefault();
          document.getElementById('auth-main')?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-xl">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-card/85 px-4 py-3 sm:px-6">
          <a className="flex items-center gap-2 text-base font-bold tracking-tight text-foreground" href="#home">
            <svg width="24" height="28" viewBox="0 0 32 36" fill="none" aria-hidden="true" className="text-primary">
              <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2" />
            </svg>
            <span>
              Pyneath<span className="text-primary">.</span>
            </span>
          </a>
          <div className="flex items-center gap-2.5">
            <ThemeSelect />
            <a className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground" href="#home">
              Trang chủ
            </a>
          </div>
        </header>

        <main
          className="bg-paper-grain flex flex-1 items-center justify-center px-4 py-8 sm:px-6"
          id="auth-main"
          tabIndex={-1}
        >
          <Card className="w-full max-w-md shadow-md">
            <CardHeader className="grid gap-2">
              <Badge variant="outline" className="w-fit tracking-widest uppercase">
                PYNEATH WORKSPACE
              </Badge>
              <h1
                ref={heading}
                tabIndex={-1}
                className="text-2xl font-bold tracking-tight text-foreground focus:outline-none"
              >
                {creating ? 'Tạo không gian làm việc cá nhân.' : 'Mừng bạn quay lại.'}
              </h1>
              <CardDescription>
                {creating
                  ? 'Quản lý dự án DAG, lịch CP-SAT và nhịp Pomodoro riêng tư.'
                  : 'Tiếp tục ngay từ ghi chú bàn giao ngữ cảnh gần nhất.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-4">
              {connectionError && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-foreground"
                  role="alert"
                >
                  <span>{connectionError}</span>
                  <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                    Thử kết nối lại
                  </Button>
                </div>
              )}

              <form ref={formRef} onSubmit={submit} aria-busy={busy} className="grid gap-4">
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
                        className="pr-10"
                      />
                      <button
                        className="absolute right-1.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        type="button"
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        aria-controls={creating ? 'auth-password auth-confirm' : 'auth-password'}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword(value => !value)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path
                            d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
                          {showPassword && <path d="m4 3 16 18" stroke="currentColor" strokeWidth="1.5" />}
                        </svg>
                      </button>
                    </div>
                    {creating && (
                      <p id="password-hint" className="text-xs text-muted-foreground">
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

                  <Button className="mt-1 w-full" type="submit">
                    {busy ? 'Đang xử lý…' : creating ? 'Tạo tài khoản' : 'Đăng nhập'}
                  </Button>
                </fieldset>
              </form>

              {message && (
                <p
                  id="auth-error"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
                  role="alert"
                >
                  {message}
                </p>
              )}

              <div className="text-center">
                <a
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  href={creating ? '#login' : '#register'}
                >
                  {creating ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
                </a>
              </div>
            </CardContent>
          </Card>
        </main>

        <footer className="flex items-center justify-center gap-2 border-t border-border bg-card/60 px-4 py-3 text-xs text-muted-foreground">
          <MartenMascot size="sm" pose="idle" />
          <span>Không gian năng suất cá nhân Pyneath.</span>
        </footer>
      </div>
    </div>
  );
}
