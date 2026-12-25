import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { VeruneLogo } from '../shared/components/brand/BrandMark';
import { useI18n } from '../shared/i18n';
import { CINEMATIC_EASE, SOFT_EASE } from '../shared/lib/motion';
import { computeStageBackdropRect, estimateAuthGlassCenter } from '../shared/lib/stageBackdrop';

export type TvPortalDirection = 'to-demo' | 'to-auth';

type PortalPhase = 'enter' | 'hold' | 'exit';

export function TvPortalTransition({
  direction,
  origin,
  prepareTarget,
  onSwapRoute,
  onComplete,
}: {
  direction: TvPortalDirection;
  origin?: { x: number; y: number } | null;
  prepareTarget?: () => Promise<unknown>;
  onSwapRoute: () => void;
  onComplete: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { bi } = useI18n();
  const [phase, setPhase] = useState<PortalPhase>('enter');
  const [crtOpen, setCrtOpen] = useState(direction === 'to-auth');
  const [cameraFadeOut, setCameraFadeOut] = useState(false);

  const onSwapRef = useRef(onSwapRoute);
  const onCompleteRef = useRef(onComplete);
  const prepareRef = useRef(prepareTarget);
  onSwapRef.current = onSwapRoute;
  onCompleteRef.current = onComplete;
  prepareRef.current = prepareTarget;

  const viewport = useMemo(() => {
    if (typeof window === 'undefined') {
      return { w: 1440, h: 900 };
    }
    return { w: window.innerWidth, h: window.innerHeight };
  }, []);

  const targetAnchor = useMemo(() => {
    if (origin && origin.x > 0 && origin.y > 0) {
      return origin;
    }
    return estimateAuthGlassCenter(viewport.w, viewport.h);
  }, [origin, viewport.h, viewport.w]);

  const backdrop = useMemo(
    () => computeStageBackdropRect(viewport.w, viewport.h, targetAnchor.x, targetAnchor.y),
    [targetAnchor.x, targetAnchor.y, viewport.h, viewport.w],
  );

  const zoomOffsetX = viewport.w / 2 - backdrop.tvX;
  const zoomOffsetY = viewport.h / 2 - backdrop.tvY;

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<void>(resolve => {
        const id = window.setTimeout(resolve, ms);
        timers.push(id);
      });

    const run = async () => {
      const preloadPromise = Promise.resolve(prepareRef.current?.()).catch(() => undefined);

      if (prefersReducedMotion) {
        await Promise.all([wait(90), preloadPromise]);
        if (cancelled) return;
        onSwapRef.current();
        setPhase('exit');
        await wait(140);
        if (!cancelled) onCompleteRef.current();
        return;
      }

      if (direction === 'to-demo') {
        // Phase 1: Camera zooms into the centered CRT TV (0 -> 700ms); CRT phosphor blooms in halfway (340ms)
        await wait(340);
        if (cancelled) return;
        setCrtOpen(true);

        await wait(360);
        if (cancelled) return;
        setPhase('hold');

        // Phase 2: Wait for Showcase chunk readiness & mount cleanly behind the opaque CRT glow
        await preloadPromise;
        if (cancelled) return;
        onSwapRef.current();
        await wait(600);
        if (cancelled) return;

        // Phase 3: Dissolve CRT screen smoothly to reveal the mounted ShowcaseView (~540ms)
        setPhase('exit');
        await wait(540);
        if (!cancelled) onCompleteRef.current();
      } else {
        // Reverse journey (Demo -> Auth):
        // Phase 1: CRT phosphor veil expands smoothly over Demo (0 -> 480ms)
        setCrtOpen(true);
        await wait(480);
        if (cancelled) return;
        setPhase('hold');

        // Phase 2: Mount AuthView silently underneath while CRT scan holds (480 -> 960ms)
        await preloadPromise;
        if (cancelled) return;
        onSwapRef.current();
        await wait(480);
        if (cancelled) return;

        // Phase 3: Dissolve CRT veil while camera pulls smoothly out of TV into exact Auth glass center
        setCrtOpen(false);
        setPhase('exit');
        await wait(640);
        if (cancelled) return;
        setCameraFadeOut(true);
        await wait(240);
        if (!cancelled) onCompleteRef.current();
      }
    };

    void run();
    return () => {
      cancelled = true;
      timers.forEach(id => window.clearTimeout(id));
    };
  }, [direction, prefersReducedMotion]);

  const statusText =
    direction === 'to-demo'
      ? bi('Đang khởi chạy Sandbox Demo…', 'Launching Demo Sandbox…')
      : bi('Quay về cổng đăng nhập…', 'Returning to Sign In…');

  const statusSubtext =
    direction === 'to-demo'
      ? bi('Nạp bộ trích xuất 8 trường NĐ123 & Fraud Shield', 'Loading 8-field Decree 123 OCR & Fraud Shield')
      : bi('Cổng doanh nghiệp Verune · Xác thực bảo mật', 'Verune Enterprise Portal · Secure Sign-in');

  if (prefersReducedMotion) {
    return (
      <motion.div
        aria-live="polite"
        aria-busy="true"
        data-testid="tv-portal-transition"
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === 'exit' ? 0 : 1 }}
        transition={{ duration: 0.12, ease: SOFT_EASE }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-[#071511]"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <VeruneLogo
            iconClassName="size-8 rounded-lg ring-1 ring-[#89ddb4]/30"
            wordmarkClassName="h-[20px] w-auto text-[#f8f7f2]"
          />
          <span className="font-mono text-[12px] text-[#89ddb4]">{statusText}</span>
        </div>
      </motion.div>
    );
  }

  const showCameraLayer = direction === 'to-demo' ? phase !== 'exit' : phase !== 'enter';

  const cameraInitial =
    direction === 'to-demo'
      ? { scale: 1, x: 0, y: 0, opacity: 1 }
      : { scale: 4.8, x: zoomOffsetX, y: zoomOffsetY, opacity: 1 };

  const cameraAnimate =
    direction === 'to-demo'
      ? { scale: 4.8, x: zoomOffsetX, y: zoomOffsetY, opacity: 1 }
      : phase === 'exit'
        ? { scale: 1, x: 0, y: 0, opacity: cameraFadeOut ? 0 : 1 }
        : { scale: 4.8, x: zoomOffsetX, y: zoomOffsetY, opacity: 1 };

  return (
    <motion.div
      aria-live="polite"
      aria-busy="true"
      data-testid="tv-portal-transition"
      data-portal-direction={direction}
      initial={{ opacity: 0 }}
      animate={{
        opacity:
          direction === 'to-demo'
            ? phase === 'exit'
              ? 0
              : 1
            : cameraFadeOut
              ? 0
              : 1,
      }}
      transition={{
        duration:
          phase === 'exit'
            ? direction === 'to-demo'
              ? 0.52
              : 0.24
            : direction === 'to-demo'
              ? 0.18
              : 0.34,
        ease: SOFT_EASE,
      }}
      className="fixed inset-0 z-[100] overflow-hidden bg-[#071511] select-none"
    >
      {/* Layer 1: GPU-composited TV Camera Zoom / Pull-back Stage */}
      {showCameraLayer && (
        <motion.div
          aria-hidden="true"
          initial={cameraInitial}
          animate={cameraAnimate}
          transition={{
            scale: { duration: direction === 'to-demo' ? 0.7 : 0.72, ease: CINEMATIC_EASE },
            x: { duration: direction === 'to-demo' ? 0.7 : 0.72, ease: CINEMATIC_EASE },
            y: { duration: direction === 'to-demo' ? 0.7 : 0.72, ease: CINEMATIC_EASE },
            opacity: { duration: 0.22, ease: SOFT_EASE },
          }}
          style={{
            transformOrigin: `${backdrop.tvX}px ${backdrop.tvY}px`,
            willChange: 'transform, opacity',
          }}
          className="pointer-events-none absolute inset-0"
        >
          <img
            src="/login-stage-vero.webp"
            alt=""
            style={{
              position: 'absolute',
              left: `${backdrop.left}px`,
              top: `${backdrop.top}px`,
              width: `${backdrop.width}px`,
              height: `${backdrop.height}px`,
              maxWidth: 'none',
            }}
            className="pointer-events-none select-none"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at ${backdrop.tvX}px ${backdrop.tvY}px, rgba(16,47,40,0.03) 0%, rgba(6,17,14,0.44) 68%, rgba(4,12,10,0.74) 100%)`,
            }}
          />
        </motion.div>
      )}

      {/* Layer 2: Luminous Emerald-Mint CRT Close-Up Veil + Hairline Scanlines + Vero Status */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: crtOpen ? 1 : 0 }}
        transition={{
          duration: crtOpen ? 0.36 : 0.32,
          ease: SOFT_EASE,
        }}
        style={{ willChange: 'opacity' }}
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        {/* Phosphor CRT glass radial glow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(52,195,143,0.24)_0%,rgba(16,47,40,0.93)_46%,rgba(7,21,17,0.99)_100%)]"
        />

        {/* Ultra-fine CRT horizontal scanline texture */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(137,221,180,0.32) 0px, rgba(137,221,180,0.32) 1px, transparent 1px, transparent 4px)',
          }}
        />

        {/* Sweeping phosphor scan beam */}
        <div
          aria-hidden="true"
          className="crt-scan-beam absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-transparent via-[#89ddb4]/18 to-transparent"
        />

        {/* Center Vero & Verune lockup + live status pill */}
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{
            opacity: crtOpen ? 1 : 0,
            y: crtOpen ? 0 : direction === 'to-demo' ? -6 : 6,
            scale: crtOpen ? 1 : 1.03,
          }}
          transition={{ duration: 0.3, ease: SOFT_EASE }}
          className="relative z-10 flex flex-col items-center gap-4 px-6 text-center"
        >
          <div className="inline-flex items-center justify-center rounded-2xl border border-[#89ddb4]/28 bg-[#0b1f1a]/84 px-6 py-4 shadow-[0_20px_60px_rgba(0,0,0,0.45),0_0_40px_rgba(52,195,143,0.16)]">
            <VeruneLogo
              iconClassName="size-9 rounded-xl ring-1 ring-[#89ddb4]/35"
              wordmarkClassName="h-[22px] w-auto text-[#f8f7f2]"
            />
          </div>

          <div className="space-y-1">
            <p className="m-0 text-[14.5px] font-semibold tracking-tight text-[#eaf7f0]">{statusText}</p>
            <p className="m-0 font-mono text-[11.5px] text-[#89ddb4]/80">{statusSubtext}</p>
          </div>

          {/* Sleek phosphor progress hairline */}
          <div className="h-[2px] w-44 overflow-hidden rounded-full bg-white/10">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: phase === 'enter' ? 0.42 : 1 }}
              transition={{ duration: 0.78, ease: SOFT_EASE }}
              style={{ transformOrigin: '0% 50%' }}
              className="h-full w-full rounded-full bg-gradient-to-r from-[#34c38f] via-[#89ddb4] to-[#f8f7f2]"
            />
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
