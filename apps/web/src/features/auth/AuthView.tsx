import { useEffect, useId, useRef, useState, type SubmitEventHandler } from 'react';
import { guestLogin, login, register } from '../../shared/auth/auth';
import { updateProfile } from '../../shared/api/clients/profile';
import {
  ForestHorizonBackdrop,
  MartenMeadowCluster,
  PixelCornerTicks,
  PixelGrassCtaAccent,
  PixelPineLogo,
} from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Button, Input, Label } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ThemeSelect } from '../../shared/theme/ThemeSelect';

const AUTH_FIREFLIES = [
  { left: '10%', top: '22%', size: 5, delay: '0s', tone: 'primary' },
  { left: '24%', top: '60%', size: 4, delay: '-2.1s', tone: 'grass' },
  { left: '78%', top: '26%', size: 5, delay: '-3.5s', tone: 'grass' },
  { left: '88%', top: '58%', size: 6, delay: '-1.4s', tone: 'primary' },
] as const;

const RANDOM_FOREST_NAMES = ['Cáo Rừng', 'Sóc Nâu', 'Cú Đêm', 'Hươu Sao', 'Chồn Sương', 'Thông Xanh'] as const;

export function AuthView({
  mode,
  inviteCode,
  connectionError,
  onRetry,
  onSuccess,
}: {
  mode: 'guest' | 'login' | 'register';
  inviteCode?: string;
  connectionError: string;
  onRetry: () => void;
  onSuccess: () => void;
}) {
  const [activeTab, setActiveTab] = useState<'guest' | 'login' | 'register'>(mode);
  const heading = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submissionGeneration = useRef(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [guestName, setGuestName] = useState('Cáo Rừng');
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
    setMessage('');
    setShowPassword(false);
    formRef.current?.reset();
    document.title = `${isGuest ? 'Chơi nhanh' : creating ? 'Đăng ký' : 'Đăng nhập'} — Pyneath`;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [activeTab, creating, isGuest]);

  const submitCredentialsForm: SubmitEventHandler<HTMLFormElement> = async event => {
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
      const selectedRole = data.get('role') === 'admin' ? 'admin' : 'player';
      await (creating
        ? register({ email: String(data.get('email')), password, role: selectedRole })
        : login({ email: String(data.get('email')), password }));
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

  const submitGuestForm: SubmitEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (busy) return;
    const trimmed = guestName.trim();
    if (trimmed.length < 2) {
      setMessage('Biệt danh cần từ 2 đến 40 ký tự.');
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
        // Best-effort profile name sync; local storage already captures displayName.
      }
      if (generation === submissionGeneration.current) {
        onSuccess();
      }
    } catch (error) {
      if (generation === submissionGeneration.current) {
        setMessage(error instanceof Error ? error.message : 'Không thể tạo phiên chơi nhanh lúc này.');
      }
    } finally {
      if (generation === submissionGeneration.current) setBusy(false);
    }
  };

  return (
    <div className="ethereal-sky relative flex min-h-dvh flex-col overflow-hidden bg-background text-foreground">
      <div aria-hidden="true" className="ethereal-pixel-grid pointer-events-none absolute inset-0 z-0 opacity-65" />
      <div
        aria-hidden="true"
        className="ethereal-aurora pointer-events-none absolute -top-28 left-1/2 z-0 h-[340px] w-[min(720px,95vw)] -translate-x-1/2 rounded-full bg-[var(--canopy-glow)] blur-3xl"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none">
        {AUTH_FIREFLIES.map((dot, idx) => (
          <span
            key={idx}
            className="ethereal-firefly absolute rounded-none"
            style={{
              left: dot.left,
              top: dot.top,
              width: `${dot.size}px`,
              height: `${dot.size}px`,
              animationDelay: dot.delay,
              backgroundColor: dot.tone === 'primary' ? 'var(--primary)' : 'var(--grass-tip)',
            }}
          />
        ))}
      </div>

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

      {/* Floating Pixel-Modern Glass Navbar synced with Landing */}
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
        <div className="ethereal-glass-pixel relative grid w-full max-w-[436px] gap-5 rounded-[2px] p-6 sm:p-7">
          <PixelCornerTicks />

          <div className="grid gap-1.5">
            <div className="flex items-center gap-3">
              <div className="flex shrink-0 flex-col items-center">
                <MartenMascot size="xs" pose="idle" />
                <MartenMeadowCluster className="-mt-1 scale-75" />
              </div>
              <span className="font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                CHAT-39 · Quản trò Ma Sói AI dưới tán thông
              </span>
            </div>

            {inviteCode && (
              <div
                data-testid="invite-code-banner"
                className="mt-1 rounded-[2px] border border-primary/45 bg-primary/12 px-3 py-2 text-xs text-foreground"
              >
                Bạn được mời vào bàn <strong className="font-mono">{inviteCode}</strong> — chọn biệt danh bên dưới để vào thẳng phòng chờ!
              </div>
            )}

            <nav
              aria-label="Chế độ tài khoản"
              className="mt-2 mb-1 grid grid-cols-3 gap-1 rounded-[2px] border border-border bg-muted/60 p-1"
            >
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
                Chơi nhanh
              </button>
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
            </nav>

            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 text-xl font-semibold tracking-tight text-foreground focus:outline-none"
            >
              {isGuest ? 'Vào Rừng Thông ngay' : creating ? 'Tạo tài khoản Pyneath' : 'Đăng nhập vào Pyneath'}
            </h1>
            <p className="m-0 text-sm text-muted-foreground">
              {isGuest
                ? 'Chỉ cần nhập biệt danh, không cần mật khẩu. Phiên vẫn được giữ qua cookie khi nhấn F5.'
                : creating
                  ? 'Tạo tài khoản vĩnh viễn hoặc chọn quyền Admin / Giám sát để mở God-View.'
                  : 'Đăng nhập để tiếp tục bàn Ma Sói đang diễn ra hoặc xem Đấu Trường AI.'}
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
                  <Label htmlFor={guestNameId}>Biệt danh trong rừng thông</Label>
                  <button
                    type="button"
                    className="cursor-pointer font-mono text-[11px] font-medium text-primary hover:underline"
                    onClick={() => {
                      const next = RANDOM_FOREST_NAMES[Math.floor(Math.random() * RANDOM_FOREST_NAMES.length)];
                      setGuestName(next);
                    }}
                  >
                    Đổi tên ngẫu nhiên
                  </button>
                </div>
                <Input
                  id={guestNameId}
                  value={guestName}
                  onChange={e => setGuestName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={40}
                  placeholder="VD: Cáo Rừng"
                  data-testid="guest-name-input"
                />
              </div>

              <Button
                className="group relative mt-1 h-10 w-full overflow-visible rounded-[2px]"
                type="submit"
                disabled={busy}
                data-testid="guest-play-btn"
              >
                <PixelGrassCtaAccent />
                <span className="relative z-10">
                  {busy
                    ? 'Đang mở cổng rừng thông…'
                    : inviteCode
                      ? `Vào bàn ${inviteCode} ngay`
                      : 'Vào chơi ngay (Không cần mật khẩu)'}
                </span>
              </Button>
            </form>
          ) : (
            <form ref={formRef} onSubmit={submitCredentialsForm} aria-busy={busy} className="grid gap-3.5">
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
                    <div className="grid gap-1.5">
                      <Label htmlFor="auth-role">Vai trò tài khoản</Label>
                      <select
                        id="auth-role"
                        name="role"
                        defaultValue="player"
                        className="h-9 rounded-[2px] border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                      >
                        <option value="player">Người chơi (Player)</option>
                        <option value="admin">Quản trò / Giám sát (Admin)</option>
                      </select>
                    </div>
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
