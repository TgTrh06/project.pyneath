import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import type { DemoAccountDescriptor } from '@verune/contracts';
import {
  AlertCircle,
  ArrowLeft,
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
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { request } from '../../shared/api/transport';
import {
  isAuthConfigured,
  login,
  requestPasswordReset,
  resetPasswordWithToken,
  verifyPasswordResetCode,
} from '../../shared/auth/auth';
import { VeruneLogo } from '../../shared/components/brand/BrandMark';
import { OtpMorphPill, type OtpMorphStatus } from '../../shared/components/ui/otp-morph-pill';
import { LanguageControl, useI18n, type AppLocale } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { getRoleLabel } from '../../shared/lib/format';
import { SOFT_EASE } from '../../shared/lib/motion';
import { computeStageBackdropRect, type StageBackdropRect } from '../../shared/lib/stageBackdrop';

type AuthPanelMode = 'login' | 'forgot';
type ForgotStage = 'email' | 'verify';

const STAGE_CHIPS = [
  {
    icon: ShieldAlert,
    labelVi: 'Fraud Shield 5 luật',
    labelEn: '5-Rule Fraud Shield',
    delay: 340,
    tierClass: 'border-white/12 bg-[#08191e]/64 px-3 py-1 text-[11px] font-medium text-[#c5dfe4]',
  },
  {
    icon: KeyRound,
    labelVi: 'Audit Chain SHA-256',
    labelEn: 'SHA-256 Audit Chain',
    delay: 395,
    tierClass: 'border-white/15 bg-[#08191e]/74 px-3.5 py-1.5 text-[11.5px] font-medium text-[#dbeff2]',
  },
  {
    icon: FileScan,
    labelVi: 'Đối chiếu 8 trường NĐ123',
    labelEn: '8-Field Decree 123 OCR',
    delay: 450,
    tierClass:
      'border-[#2ec4d6]/34 bg-[#08191e]/86 px-4 py-1.5 text-[12px] font-semibold text-[#f3fafb] shadow-[0_8px_22px_rgba(0,0,0,0.34)]',
  },
] as const;

const PANEL_TRANSITION = {
  duration: 0.22,
  ease: SOFT_EASE,
};

function staggerStyle(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

function validateEmail(raw: string, locale: AppLocale): string {
  const trimmed = raw.trim();
  if (!trimmed) return locale === 'en' ? 'Please enter your work email.' : 'Vui lòng nhập email doanh nghiệp.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return locale === 'en' ? 'Invalid email format.' : 'Định dạng email chưa hợp lệ.';
  }
  return '';
}

function validateLoginPassword(raw: string, locale: AppLocale): string {
  if (!raw) return locale === 'en' ? 'Please enter your password.' : 'Vui lòng nhập mật khẩu.';
  if (raw.length < 8) {
    return locale === 'en' ? 'Password must be at least 8 characters.' : 'Mật khẩu cần tối thiểu 8 ký tự.';
  }
  return '';
}

function validateNewPassword(raw: string, locale: AppLocale): string {
  if (!raw) return locale === 'en' ? 'Please enter a new password.' : 'Vui lòng nhập mật khẩu mới.';
  if (raw.length < 12) {
    return locale === 'en' ? 'New password must be at least 12 characters.' : 'Mật khẩu mới cần tối thiểu 12 ký tự.';
  }
  if (raw.length > 64) {
    return locale === 'en' ? 'New password must be at most 64 characters.' : 'Mật khẩu mới tối đa 64 ký tự.';
  }
  return '';
}

const DARK_INPUT_BASE =
  'h-12 w-full rounded-xl border bg-white/[0.045] text-[14.5px] text-[#f4fafb] placeholder:text-[#7c9ca4] transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-55';

const DARK_INPUT_VALID =
  'border-white/14 hover:border-white/24 focus-visible:border-[#2ec4d6] focus-visible:ring-2 focus-visible:ring-[#2ec4d6]/25';

const DARK_INPUT_ERROR =
  'border-[#ff9da1]/70 bg-[#49252a]/35 focus-visible:border-[#ff9da1] focus-visible:ring-2 focus-visible:ring-[#ff9da1]/25';

export function AuthView({
  onSuccess,
  connectionError,
  onRetry,
  onNavigate,
  onPrefetch,
  sharedStage = false,
}: {
  onSuccess: () => void;
  connectionError?: string;
  onRetry?: () => void;
  onNavigate?: (hash: string) => void;
  onPrefetch?: (hash: string) => void;
  sharedStage?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { locale, bi } = useI18n();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glassRef = useRef<HTMLElement | null>(null);
  const [backdropRect, setBackdropRect] = useState<StageBackdropRect | null>(null);
  const [mode, setMode] = useState<AuthPanelMode>('login');

  const syncBackdrop = useCallback(() => {
    const stage = stageRef.current;
    const glass = glassRef.current;
    if (!stage || !glass) {
      setBackdropRect(null);
      return;
    }
    const stageBox = stage.getBoundingClientRect();
    const glassBox = glass.getBoundingClientRect();
    if (stageBox.width < 1 || stageBox.height < 1 || glassBox.width < 40 || glassBox.height < 40) {
      setBackdropRect(null);
      return;
    }
    const targetX = glassBox.left - stageBox.left + glassBox.width / 2;
    const targetY = glassBox.top - stageBox.top + glassBox.height / 2;
    setBackdropRect(computeStageBackdropRect(stageBox.width, stageBox.height, targetX, targetY));
  }, []);

  useLayoutEffect(() => {
    syncBackdrop();
  }, [syncBackdrop]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => syncBackdrop();
    window.addEventListener('resize', onResize, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => syncBackdrop());
      if (stageRef.current) ro.observe(stageRef.current);
      if (glassRef.current) ro.observe(glassRef.current);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [syncBackdrop]);

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountDescriptor[]>([]);

  // Forgot-password Hybrid 6-digit OTP state
  const [forgotStage, setForgotStage] = useState<ForgotStage>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotEmailTouched, setForgotEmailTouched] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [expiresInMinutes, setExpiresInMinutes] = useState(15);
  const [otpStatus, setOtpStatus] = useState<OtpMorphStatus>('collapsed');
  const [otpResetNonce, setOtpResetNonce] = useState(0);
  const [otpMessage, setOtpMessage] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetTouched, setResetTouched] = useState({ newPassword: false, confirmPassword: false });
  const [resettingPassword, setResettingPassword] = useState(false);
  const [forgotError, setForgotError] = useState('');

  const loginErrorRef = useRef<HTMLDivElement | null>(null);
  const forgotErrorRef = useRef<HTMLDivElement | null>(null);
  const newPasswordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.title =
      mode === 'forgot'
        ? bi('Khôi phục mật khẩu · Verune', 'Password Recovery · Verune')
        : bi('Đăng nhập · Verune', 'Sign In · Verune');
  }, [mode, bi]);

  useEffect(() => {
    let active = true;
    request<{ demoMode: boolean; accounts: DemoAccountDescriptor[] }>('/demo/config')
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

  // Resend countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Focus new password field right after OTP pill reaches Verified state
  useEffect(() => {
    if (otpStatus === 'verified') {
      const t = setTimeout(() => newPasswordInputRef.current?.focus(), 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [otpStatus]);

  const emailError = touched.email ? validateEmail(email, locale) : '';
  const passwordError = touched.password ? validateLoginPassword(password, locale) : '';
  const forgotEmailError = forgotEmailTouched ? validateEmail(forgotEmail, locale) : '';
  const newPasswordError = resetTouched.newPassword ? validateNewPassword(newPassword, locale) : '';
  const confirmPasswordError =
    resetTouched.confirmPassword && confirmPassword !== newPassword
      ? bi('Mật khẩu xác nhận chưa trùng khớp.', 'Passwords do not match.')
      : '';

  const performLogin = async (creds: { email: string; password: string }) => {
    setError('');
    setSuccessNotice('');
    const cleanEmail = creds.email.trim().toLowerCase();
    if (validateEmail(cleanEmail, locale) || validateLoginPassword(creds.password, locale)) {
      setTouched({ email: true, password: true });
      requestAnimationFrame(() => loginErrorRef.current?.focus());
      return;
    }
    setSubmitting(true);
    try {
      await login({ email: cleanEmail, password: creds.password });
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bi('Không thể đăng nhập lúc này.', 'Unable to sign in right now.'),
      );
      requestAnimationFrame(() => loginErrorRef.current?.focus());
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    const eErr = validateEmail(email, locale);
    const pErr = validateLoginPassword(password, locale);
    if (eErr || pErr) {
      requestAnimationFrame(() => loginErrorRef.current?.focus());
      return;
    }
    void performLogin({ email: email.trim(), password });
  };

  const openForgotMode = () => {
    setError('');
    setSuccessNotice('');
    setForgotError('');
    setOtpError('');
    setOtpMessage('');
    setForgotEmail(email.trim());
    setForgotEmailTouched(false);
    setForgotStage('email');
    setOtpStatus('collapsed');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setResetTouched({ newPassword: false, confirmPassword: false });
    setMode('forgot');
  };

  const returnToLogin = (prefillEmail?: string, notice?: string) => {
    if (prefillEmail) setEmail(prefillEmail);
    setPassword('');
    setTouched({ email: false, password: false });
    setError('');
    setSuccessNotice(notice ?? '');
    setMode('login');
  };

  const sendOtpCode = async (targetEmail: string, isResend = false) => {
    setForgotError('');
    setOtpError('');
    setSendingCode(true);
    try {
      const res = await requestPasswordReset(targetEmail);
      setCooldown(res.cooldownSeconds);
      setExpiresInMinutes(res.expiresInMinutes);
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setResetTouched({ newPassword: false, confirmPassword: false });
      setForgotStage('verify');
      setOtpMessage(
        isResend
          ? `Đã gửi lại mã 6 số mới tới ${targetEmail} và thông báo cho Quản trị viên.`
          : `Nếu tài khoản tồn tại, mã 6 số đã được gửi qua email (hiệu lực ${res.expiresInMinutes} phút) và đồng thời báo cho Quản trị viên hỗ trợ.`,
      );
      if (isResend) {
        setOtpResetNonce(n => n + 1);
        setOtpStatus('input');
      } else {
        setOtpStatus('collapsed');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi mã xác nhận lúc này.';
      if (isResend) setOtpError(msg);
      else setForgotError(msg);
      requestAnimationFrame(() => forgotErrorRef.current?.focus());
    } finally {
      setSendingCode(false);
    }
  };

  const handleRequestCodeSubmit = (event: FormEvent) => {
    event.preventDefault();
    setForgotEmailTouched(true);
    const err = validateEmail(forgotEmail, locale);
    if (err) {
      requestAnimationFrame(() => forgotErrorRef.current?.focus());
      return;
    }
    void sendOtpCode(forgotEmail.trim().toLowerCase(), false);
  };

  const handleOtpComplete = async (code: string) => {
    setOtpError('');
    setForgotError('');
    setOtpStatus('verifying');
    try {
      const result = await verifyPasswordResetCode(forgotEmail.trim().toLowerCase(), code);
      if (result.ok) {
        setResetToken(result.resetToken);
        setOtpStatus('verified');
        setOtpMessage(
          bi(
            'Mã xác nhận hợp lệ. Thiết lập mật khẩu mới ngay bên dưới.',
            'Code verified. Set your new password below.',
          ),
        );
      } else {
        setOtpError(result.message);
        setOtpStatus('error');
      }
    } catch (err) {
      setOtpError(
        err instanceof Error
          ? err.message
          : bi('Không thể xác thực mã lúc này.', 'Unable to verify code right now.'),
      );
      setOtpStatus('error');
    }
  };

  const handleResetPasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setResetTouched({ newPassword: true, confirmPassword: true });
    setForgotError('');
    const pwErr = validateNewPassword(newPassword, locale);
    const cfErr =
      confirmPassword !== newPassword
        ? bi('Mật khẩu xác nhận chưa trùng khớp.', 'Passwords do not match.')
        : '';
    if (pwErr || cfErr || !resetToken) {
      requestAnimationFrame(() => forgotErrorRef.current?.focus());
      return;
    }

    setResettingPassword(true);
    try {
      const normalized = forgotEmail.trim().toLowerCase();
      await resetPasswordWithToken({
        email: normalized,
        resetToken,
        newPassword,
      });
      returnToLogin(
        normalized,
        bi(
          'Đã cập nhật mật khẩu mới thành công. Mọi phiên cũ đã được đăng xuất — mời bạn đăng nhập lại.',
          'Password updated successfully. All older sessions have been revoked — please sign in again.',
        ),
      );
    } catch (err) {
      setForgotError(
        err instanceof Error
          ? err.message
          : bi('Không thể cập nhật mật khẩu lúc này.', 'Unable to update password right now.'),
      );
      requestAnimationFrame(() => forgotErrorRef.current?.focus());
    } finally {
      setResettingPassword(false);
    }
  };

  const openDemo = () => onNavigate?.('demo');
  const prefetchDemo = () => onPrefetch?.('demo');

  const loginValidationSummary = [
    emailError ? { id: 'login-email', text: emailError } : null,
    passwordError ? { id: 'login-password', text: passwordError } : null,
  ].filter(Boolean) as Array<{ id: string; text: string }>;

  return (
    <div
      ref={stageRef}
      className={cn(
        'relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-6 text-[#f4fafb] sm:px-6 lg:px-10',
        !sharedStage && 'bg-[#061417]',
      )}
    >
      {/* Single Continuous Crisp Ocean Teal Stage Artwork (rendered standalone when not inside PublicStageShell) */}
      {!sharedStage && (
        <>
          <img
            src="/login-stage-vero.webp"
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            style={
              backdropRect
                ? {
                    position: 'absolute',
                    left: `${backdropRect.left}px`,
                    top: `${backdropRect.top}px`,
                    width: `${backdropRect.width}px`,
                    height: `${backdropRect.height}px`,
                    maxWidth: 'none',
                  }
                : undefined
            }
            className={cn(
              'pointer-events-none select-none',
              !backdropRect && 'absolute inset-0 h-full w-full object-cover object-[68%_48%]',
            )}
          />
          <div
            aria-hidden="true"
            style={
              backdropRect
                ? {
                    background: `radial-gradient(ellipse at ${backdropRect.tvX}px ${backdropRect.tvY}px, rgba(12,43,48,0.03) 0%, rgba(6,20,23,0.44) 68%, rgba(4,13,16,0.74) 100%)`,
                  }
                : undefined
            }
            className={cn(
              'pointer-events-none absolute inset-0',
              !backdropRect &&
                'bg-[radial-gradient(ellipse_at_68%_48%,rgba(12,43,48,0.05)_0%,rgba(6,20,23,0.48)_70%,rgba(4,13,16,0.76)_100%)]',
            )}
          />
        </>
      )}

      {/* Spacious Centered Floating Split Glass Card (45/55 split — 1260x720 desktop frame) */}
      <main className="relative z-10 grid w-full max-w-[1260px] overflow-hidden rounded-[28px] border border-white/16 shadow-[0_36px_100px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.12)] lg:min-h-[720px] lg:grid-cols-[45%_55%]">
        {/* Mobile Compact Atmospheric Header Strip revealing the Vero & Verune monitor */}
        <div className="relative h-36 overflow-hidden border-b border-white/12 sm:h-40 lg:hidden">
          <img
            src="/login-stage-vero.webp"
            alt="Verune & Vero"
            className="h-full w-full object-cover object-[68%_46%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09181c]/92 via-[#09181c]/35 to-transparent" />
          <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#09181c]/75 px-2.5 py-1 font-mono text-[10.5px] font-medium text-[#d3b77a] backdrop-blur-md">
              <ShieldCheck className="size-3 text-[#7ce4ee]" aria-hidden="true" />
              <span>NĐ123 · Fraud Shield · SHA-256</span>
            </span>
          </div>
        </div>

        {/* Left Column: Frosted Deep Ocean Teal Auth Surface (static backdrop layer isolated for 60fps child motion) */}
        <section className="relative flex flex-col justify-between px-7 py-8 sm:px-11 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[#09181c]/88 backdrop-blur-xl"
          />

          {/* Clean Top Brand Bar: Logo Left + VI/EN Switcher Right */}
          <header
            className="auth-stagger relative z-10 flex items-center justify-between gap-3"
            style={staggerStyle(0)}
          >
            <a
              href="#login"
              onClick={e => {
                e.preventDefault();
                if (mode === 'forgot') returnToLogin();
                else onNavigate?.('login');
              }}
              className="inline-flex items-center text-[#f6fafb] no-underline transition-opacity hover:opacity-90"
            >
              <VeruneLogo
                iconClassName="size-7.5 rounded-lg ring-1 ring-white/15"
                wordmarkClassName="h-[19px] w-auto text-[#f6fafb]"
              />
            </a>
            <LanguageControl variant="glass" />
          </header>

          {/* Center Form Area: Spacious breathing room & smooth in-place swap */}
          <div className="relative z-10 my-auto py-8">
            <AnimatePresence mode="wait" initial={false}>
              {mode === 'login' ? (
                <m.div
                  key="auth-mode-login"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={PANEL_TRANSITION}
                  className="space-y-6"
                >
                  {/* Heading & Concise Subtitle */}
                  <div className="auth-stagger space-y-2" style={staggerStyle(50)}>
                    <h1 className="m-0 text-[28px] leading-[1.18] font-semibold tracking-tight text-balance text-[#f6fafb]">
                      {bi('Đăng nhập Verune', 'Sign in to Verune')}
                    </h1>
                    <p className="m-0 max-w-[40ch] text-[14px] leading-relaxed text-[#9cbac1]">
                      {bi(
                        'Đối chiếu hóa đơn tự động, Fraud Shield và sổ kiểm toán SHA-256 trong không gian doanh nghiệp.',
                        'Automated invoice verification, Fraud Shield, and SHA-256 audit ledger for your enterprise.',
                      )}
                    </p>
                  </div>

                  {connectionError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#ff9da1]/35 bg-[#49252a]/70 p-3.5 text-xs text-[#ffd2d6]"
                    >
                      <p className="m-0 font-medium">{connectionError}</p>
                      {onRetry && (
                        <button
                          type="button"
                          onClick={onRetry}
                          className="mt-2 inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 font-semibold text-[#f8f7f2] underline underline-offset-4"
                        >
                          <RefreshCw className="size-3.5" aria-hidden="true" />
                          <span>{bi('Thử kết nối lại', 'Retry connection')}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {successNotice && (
                    <div
                      role="status"
                      aria-live="polite"
                      data-testid="auth-success-notice"
                      className="flex items-start gap-2.5 rounded-xl border border-[#89ddb4]/35 bg-[#143528]/80 px-3.5 py-3 text-xs leading-relaxed text-[#d7f5e5]"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#89ddb4]" aria-hidden="true" />
                      <span>{successNotice}</span>
                    </div>
                  )}

                  {!isAuthConfigured && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#ff9da1]/35 bg-[#49252a]/70 px-3.5 py-3 text-xs text-[#ffd2d6]"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#ff9da1]" aria-hidden="true" />
                      <span>Dịch vụ xác thực chưa được cấu hình (VITE_API_URL).</span>
                    </div>
                  )}

                  {/* Focusable Error Summary (ui-ux-pro-max WCAG Form Accessibility) */}
                  {(error || loginValidationSummary.length > 0) && (
                    <div
                      ref={loginErrorRef}
                      tabIndex={-1}
                      role="alert"
                      aria-live="assertive"
                      className="rounded-xl border border-[#ff9da1]/40 bg-[#49252a]/75 px-3.5 py-3 text-xs text-[#ffd2d6] outline-none"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#ff9da1]" aria-hidden="true" />
                        <div className="min-w-0 space-y-1">
                          {error && <p className="m-0 font-medium text-[#ffe3e5]">{error}</p>}
                          {loginValidationSummary.length > 0 && (
                            <ul className="m-0 list-none space-y-0.5 p-0">
                              {loginValidationSummary.map(item => (
                                <li key={item.id}>
                                  <a
                                    href={`#${item.id}`}
                                    onClick={e => {
                                      e.preventDefault();
                                      document.getElementById(item.id)?.focus();
                                    }}
                                    className="text-[#ffd2d6] underline underline-offset-2 hover:text-white"
                                  >
                                    {item.text}
                                  </a>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-5" noValidate>
                    {/* Email Field */}
                    <div className="auth-stagger space-y-2" style={staggerStyle(110)}>
                      <label
                        htmlFor="login-email"
                        className="block text-[13px] font-medium text-[#ddeae3]"
                      >
                        {bi('Email doanh nghiệp', 'Work email')}
                      </label>
                      <div className="relative flex items-center">
                        <Mail
                          className="pointer-events-none absolute left-3.5 size-4 text-[#8ea59a]"
                          aria-hidden="true"
                        />
                        <input
                          id="login-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          placeholder="admin@verune.vn"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          onBlur={() => {
                            if (email.trim() !== '') {
                              setTouched(prev => ({ ...prev, email: true }));
                            }
                          }}
                          aria-invalid={Boolean(emailError) || undefined}
                          aria-describedby={emailError ? 'login-email-error' : undefined}
                          disabled={submitting}
                          required
                          className={cn(
                            DARK_INPUT_BASE,
                            'pr-3.5 pl-10',
                            emailError ? DARK_INPUT_ERROR : DARK_INPUT_VALID,
                          )}
                        />
                      </div>
                      {emailError && (
                        <p id="login-email-error" className="m-0 text-xs text-[#ffadb4]">
                          {emailError}
                        </p>
                      )}
                    </div>

                    {/* Password Field + F-Scan Right-Aligned Forgot Password Link */}
                    <div className="auth-stagger space-y-2" style={staggerStyle(170)}>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-password"
                          className="text-[13px] font-medium text-[#ddeae3]"
                        >
                          {bi('Mật khẩu', 'Password')}
                        </label>
                        <button
                          type="button"
                          onClick={openForgotMode}
                          data-testid="forgot-password-btn"
                          className="cursor-pointer rounded px-1 py-0.5 text-[13px] font-medium text-[#7ce4ee] transition-colors hover:text-[#b4f2f8] hover:underline underline-offset-4"
                        >
                          {bi('Quên mật khẩu?', 'Forgot password?')}
                        </button>
                      </div>
                      <div className="relative flex items-center">
                        <Lock
                          className="pointer-events-none absolute left-3.5 size-4 text-[#8ea59a]"
                          aria-hidden="true"
                        />
                        <input
                          id="login-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder={bi('Nhập mật khẩu của bạn', 'Enter your password')}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          onBlur={() => {
                            if (password !== '') {
                              setTouched(prev => ({ ...prev, password: true }));
                            }
                          }}
                          aria-invalid={Boolean(passwordError) || undefined}
                          aria-describedby={passwordError ? 'login-password-error' : undefined}
                          disabled={submitting}
                          required
                          className={cn(
                            DARK_INPUT_BASE,
                            'pr-11 pl-10',
                            passwordError ? DARK_INPUT_ERROR : DARK_INPUT_VALID,
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(v => !v)}
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-1.5 inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-[#95aca1] transition-colors hover:bg-white/[0.08] hover:text-[#f5faf7]"
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {passwordError && (
                        <p id="login-password-error" className="m-0 text-xs text-[#ffadb4]">
                          {passwordError}
                        </p>
                      )}
                    </div>

                    {/* Primary High-Contrast Submit Button */}
                    <div className="auth-stagger pt-1.5" style={staggerStyle(230)}>
                      <button
                        type="submit"
                        disabled={!isAuthConfigured || submitting}
                        data-testid="auth-submit-btn"
                        className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f6fafb] px-5 text-[14.5px] font-semibold text-[#0c2b30] shadow-[0_8px_24px_rgba(0,0,0,0.28)] transition-[background-color,transform,box-shadow] duration-150 hover:bg-[#dff6f9] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        {submitting && (
                          <span
                            aria-hidden="true"
                            className="size-4 animate-spin rounded-full border-2 border-[#0c2b30]/25 border-t-[#0c2b30]"
                          />
                        )}
                        <span>{submitting ? bi('Đang xác thực…', 'Signing in…') : bi('Đăng nhập', 'Sign in')}</span>
                        {!submitting && <ArrowRight className="size-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </form>

                  {/* Bottom Divider + Sandbox Demo & Optional Quick Roles */}
                  <div className="auth-stagger space-y-3.5 pt-1" style={staggerStyle(290)}>
                    <div className="flex items-center gap-3.5">
                      <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                      <span className="text-[11.5px] font-medium text-[#84a6ae]">
                        {bi('hoặc trải nghiệm nhanh', 'or try instantly')}
                      </span>
                      <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                    </div>

                    <button
                      type="button"
                      onClick={openDemo}
                      onMouseEnter={prefetchDemo}
                      onFocus={prefetchDemo}
                      data-testid="landing-demo-cta"
                      className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-white/14 bg-white/[0.045] px-5 text-[13.5px] font-medium text-[#e7f5f7] transition-[background-color,border-color,transform] duration-150 hover:border-[#2ec4d6]/55 hover:bg-white/[0.09] active:scale-[0.985]"
                    >
                      <FlaskConical className="size-4 text-[#7ce4ee]" aria-hidden="true" />
                      <span>
                        {bi('Tạo tài khoản & Trải nghiệm Sandbox Demo', 'Create Sandbox & Try Live Demo')}
                      </span>
                    </button>

                    {demoAccounts.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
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
                            title={`${bi('Đăng nhập nhanh', 'Quick sign in')}: ${acc.email}`}
                            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-white/12 bg-white/[0.03] px-2 text-xs font-medium text-[#d4e4dc] transition-[background-color,border-color,transform] duration-150 hover:border-[#d3b77a]/50 hover:bg-white/[0.08] hover:text-white active:scale-[0.98] disabled:opacity-50"
                          >
                            <span className="truncate">{getRoleLabel(acc.role, locale)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </m.div>
              ) : (
                <m.div
                  key={`auth-mode-forgot-${forgotStage}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={PANEL_TRANSITION}
                  className="space-y-5"
                >
                  <button
                    type="button"
                    onClick={() => returnToLogin(forgotEmail.trim() || undefined)}
                    data-testid="forgot-back-btn"
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-xs font-medium text-[#9cb5a9] transition-colors hover:text-[#f8f7f2]"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    <span>{bi('Quay lại đăng nhập', 'Back to sign in')}</span>
                  </button>

                  {forgotStage === 'email' ? (
                    <>
                      <div className="space-y-1.5">
                        <h1 className="m-0 text-[24px] leading-[1.2] font-semibold tracking-tight text-balance text-[#f8f7f2]">
                          {bi('Khôi phục mật khẩu', 'Recover password')}
                        </h1>
                        <p className="m-0 text-[13.5px] leading-relaxed text-[#a8beb3]">
                          {bi(
                            'Nhập email nội bộ để nhận mã xác nhận 6 số. Hệ thống đồng thời gửi thông báo ưu tiên tới Quản trị viên để hỗ trợ nhanh khi cần.',
                            'Enter your work email for a 6-digit verification code. Enterprise Admins are also notified for quick assistance.',
                          )}
                        </p>
                      </div>

                      {forgotError && (
                        <div
                          ref={forgotErrorRef}
                          tabIndex={-1}
                          role="alert"
                          className="flex items-start gap-2 rounded-xl border border-[#ff9da1]/40 bg-[#49252a]/75 px-3.5 py-3 text-xs text-[#ffd2d6] outline-none"
                        >
                          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#ff9da1]" aria-hidden="true" />
                          <span>{forgotError}</span>
                        </div>
                      )}

                      <form onSubmit={handleRequestCodeSubmit} className="space-y-4" noValidate>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="forgot-email"
                            className="block text-[12.5px] font-medium text-[#ddeae3]"
                          >
                            Email tài khoản doanh nghiệp
                          </label>
                          <div className="relative flex items-center">
                            <Mail
                              className="pointer-events-none absolute left-3.5 size-4 text-[#8ea59a]"
                              aria-hidden="true"
                            />
                            <input
                              id="forgot-email"
                              name="forgotEmail"
                              type="email"
                              autoComplete="email"
                              placeholder="ketoan@verune.vn"
                              value={forgotEmail}
                              onChange={e => setForgotEmail(e.target.value)}
                              onBlur={() => {
                                if (forgotEmail.trim() !== '') setForgotEmailTouched(true);
                              }}
                              aria-invalid={Boolean(forgotEmailError) || undefined}
                              aria-describedby={forgotEmailError ? 'forgot-email-error' : undefined}
                              disabled={sendingCode}
                              required
                              className={cn(
                                DARK_INPUT_BASE,
                                'pr-3.5 pl-10',
                                forgotEmailError ? DARK_INPUT_ERROR : DARK_INPUT_VALID,
                              )}
                            />
                          </div>
                          {forgotEmailError && (
                            <p id="forgot-email-error" className="m-0 text-xs text-[#ffadb4]">
                              {forgotEmailError}
                            </p>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={!isAuthConfigured || sendingCode}
                          data-testid="forgot-send-code-btn"
                          className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f6fafb] px-4 text-[14px] font-semibold text-[#0c2b30] shadow-[0_8px_24px_rgba(0,0,0,0.28)] transition-[background-color,transform] duration-150 hover:bg-[#dff6f9] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          {sendingCode && (
                            <span
                              aria-hidden="true"
                              className="size-4 animate-spin rounded-full border-2 border-[#0c2b30]/25 border-t-[#0c2b30]"
                            />
                          )}
                          <span>{sendingCode ? 'Đang gửi mã…' : 'Gửi mã xác nhận 6 số'}</span>
                          {!sendingCode && <ArrowRight className="size-4" aria-hidden="true" />}
                        </button>
                      </form>
                    </>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <h1 className="m-0 text-[24px] leading-[1.2] font-semibold tracking-tight text-balance text-[#f8f7f2]">
                          {otpStatus === 'verified' ? 'Đặt mật khẩu mới' : 'Xác thực mã 6 số'}
                        </h1>
                        <p className="m-0 text-[13px] leading-relaxed text-[#a8beb3]">
                          {otpMessage || `Nhập mã 6 số gửi tới ${forgotEmail} (hiệu lực ${expiresInMinutes} phút).`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs">
                        <span className="truncate font-mono text-[#d8eae0]">{forgotEmail}</span>
                        {otpStatus !== 'verified' && (
                          <button
                            type="button"
                            onClick={() => {
                              setForgotStage('email');
                              setOtpError('');
                              setForgotError('');
                            }}
                            className="shrink-0 cursor-pointer font-medium text-[#7ce4ee] hover:underline underline-offset-4"
                          >
                            Đổi email
                          </button>
                        )}
                      </div>

                      {/* Morphing 6-Digit OTP Pill */}
                      <div className="space-y-2.5 py-1">
                        <OtpMorphPill
                          surface="forest"
                          status={otpStatus}
                          onStatusChange={setOtpStatus}
                          onComplete={code => void handleOtpComplete(code)}
                          autoExpand
                          resetNonce={otpResetNonce}
                          disabled={sendingCode || resettingPassword}
                        />

                        {otpError && (
                          <p
                            role="alert"
                            data-testid="otp-error-text"
                            className="m-0 text-center text-xs font-medium text-[#ffadb4]"
                          >
                            {otpError}
                          </p>
                        )}

                        {otpStatus !== 'verified' && (
                          <div className="flex items-center justify-center gap-2 pt-0.5 text-xs text-[#97afa4]">
                            <span>Chưa nhận được mã?</span>
                            {cooldown > 0 ? (
                              <span className="font-mono text-[#d3b77a] tabular-nums">
                                Gửi lại sau {cooldown}s
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={sendingCode}
                                onClick={() => void sendOtpCode(forgotEmail.trim().toLowerCase(), true)}
                                className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#7ce4ee] hover:underline underline-offset-4 disabled:opacity-50"
                              >
                                <RotateCcw className="size-3" aria-hidden="true" />
                                <span>Gửi lại mã</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Smoothly revealed New Password Form once OTP Pill turns Verified */}
                      <AnimatePresence initial={false}>
                        {otpStatus === 'verified' && (
                          <m.form
                            key="reset-new-password-form"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                            transition={PANEL_TRANSITION}
                            onSubmit={handleResetPasswordSubmit}
                            className="space-y-3.5 border-t border-white/10 pt-4"
                            noValidate
                          >
                            {forgotError && (
                              <div
                                ref={forgotErrorRef}
                                tabIndex={-1}
                                role="alert"
                                className="flex items-start gap-2 rounded-xl border border-[#ff9da1]/40 bg-[#49252a]/75 px-3.5 py-3 text-xs text-[#ffd2d6] outline-none"
                              >
                                <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#ff9da1]" aria-hidden="true" />
                                <span>{forgotError}</span>
                              </div>
                            )}

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="reset-new-password"
                                  className="text-[12.5px] font-medium text-[#ddeae3]"
                                >
                                  Mật khẩu mới
                                </label>
                                <span
                                  className={cn(
                                    'font-mono text-[11px] tabular-nums',
                                    newPassword.length >= 12 ? 'text-[#7ce4ee]' : 'text-[#84a6ae]',
                                  )}
                                >
                                  {newPassword.length}/12+ ký tự
                                </span>
                              </div>
                              <div className="relative flex items-center">
                                <Lock
                                  className="pointer-events-none absolute left-3.5 size-4 text-[#8ea59a]"
                                  aria-hidden="true"
                                />
                                <input
                                  ref={newPasswordInputRef}
                                  id="reset-new-password"
                                  name="newPassword"
                                  type={showNewPassword ? 'text' : 'password'}
                                  autoComplete="new-password"
                                  placeholder="Tối thiểu 12 ký tự"
                                  value={newPassword}
                                  onChange={e => setNewPassword(e.target.value)}
                                  onBlur={() => {
                                    if (newPassword !== '') {
                                      setResetTouched(prev => ({ ...prev, newPassword: true }));
                                    }
                                  }}
                                  aria-invalid={Boolean(newPasswordError) || undefined}
                                  disabled={resettingPassword}
                                  required
                                  className={cn(
                                    DARK_INPUT_BASE,
                                    'pr-11 pl-10',
                                    newPasswordError ? DARK_INPUT_ERROR : DARK_INPUT_VALID,
                                  )}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowNewPassword(v => !v)}
                                  aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                                  className="absolute right-1.5 inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-[#95aca1] transition-colors hover:bg-white/[0.08] hover:text-[#f5faf7]"
                                >
                                  {showNewPassword ? (
                                    <EyeOff className="size-4" aria-hidden="true" />
                                  ) : (
                                    <Eye className="size-4" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                              {newPasswordError && (
                                <p className="m-0 text-xs text-[#ffadb4]">{newPasswordError}</p>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor="reset-confirm-password"
                                className="block text-[12.5px] font-medium text-[#ddeae3]"
                              >
                                Xác nhận mật khẩu mới
                              </label>
                              <div className="relative flex items-center">
                                <Lock
                                  className="pointer-events-none absolute left-3.5 size-4 text-[#8ea59a]"
                                  aria-hidden="true"
                                />
                                <input
                                  id="reset-confirm-password"
                                  name="confirmPassword"
                                  type={showNewPassword ? 'text' : 'password'}
                                  autoComplete="new-password"
                                  placeholder="Nhập lại mật khẩu mới"
                                  value={confirmPassword}
                                  onChange={e => setConfirmPassword(e.target.value)}
                                  onBlur={() => {
                                    if (confirmPassword !== '') {
                                      setResetTouched(prev => ({ ...prev, confirmPassword: true }));
                                    }
                                  }}
                                  aria-invalid={Boolean(confirmPasswordError) || undefined}
                                  disabled={resettingPassword}
                                  required
                                  className={cn(
                                    DARK_INPUT_BASE,
                                    'pr-3.5 pl-10',
                                    confirmPasswordError ? DARK_INPUT_ERROR : DARK_INPUT_VALID,
                                  )}
                                />
                              </div>
                              {confirmPasswordError && (
                                <p className="m-0 text-xs text-[#ffadb4]">{confirmPasswordError}</p>
                              )}
                            </div>

                            <button
                              type="submit"
                              disabled={resettingPassword}
                              data-testid="reset-password-submit-btn"
                              className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2ec4d6] px-4 text-[14px] font-semibold text-[#052026] shadow-[0_8px_24px_rgba(46,196,214,0.24)] transition-[background-color,transform] duration-150 hover:bg-[#4dd2e2] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
                            >
                              {resettingPassword && (
                                <span
                                  aria-hidden="true"
                                  className="size-4 animate-spin rounded-full border-2 border-[#052026]/25 border-t-[#052026]"
                                />
                              )}
                              <span>
                                {resettingPassword
                                  ? bi('Đang cập nhật…', 'Updating…')
                                  : bi('Cập nhật mật khẩu mới', 'Update New Password')}
                              </span>
                            </button>
                          </m.form>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </m.div>
              )}
            </AnimatePresence>
          </div>

          {/* Minimal Enterprise Security Footer */}
          <footer
            className="auth-stagger relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-[11.5px] text-[#839b90]"
            style={staggerStyle(340)}
          >
            <span>© 2026 Verune Enterprise</span>
            <span className="font-mono">HttpOnly · CSRF · RBAC</span>
          </footer>
        </section>

        {/* Right Column: Clear Glass Window Framing the Centered Glowing Vero & Verune Monitor */}
        <aside
          ref={glassRef}
          data-auth-tv-window="true"
          aria-label="Giới thiệu ngắn Verune"
          className="relative hidden flex-col justify-between bg-transparent p-8 ring-1 ring-inset ring-white/10 lg:flex"
        >
          {/* Subtle top-right badge keeping the central monitor 100% unobstructed */}
          <div className="auth-stagger flex justify-end" style={staggerStyle(120)}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/16 bg-[#081a1f]/60 px-3 py-1 font-mono text-[11px] text-[#d3b77a] backdrop-blur-md">
              <ShieldCheck className="size-3.5 text-[#7ce4ee]" aria-hidden="true" />
              <span>Verune · Enterprise Control</span>
            </span>
          </div>

          {/* 3 Ascending Right-Aligned Staircase Chips anchored cleanly at bottom-right */}
          <div className="flex flex-col items-end gap-2">
            {STAGE_CHIPS.map(chip => {
              const Icon = chip.icon;
              const label = bi(chip.labelVi, chip.labelEn);
              return (
                <span
                  key={chip.labelVi}
                  style={staggerStyle(chip.delay)}
                  className={cn(
                    'auth-stagger inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border shadow-[0_6px_18px_rgba(0,0,0,0.28)] backdrop-blur-md transition-[border-color,background-color,transform] duration-150 hover:-translate-x-0.5 hover:border-[#2ec4d6]/55 hover:bg-[#0a2127]/90',
                    chip.tierClass,
                  )}
                >
                  <Icon className="size-3.5 shrink-0 text-[#7ce4ee]" aria-hidden="true" />
                  <span>{label}</span>
                </span>
              );
            })}
          </div>
        </aside>
      </main>
    </div>
  );
}
