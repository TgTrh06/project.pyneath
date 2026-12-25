import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '../shared/lib/cn';
import { CINEMATIC_EASE, SOFT_EASE } from '../shared/lib/motion';
import {
  computeStageBackdropRect,
  estimateAuthGlassCenter,
  type StageBackdropRect,
} from '../shared/lib/stageBackdrop';

export type PublicStageView = 'login' | 'demo';

const STAGE_SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir * 88,
    scale: 0.985,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: {
      duration: 1.15,
      delay: 0.14,
      ease: CINEMATIC_EASE,
    },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir * -88,
    scale: 0.965,
    transition: {
      duration: 0.64,
      ease: SOFT_EASE,
    },
  }),
};

const REDUCED_MOTION_VARIANTS = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.16, ease: SOFT_EASE } },
  exit: { opacity: 0, transition: { duration: 0.14, ease: SOFT_EASE } },
};

/**
 * Persistent shared Ocean Teal stage wrapping `#login` and `#demo`.
 * Keeps `/login-stage-vero.webp` continuously alive across view swaps so switching
 * between Auth and Demo glides smoothly (~1.29s) with parallax depth and zero fake loading veil.
 */
export function PublicStageShell({
  view,
  direction,
  children,
}: {
  view: PublicStageView;
  direction: 1 | -1;
  children: ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();
  const isDemo = view === 'demo';
  const [backdropRect, setBackdropRect] = useState<StageBackdropRect | null>(null);

  const syncBackdrop = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 1024) {
      setBackdropRect(null);
      return;
    }

    const est = estimateAuthGlassCenter(vw, vh);
    setBackdropRect(computeStageBackdropRect(vw, vh, est.x, est.y));
  }, []);

  useLayoutEffect(() => {
    syncBackdrop();
  }, [syncBackdrop]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => syncBackdrop();
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [syncBackdrop]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [view]);

  return (
    <div
      data-testid="public-stage-shell"
      data-stage-view={view}
      className="relative min-h-dvh w-full overflow-x-hidden bg-[#061417] text-[#f4fafb]"
    >
      {/* Persistent Continuous Crisp Ocean Teal Stage Backdrop with Smooth Spatial Parallax */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        <motion.div
          initial={false}
          animate={
            prefersReducedMotion
              ? { x: 0, scale: 1 }
              : isDemo
                ? { x: -36, scale: 1.045 }
                : { x: 0, scale: 1 }
          }
          transition={{ duration: 1.28, ease: CINEMATIC_EASE }}
          style={{ willChange: 'transform' }}
          className="absolute inset-0"
        >
          <img
            src="/login-stage-vero.webp"
            alt=""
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
        </motion.div>

        {/* Crisp outer cinema vignette leaving the centered TV bright on Auth */}
        <div
          style={
            backdropRect
              ? {
                  background: `radial-gradient(ellipse at ${backdropRect.tvX}px ${backdropRect.tvY}px, rgba(12,43,48,0.03) 0%, rgba(6,20,23,0.44) 68%, rgba(4,13,16,0.74) 100%)`,
                }
              : undefined
          }
          className={cn(
            'absolute inset-0',
            !backdropRect &&
              'bg-[radial-gradient(ellipse_at_68%_48%,rgba(12,43,48,0.05)_0%,rgba(6,20,23,0.48)_70%,rgba(4,13,16,0.76)_100%)]',
          )}
        />

        {/* Smooth atmospheric Ocean Teal deepening scrim for Demo Bento readability */}
        <motion.div
          initial={false}
          animate={{ opacity: isDemo ? 1 : 0 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 1.12, ease: CINEMATIC_EASE }}
          style={{ willChange: 'opacity' }}
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(12,43,48,0.52)_0%,rgba(6,20,23,0.82)_58%,rgba(4,13,16,0.92)_100%)]"
        />
      </div>

      {/* Overlapping Directional Spatial Slide between Login and Demo */}
      <div className="relative z-10 min-h-dvh w-full">
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.div
            key={view}
            custom={direction}
            variants={prefersReducedMotion ? REDUCED_MOTION_VARIANTS : STAGE_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="min-h-dvh w-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
