import type { ReactNode } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/cn';

export type ActionMorphStatus = 'idle' | 'loading' | 'success' | 'error';

export interface ActionMorphPillProps {
  status: ActionMorphStatus;
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  idleIcon?: ReactNode;
  surface?: 'auto' | 'forest';
  size?: 'sm' | 'md';
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  'data-testid'?: string;
}

const MORPH_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 30,
  mass: 0.72,
};

/**
 * Spring-morphing action pill (sibling to OtpMorphPill).
 * Smoothly transitions between Idle → Loading spinner → Emerald Success or Rose Error shake
 * without shifting surrounding layouts or adding any extra dependency.
 */
export function ActionMorphPill({
  status,
  idleLabel,
  loadingLabel = 'Đang xử lý…',
  successLabel = 'Hoàn tất',
  errorLabel = 'Thử lại',
  idleIcon,
  surface = 'auto',
  size = 'sm',
  onClick,
  type = 'button',
  disabled = false,
  className,
  'data-testid': testId,
}: ActionMorphPillProps) {
  const prefersReducedMotion = useReducedMotion();
  const isForest = surface === 'forest';
  const isBusy = status === 'loading';

  const toneClass =
    status === 'success'
      ? 'bg-[#157a4c] text-[#f7fbfc] border-[#6ee7b7]/45 shadow-[0_6px_20px_rgba(21,122,76,0.34)]'
      : status === 'error'
        ? isForest
          ? 'bg-[#49252a] text-[#ffadb4] border-[#ff9da1]/45'
          : 'bg-rose-soft text-rose border-rose/35'
        : isForest
          ? 'bg-[#f6fafb] text-[#0c2b30] border-white/25 hover:bg-[#dff6f9] shadow-[0_8px_24px_rgba(0,0,0,0.28)]'
          : 'bg-primary text-primary-foreground border-transparent hover:bg-primary-hover shadow-xs';

  const sizeClass =
    size === 'md'
      ? 'h-11 px-5 text-[14px]'
      : 'h-9 px-3.5 text-[13.5px]';

  return (
    <motion.button
      type={type}
      layout={!prefersReducedMotion}
      transition={MORPH_SPRING}
      animate={
        status === 'error' && !prefersReducedMotion
          ? { x: [0, -6, 6, -4, 4, -2, 0] }
          : { x: 0 }
      }
      disabled={disabled || isBusy}
      onClick={onClick}
      data-testid={testId}
      data-morph-status={status}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border font-semibold tracking-tight transition-[background-color,color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60',
        sizeClass,
        toneClass,
        className,
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {status === 'idle' && (
          <motion.span
            key="morph-idle"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-2 whitespace-nowrap"
          >
            {idleIcon}
            <span>{idleLabel}</span>
          </motion.span>
        )}

        {status === 'loading' && (
          <motion.span
            key="morph-loading"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className="size-3.5 animate-spin rounded-full border-2 border-current/25 border-t-current"
            />
            <span>{loadingLabel}</span>
          </motion.span>
        )}

        {status === 'success' && (
          <motion.span
            key="morph-success"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.86 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.9 }}
            transition={MORPH_SPRING}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Check className="size-4 stroke-[2.6]" aria-hidden="true" />
            <span>{successLabel}</span>
          </motion.span>
        )}

        {status === 'error' && (
          <motion.span
            key="morph-error"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <AlertCircle className="size-4" aria-hidden="true" />
            <span>{errorLabel}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
