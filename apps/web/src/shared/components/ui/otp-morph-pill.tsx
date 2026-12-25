import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { Check, Lock } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/cn';

export type OtpMorphStatus = 'collapsed' | 'input' | 'verifying' | 'error' | 'verified';

export interface OtpMorphPillProps {
  /** Number of OTP digits (defaults to 6). */
  length?: number;
  /** Visual surface preset: 'forest' for Dark Forest login stage, 'auto' for app Light/Dark tokens. */
  surface?: 'forest' | 'auto';
  /** Controlled status driven by parent verification flow. */
  status: OtpMorphStatus;
  /** Callback when status transitions locally (e.g. collapsed -> input or after error reset). */
  onStatusChange?: (next: OtpMorphStatus) => void;
  /** Fired automatically as soon as all 6 digits are entered or pasted. */
  onComplete: (code: string) => void;
  /** Auto-morph smoothly from trigger pill into the 6-cell tray right after mount. */
  autoExpand?: boolean;
  /** Optional increment counter to force-clear digits externally (e.g. on resend). */
  resetNonce?: number;
  /** Accessible group label. */
  ariaLabel?: string;
  /** Disable user input. */
  disabled?: boolean;
  className?: string;
}

const PILL_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 30,
  mass: 0.72,
};

const RING_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 34,
  mass: 0.6,
};

function cellRadiusClass(index: number, length: number): string {
  if (index === 0) return 'rounded-l-full rounded-r-xl';
  if (index === length - 1) return 'rounded-r-full rounded-l-xl';
  return 'rounded-xl';
}

function ringBorderRadius(index: number, length: number): string {
  if (index === 0) return '9999px 12px 12px 9999px';
  if (index === length - 1) return '12px 9999px 9999px 12px';
  return '12px';
}

/**
 * Morphing double-bezel 6-digit OTP pill inspired by tactile spring pill transitions.
 * - Morphs cleanly between trigger ("Nhập mã 6 số") → 6 nested cells with sliding focus ring
 *   → compact "Đang xác thực…" spinner pill → Rose shake-and-clear on error or Emerald "Đã xác thực".
 * - Supports full paste (WCAG 2.2 Accessible Authentication), keyboard navigation, and prefers-reduced-motion.
 */
