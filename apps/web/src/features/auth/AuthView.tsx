import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { demoLogin, guestLogin, login, register } from '../../shared/auth/auth';
import { updateProfile } from '../../shared/api/clients/profile';
import {
  ForestHorizonBackdrop,
  MartenMeadowCluster,
  PixelCornerTicks,
  PixelGrassCtaAccent,
  PixelPineLogo,
} from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Button, Input, Label } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ThemeSelect } from '../../shared/theme/ThemeSelect';

const RANDOM_STUDENT_NAMES = ['Minh Anh', 'Gia Bảo', 'Thảo Nguyên', 'Quốc Huy', 'Khánh Linh', 'Tuấn Kiệt'] as const;

export function AuthView({
  mode,
  connectionError,
  onRetry,
  onSuccess,
}: {
  mode: 'guest' | 'login' | 'register';
  connectionError: string;
  onRetry: () => void;
  onSuccess: (preferredDestination?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<'guest' | 'login' | 'register'>(mode);
  const heading = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submissionGeneration = useRef(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusyRole, setDemoBusyRole] = useState<'student' | 'instructor' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [guestName, setGuestName] = useState('Minh Anh');
  const emailId = useId();
  const guestNameId = useId();

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

  const creating = activeTab === 'register';
  const isGuest = activeTab === 'guest';

  useEffect(() => {
    submissionGeneration.current++;
    setBusy(false);
    setDemoBusyRole(null);
    setMessage('');
    setShowPassword(false);
    formRef.current?.reset();
    document.title = `${isGuest ? 'Học nhanh' : creating ? 'Đăng ký' : 'Đăng nhập'} — Pyneath`;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [activeTab, creating, isGuest]);

  const handleDemoLogin = async (role: 'student' | 'instructor') => {
    if (busy || demoBusyRole) return;
    const generation = submissionGeneration.current;
    setDemoBusyRole(role);
    setMessage('');
    try {
      await demoLogin(role);
      if (generation === submissionGeneration.current) {
        onSuccess(role === 'instructor' ? 'instructor' : 'studio');
      }
    } catch (error) {
      if (generation === submissionGeneration.current) {
        setMessage(error instanceof Error ? error.message : 'Chưa thể khởi tạo phiên Demo.');
      }
    } finally {
      if (generation === submissionGeneration.current) setDemoBusyRole(null);
    }
  };

  const submitCredentialsForm: SubmitEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy || demoBusyRole) return;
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
      const session = await (creating
        ? register({ email: String(data.get('email')), password, role: 'student' })
        : login({ email: String(data.get('email')), password }));
      if (generation === submissionGeneration.current) {
        form.reset();
        onSuccess(session.role === 'instructor' || session.role === 'admin' ? 'instructor' : undefined);
      }
    } catch (error) {
      if (generation === submissionGeneration.current) {
        setMessage(error instanceof Error ? error.message : 'Chưa thể kết nối dịch vụ tài khoản.');
      }
    } finally {
      if (generation === submissionGeneration.current) setBusy(false);
    }
  };

  const submitGuestForm: SubmitEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy || demoBusyRole) return;
    const trimmed = guestName.trim();
    if (trimmed.length < 2) {
      setMessage('Tên hiển thị cần từ 2 đến 40 ký tự.');
      return;
    }
    const generation = submissionGeneration.current;
    setBusy(true);
    setMessage('');
    try {
      await guestLogin(trimmed);
      try {
        await updateProfile({ displayName: trimmed });
      } catch {
        // Best-effort profile name sync
      }
      if (generation === submissionGeneration.current) {
        onSuccess('studio');
      }
    } catch (error) {
      if (generation === submissionGeneration.current) {
        setMessage(error instanceof Error ? error.message : 'Không thể tạo phiên học nhanh lúc này.');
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
        <div className="ethereal-glass-pixel relative grid w-full max-w-[464px] gap-5 rounded-[2px] p-6 sm:p-7">
          <PixelCornerTicks />

          <div className="grid gap-1.5">
            <div className="flex items-center gap-3">
              <div className="flex shrink-0 flex-col items-center">
                <MartenMascot size="xs" pose="guiding" />
                <MartenMeadowCluster className="-mt-1 scale-75" />
              </div>
              <span className="font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                VIN-02 · Pyneath Socratic Studio
              </span>
            </div>

            {/* One-Click Demo Access Section */}
            <div className="mt-2 grid gap-2 rounded-[2px] border border-primary/30 bg-primary/[0.06] p-3">
              <p className="m-0 font-mono text-[10.5px] font-semibold tracking-wider text-primary uppercase">
                Trải nghiệm tức thì (1 chạm)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  size="sm"
                  data-testid="demo-student-btn"
                  disabled={busy || demoBusyRole !== null}
                  onClick={() => void handleDemoLogin('student')}
                  className="h-9 justify-center gap-1.5 rounded-[2px] text-xs font-semibold"
                >
                  <StaticIcon name="dag" size={13} />
                  <span>{demoBusyRole === 'student' ? 'Đang vào Studio…' : 'Vào Demo Sinh Viên'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="demo-instructor-btn"
                  disabled={busy || demoBusyRole !== null}
                  onClick={() => void handleDemoLogin('instructor')}
                  className="h-9 justify-center gap-1.5 rounded-[2px] border-primary/40 bg-background/85 text-xs font-semibold"
                >
                  <StaticIcon name="shield" size={13} className="text-primary" />
                  <span>{demoBusyRole === 'instructor' ? 'Đang mở Bảng GV…' : 'Vào Demo Giảng Viên'}</span>
                </Button>
              </div>
            </div>

            <nav
              aria-label="Chế độ tài khoản"
              className="mt-1 mb-1 grid grid-cols-3 gap-1 rounded-[2px] border border-border bg-muted/60 p-1"
            >
              <a
                href="#login"
                aria-current={!creating && !isGuest ? 'page' : undefined}
                onClick={() => setActiveTab('login')}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-[2px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  !creating && !isGuest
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
                Tạo tài khoản
              </a>
              <button
                type="button"
                aria-current={isGuest ? 'page' : undefined}
                onClick={() => setActiveTab('guest')}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center justify-center rounded-[2px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  isGuest
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Học nhanh
              </button>
            </nav>

            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 text-xl font-semibold tracking-tight text-foreground focus:outline-none"
            >
              {isGuest ? 'Học nhanh không cần mật khẩu' : creating ? 'Tạo tài khoản Pyneath' : 'Đăng nhập Pyneath Studio'}
            </h1>
            <p className="m-0 text-sm text-muted-foreground">
              {isGuest
                ? 'Nhập tên hiển thị để mở ngay Studio Toán Socratic và lưu tiến trình BKT qua cookie.'
                : creating
                  ? 'Đăng ký tài khoản Sinh viên để lưu lịch sử làm chủ tri thức BKT. Muốn đánh giá giao diện Giảng viên, hãy dùng nút "Vào Demo Giảng Viên" ở trên.'
                  : 'Đăng nhập để tiếp tục lộ trình Socratic Studio, Đồ thị KG và Benchmark Lab.'}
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

          {isGuest ? (
            <form onSubmit={submitGuestForm} aria-busy={busy} className="grid gap-3.5">
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor={guestNameId}>Tên hiển thị</Label>
                  <button
                    type="button"
                    className="cursor-pointer font-mono text-[11px] font-medium text-primary hover:underline"
                    onClick={() => {
                      const next = RANDOM_STUDENT_NAMES[Math.floor(Math.random() * RANDOM_STUDENT_NAMES.length)];
                      setGuestName(next);
                    }}
                  >
                    Đổi tên gợi ý
                  </button>
                </div>
                <Input
                  id={guestNameId}
                  value={guestName}
                  onChange={e => setGuestName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={40}
                  placeholder="VD: Minh Anh"
                  data-testid="guest-name-input"
                />
              </div>

              <Button
                className="group relative mt-1 h-10 w-full overflow-visible rounded-[2px]"
                type="submit"
                disabled={busy || demoBusyRole !== null}
                data-testid="guest-play-btn"
              >
                <PixelGrassCtaAccent />
                <span className="relative z-10">
                  {busy ? 'Đang mở Studio…' : 'Vào Studio ngay (Không cần mật khẩu)'}
                </span>
              </Button>
            </form>
          ) : (
            <form ref={formRef} onSubmit={submitCredentialsForm} aria-busy={busy} className="grid gap-3.5">
              <fieldset disabled={busy || demoBusyRole !== null} className="grid gap-3.5">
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
                  <>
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
                    <p className="m-0 rounded-[2px] border border-border/80 bg-secondary/45 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                      Tài khoản đăng ký mới mặc định thuộc vai trò <strong className="text-foreground">Sinh viên</strong>. Để kiểm thử bảng điều khiển Giảng viên (RBAC), vui lòng dùng nút <strong className="text-foreground">Vào Demo Giảng Viên</strong> phía trên.
                    </p>
                  </>
                )}

                <Button className="group relative mt-1 h-10 w-full overflow-visible rounded-[2px]" type="submit">
                  <PixelGrassCtaAccent />
                  <span className="relative z-10">{busy ? 'Đang xử lý…' : creating ? 'Tạo tài khoản' : 'Đăng nhập'}</span>
                </Button>
              </fieldset>
            </form>
          )}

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