export function OtpMorphPill({
  length = 6,
  surface = 'forest',
  status,
  onStatusChange,
  onComplete,
  autoExpand = true,
  resetNonce = 0,
  ariaLabel = 'Mã xác nhận 6 chữ số',
  disabled = false,
  className,
}: OtpMorphPillProps) {
  const prefersReducedMotion = useReducedMotion();
  const ringLayoutId = useId();
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, () => ''));
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [focused, setFocused] = useState<boolean>(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const completedRef = useRef<string | null>(null);

  const focusSlot = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(length - 1, idx));
    setActiveIndex(clamped);
    requestAnimationFrame(() => {
      inputRefs.current[clamped]?.focus();
      inputRefs.current[clamped]?.select();
    });
  }, [length]);

  // Smoothly auto-morph from compact trigger pill into 6-cell tray so user sees the morph AND types immediately
  useEffect(() => {
    if (!autoExpand || status !== 'collapsed' || disabled) return;
    const delay = prefersReducedMotion ? 0 : 240;
    const timer = setTimeout(() => {
      onStatusChange?.('input');
      focusSlot(0);
    }, delay);
    return () => clearTimeout(timer);
  }, [autoExpand, status, disabled, prefersReducedMotion, onStatusChange, focusSlot]);

  // Focus first cell whenever entering input state
  useEffect(() => {
    if (status === 'input') {
      completedRef.current = null;
      const firstEmpty = digits.findIndex(d => !d);
      focusSlot(firstEmpty === -1 ? length - 1 : firstEmpty);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Clear externally when a fresh code is resent
  useEffect(() => {
    if (resetNonce === 0) return;
    completedRef.current = null;
    setDigits(Array.from({ length }, () => ''));
    if (status === 'input') focusSlot(0);
  }, [resetNonce, length, status, focusSlot]);

  // On verification error: shake with Rose flash, then smoothly clear digits & return focus to cell 0
  useEffect(() => {
    if (status !== 'error') return;
    const delay = prefersReducedMotion ? 160 : 520;
    const timer = setTimeout(() => {
      completedRef.current = null;
      setDigits(Array.from({ length }, () => ''));
      onStatusChange?.('input');
      focusSlot(0);
    }, delay);
    return () => clearTimeout(timer);
  }, [status, length, prefersReducedMotion, onStatusChange, focusSlot]);

  const commitDigits = useCallback(
    (next: string[], focusNextIdx: number) => {
      setDigits(next);
      const joined = next.join('');
      if (joined.length === length && /^\d+$/.test(joined) && completedRef.current !== joined) {
        completedRef.current = joined;
        onComplete(joined);
        return;
      }
      focusSlot(focusNextIdx);
    },
    [length, onComplete, focusSlot],
  );

  const handleDigitInput = (index: number, raw: string) => {
    if (disabled || status !== 'input') return;
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Handle paste / autocomplete / fast multi-digit entry inside a single input event
    if (cleaned.length > 1) {
      const next = [...digits];
      const start = cleaned.length >= length ? 0 : index;
      for (let i = 0; i < cleaned.length && start + i < length; i += 1) {
        next[start + i] = cleaned[i];
      }
      const nextFocus = Math.min(length - 1, start + cleaned.length);
      commitDigits(next, nextFocus);
      return;
    }

    const next = [...digits];
    next[index] = cleaned[0];
    commitDigits(next, Math.min(length - 1, index + 1));
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    if (disabled || status !== 'input') return;
    const text = event.clipboardData.getData('text');
    const cleaned = text.replace(/\D/g, '');
    if (!cleaned) return;
    event.preventDefault();
    const next = [...digits];
    const start = cleaned.length >= length ? 0 : index;
    for (let i = 0; i < cleaned.length && start + i < length; i += 1) {
      next[start + i] = cleaned[i];
    }
    const nextFocus = Math.min(length - 1, start + cleaned.length);
    commitDigits(next, nextFocus);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled || status !== 'input') return;
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        next[index - 1] = '';
        setDigits(next);
        focusSlot(index - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusSlot(index - 1);
      return;
    }
    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault();
      focusSlot(index + 1);
    }
  };

  const isForest = surface === 'forest';
  const isExpanded = status === 'input' || status === 'error';
  const isError = status === 'error';
  const isVerified = status === 'verified';

  const outerShellClass = isForest
    ? 'border-white/14 bg-white/[0.045] shadow-[0_12px_32px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.08)]'
    : 'border-border bg-card shadow-panel';

  const compactInnerClass = isVerified
    ? 'bg-[#196343] text-[#f8f7f2] ring-1 ring-[#89ddb4]/50 shadow-[0_0_24px_rgba(25,99,67,0.45)]'
    : isForest
      ? 'bg-[#142621]/95 text-[#f2f7f4] hover:bg-[#19302a]'
      : 'bg-muted text-foreground hover:bg-secondary';

  return (
    <div className={cn('flex flex-col items-center', className)} data-testid="otp-morph-pill" data-status={status}>
      <motion.div
        layout={!prefersReducedMotion}
        transition={PILL_SPRING}
        animate={
          isError && !prefersReducedMotion
            ? { x: [0, -8, 8, -6, 6, -3, 0] }
            : { x: 0 }
        }
        className={cn(
          'inline-flex items-center justify-center rounded-full border p-[5px] backdrop-blur-md',
          outerShellClass,
          isExpanded ? 'w-full max-w-[332px]' : 'w-auto',
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {status === 'collapsed' && (
            <motion.button
              key="otp-collapsed"
              type="button"
              disabled={disabled}
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              onClick={() => {
                onStatusChange?.('input');
                focusSlot(0);
              }}
              data-testid="otp-trigger-btn"
              className={cn(
                'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-5 text-[13.5px] font-semibold tracking-tight transition-colors active:scale-[0.98] disabled:opacity-50',
                compactInnerClass,
              )}
            >
              <Lock className="size-3.5 text-[#89ddb4]" aria-hidden="true" />
              <span>Nhập mã 6 số</span>
            </motion.button>
          )}

          {isExpanded && (
            <motion.div
              key="otp-cells"
              role="group"
              aria-label={ariaLabel}
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="grid w-full grid-cols-6 gap-1.5"
            >
              {digits.map((digit, index) => {
                const isActive = status === 'input' && focused && activeIndex === index;
                return (
                  <div key={index} className="relative flex h-11 min-w-0 items-center justify-center">
                    <input
                      ref={el => {
                        inputRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={`Chữ số thứ ${index + 1} trên ${length}`}
                      data-testid={`otp-cell-${index}`}
                      value={digit}
                      disabled={disabled || isError}
                      onFocus={() => {
                        setFocused(true);
                        setActiveIndex(index);
                      }}
                      onBlur={() => setFocused(false)}
                      onChange={e => handleDigitInput(index, e.target.value)}
                      onPaste={e => handlePaste(index, e)}
                      onKeyDown={e => handleKeyDown(index, e)}
                      className={cn(
                        'relative z-10 h-11 w-full cursor-text bg-transparent text-center font-mono text-[17px] font-semibold tabular-nums outline-none transition-colors caret-transparent selection:bg-transparent',
                        cellRadiusClass(index, length),
                        isError
                          ? isForest
                            ? 'bg-[#49252a]/90 text-[#ffadb4]'
                            : 'bg-rose-soft text-rose'
                          : isForest
                            ? 'bg-[#152822]/95 text-[#f4faf6] hover:bg-[#1a312a]'
                            : 'bg-muted text-foreground hover:bg-secondary',
                      )}
                    />

                    {/* Blinking custom caret inside active empty cell */}
                    {isActive && !digit && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'otp-caret-blink pointer-events-none absolute z-20 h-4 w-[1.8px] rounded-full',
                          isForest ? 'bg-[#89ddb4]' : 'bg-foreground',
                        )}
                      />
                    )}

                    {/* Sliding layoutId focus outline mirroring exact edge/inner corner radius */}
                    {isActive && (
                      <motion.span
                        layoutId={prefersReducedMotion ? undefined : ringLayoutId}
                        transition={RING_SPRING}
                        aria-hidden="true"
                        style={{ borderRadius: ringBorderRadius(index, length) }}
                        className={cn(
                          'pointer-events-none absolute inset-0 z-20 border-[1.75px]',
                          isForest
                            ? 'border-[#89ddb4] shadow-[0_0_0_3px_rgba(137,221,180,0.16)]'
                            : 'border-foreground shadow-[0_0_0_2px_rgba(37,40,39,0.12)]',
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </motion.div>
          )}

          {status === 'verifying' && (
            <motion.div
              key="otp-verifying"
              role="status"
              aria-live="polite"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              data-testid="otp-verifying-pill"
              className={cn(
                'inline-flex h-11 items-center gap-2.5 rounded-full px-5 text-[13.5px] font-semibold tracking-tight',
                compactInnerClass,
              )}
            >
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-[2px] border-current/25 border-t-[#89ddb4]"
              />
              <span>Đang xác thực…</span>
            </motion.div>
          )}

          {isVerified && (
            <motion.div
              key="otp-verified"
              role="status"
              aria-live="polite"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.86 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.9 }}
              transition={PILL_SPRING}
              data-testid="otp-verified-pill"
              className={cn(
                'inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13.5px] font-semibold tracking-tight',
                compactInnerClass,
              )}
            >
              <motion.span
                initial={prefersReducedMotion ? false : { scale: 0.4, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={PILL_SPRING}
                className="inline-flex items-center justify-center"
                aria-hidden="true"
              >
                <Check className="size-4 stroke-[2.6]" />
              </motion.span>
              <span>Đã xác thực</span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
