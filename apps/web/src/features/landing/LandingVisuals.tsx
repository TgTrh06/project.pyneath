import type { RefObject } from 'react';
import { m, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { cn } from '../../shared/lib/cn';

/**
 * Tiny 3x3px pixel markers placed at corners of Pixel-Modern glass cards.
 */
export function PixelCornerTicks({ className }: { className?: string }) {
  return (
    <span className={cn('pointer-events-none absolute inset-0 select-none', className)} aria-hidden="true">
      <span className="absolute top-1 left-1 h-[3px] w-[3px] bg-primary/55" />
      <span className="absolute top-1 right-1 h-[3px] w-[3px] bg-primary/55" />
      <span className="absolute bottom-1 left-1 h-[3px] w-[3px] bg-primary/55" />
      <span className="absolute right-1 bottom-1 h-[3px] w-[3px] bg-primary/55" />
    </span>
  );
}

const MOTE_POSITIONS: Array<{
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  tone: 'primary' | 'grass';
}> = [
  { left: '7%', top: '20%', size: 6, delay: '0s', duration: '6.8s', tone: 'primary' },
  { left: '15%', top: '46%', size: 4, delay: '-2.2s', duration: '7.6s', tone: 'grass' },
  { left: '24%', top: '15%', size: 6, delay: '-5.1s', duration: '6.4s', tone: 'grass' },
  { left: '34%', top: '62%', size: 4, delay: '-3.1s', duration: '7.9s', tone: 'primary' },
  { left: '43%', top: '23%', size: 4, delay: '-1.4s', duration: '6.2s', tone: 'primary' },
  { left: '54%', top: '68%', size: 6, delay: '-4.8s', duration: '7.4s', tone: 'grass' },
  { left: '63%', top: '16%', size: 6, delay: '-6.3s', duration: '8.1s', tone: 'primary' },
  { left: '73%', top: '42%', size: 8, delay: '-3.7s', duration: '7.2s', tone: 'grass' },
  { left: '82%', top: '64%', size: 5, delay: '-1.9s', duration: '6.6s', tone: 'primary' },
  { left: '87%', top: '21%', size: 4, delay: '-4.4s', duration: '7.5s', tone: 'primary' },
  { left: '91%', top: '50%', size: 6, delay: '-7.2s', duration: '8.0s', tone: 'grass' },
  { left: '48%', top: '40%', size: 5, delay: '-2.8s', duration: '6.9s', tone: 'grass' },
];

/**
 * Dreamy Pixel mist bands & glowing square fireflies drifting gently across the Hero sky.
 */
export function FloatingLightMotes({
  className,
  pointerX,
  pointerY,
}: {
  className?: string;
  pointerX?: MotionValue<number>;
  pointerY?: MotionValue<number>;
}) {
  const prefersReduced = useReducedMotion();
  const zeroX = useMotionValue(0);
  const zeroY = useMotionValue(0);
  const px = pointerX ?? zeroX;
  const py = pointerY ?? zeroY;

  const mistX = useTransform(px, [-1, 1], [-6, 6]);
  const mistY = useTransform(py, [-1, 1], [-3, 3]);
  const moteX = useTransform(px, [-1, 1], [-10, 10]);
  const moteY = useTransform(py, [-1, 1], [-6, 6]);

  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden select-none', className)}
      aria-hidden="true"
    >
      {/* Subtle drifting stepped pixel mist bands */}
      <m.div
        className="pointer-events-none absolute -inset-x-6 top-[12%] h-40 will-change-transform"
        style={prefersReduced ? undefined : { x: mistX, y: mistY }}
      >
        <div className="ethereal-mist-a mx-auto flex max-w-5xl items-center justify-between px-10">
          <div className="h-3 w-48 bg-[var(--pine-light)]/10 shadow-[28px_8px_0_var(--canopy-glow)]" />
          <div className="h-2.5 w-36 bg-[var(--primary)]/10 shadow-[-24px_6px_0_var(--canopy-glow)]" />
        </div>
        <div className="ethereal-mist-b mx-auto mt-14 flex max-w-4xl items-center justify-center">
          <div className="h-3 w-64 bg-[var(--pine-light)]/8 shadow-[36px_10px_0_var(--canopy-glow)]" />
        </div>
      </m.div>

      {/* Glowing square pixel fireflies */}
      <m.div
        className="pointer-events-none absolute -inset-4 will-change-transform"
        style={prefersReduced ? undefined : { x: moteX, y: moteY }}
      >
        {MOTE_POSITIONS.map((item, idx) => (
          <span
            key={idx}
            className={cn(
              'ethereal-firefly absolute rounded-none',
              item.tone === 'primary' ? 'bg-[var(--pine-light)]/75' : 'bg-[var(--grass-tip)]/80',
            )}
            style={{
              left: item.left,
              top: item.top,
              width: `${item.size}px`,
              height: `${item.size}px`,
              animationDelay: item.delay,
              animationDuration: item.duration,
              boxShadow:
                item.tone === 'primary'
                  ? '0 0 12px color-mix(in srgb, var(--pine-light) 65%, transparent)'
                  : '0 0 12px color-mix(in srgb, var(--grass-tip) 68%, transparent)',
            }}
          />
        ))}
      </m.div>
    </div>
  );
}

function PixelTreeSilhouette({
  x,
  y,
  scale = 1,
  fill,
  capFill,
  opacity = 1,
}: {
  x: number;
  y: number;
  scale?: number;
  fill: string;
  capFill?: string;
  opacity?: number;
}) {
  const top = capFill ?? fill;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      <rect x="-2" y="-8" width="4" height="8" fill="var(--chestnut)" opacity="0.82" />
      <rect x="-14" y="-16" width="28" height="8" fill={fill} />
      <rect x="-11" y="-24" width="22" height="8" fill={fill} />
      <rect x="-8" y="-32" width="16" height="8" fill={top} />
      <rect x="-5" y="-40" width="10" height="8" fill={top} />
      <rect x="-2" y="-46" width="4" height="6" fill="var(--pine-light)" />
    </g>
  );
}

/**
 * 4-Layer Pixel Art Pine, Misted Ridge & Terraced Grass Meadow with 60fps Scroll + Spring Pointer Parallax.
 */
export function LandingParallaxForest({
  targetRef,
  variant = 'hero',
  pointerX,
  pointerY,
  className,
}: {
  targetRef: RefObject<HTMLElement | null>;
  variant?: 'hero' | 'closing';
  pointerX?: MotionValue<number>;
  pointerY?: MotionValue<number>;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ['start end', 'end start'],
  });

  const zeroX = useMotionValue(0);
  const zeroY = useMotionValue(0);
  const px = pointerX ?? zeroX;
  const py = pointerY ?? zeroY;

  const farScrollY = useTransform(scrollYProgress, [0, 1], [-20, 26]);
  const distantScrollY = useTransform(scrollYProgress, [0, 1], [-12, 18]);
  const midScrollY = useTransform(scrollYProgress, [0, 1], [-4, 10]);
  const nearScrollY = useTransform(scrollYProgress, [0, 1], [10, -16]);

  const farPtrX = useTransform(px, [-1, 1], [-5, 5]);
  const farPtrY = useTransform(py, [-1, 1], [-2, 2]);
  const distantPtrX = useTransform(px, [-1, 1], [-9, 9]);
  const distantPtrY = useTransform(py, [-1, 1], [-3, 3]);
  const midPtrX = useTransform(px, [-1, 1], [-13, 13]);
  const midPtrY = useTransform(py, [-1, 1], [-5, 5]);
  const nearPtrX = useTransform(px, [-1, 1], [-18, 18]);
  const nearPtrY = useTransform(py, [-1, 1], [-6, 6]);

  return (
    <div
      data-testid={variant === 'hero' ? 'hero-forest' : undefined}
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        variant === 'hero' ? 'h-28 sm:h-36' : 'h-24 sm:h-32',
        className,
      )}
      aria-hidden="true"
    >
      {/* Layer 1: Far misted mountain ridge & low pixel mist band */}
      <m.div
        className="absolute inset-y-0 -inset-x-6 w-[calc(100%+48px)] will-change-transform"
        style={prefersReduced ? undefined : { y: farScrollY, x: farPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: farPtrY }}
        >
          <svg
            viewBox="0 0 1440 144"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            <rect x="0" y="74" width="1440" height="70" fill="var(--pine-mid)" opacity="0.09" />
            <rect x="80" y="64" width="340" height="10" fill="var(--pine-mid)" opacity="0.09" />
            <rect x="540" y="68" width="260" height="6" fill="var(--pine-light)" opacity="0.08" />
            <rect x="880" y="60" width="360" height="14" fill="var(--pine-mid)" opacity="0.09" />
            <rect x="0" y="54" width="1440" height="10" fill="var(--canopy-glow)" opacity="0.7" />
          </svg>
        </m.div>
      </m.div>

      {/* Layer 2: Distant tall pixel pine silhouettes */}
      <m.div
        className="absolute inset-y-0 -inset-x-6 w-[calc(100%+48px)] will-change-transform"
        style={prefersReduced ? undefined : { y: distantScrollY, x: distantPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: distantPtrY }}
        >
          <svg
            viewBox="0 0 1440 144"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            <rect x="0" y="92" width="1440" height="52" fill="var(--pine-mid)" opacity="0.12" />
            <PixelTreeSilhouette x={165} y={96} scale={1.25} fill="var(--pine-mid)" opacity={0.22} />
            <PixelTreeSilhouette x={225} y={98} scale={0.95} fill="var(--pine-mid)" opacity={0.18} />
            <PixelTreeSilhouette x={430} y={96} scale={1.1} fill="var(--pine-mid)" opacity={0.16} />
            <PixelTreeSilhouette x={1020} y={96} scale={1.15} fill="var(--pine-mid)" opacity={0.17} />
            <PixelTreeSilhouette x={1256} y={96} scale={1.3} fill="var(--pine-mid)" opacity={0.22} />
            <PixelTreeSilhouette x={1312} y={98} scale={1.0} fill="var(--pine-mid)" opacity={0.18} />
          </svg>
        </m.div>
      </m.div>

      {/* Layer 3: Mid-ground swaying pixel pine groves & canopy fireflies */}
      <m.div
        className="absolute inset-y-0 -inset-x-6 w-[calc(100%+48px)] will-change-transform"
        style={prefersReduced ? undefined : { y: midScrollY, x: midPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: midPtrY }}
        >
          <svg
            viewBox="0 0 1440 144"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            <rect x="0" y="106" width="1440" height="38" fill="var(--pine-deep)" opacity="0.18" />
            <rect x="260" y="99" width="240" height="7" fill="var(--pine-deep)" opacity="0.18" />
            <rect x="940" y="97" width="280" height="9" fill="var(--pine-deep)" opacity="0.18" />
            <g className="botanical-canopy-sway" style={{ opacity: 0.44 }}>
              <PixelTreeSilhouette x={84} y={118} scale={1.5} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={130} y={120} scale={1.15} fill="var(--pine-mid)" capFill="var(--pine-light)" />
              <PixelTreeSilhouette x={316} y={116} scale={0.95} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={1126} y={116} scale={0.95} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={1344} y={118} scale={1.5} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={1298} y={120} scale={1.08} fill="var(--pine-mid)" capFill="var(--pine-light)" />
            </g>
            <rect x="190" y="72" width="4" height="4" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="1224" y="68" width="4" height="4" fill="var(--pine-light)" className="ethereal-firefly" />
          </svg>
        </m.div>
      </m.div>

      {/* Layer 4: Foreground terraced pixel grass meadow lifting forward in counter-phase */}
      <m.div
        className="relative z-10 -inset-x-6 h-full w-[calc(100%+48px)] will-change-transform"
        style={prefersReduced ? undefined : { y: nearScrollY, x: nearPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: nearPtrY }}
        >
          <svg
            viewBox="0 0 1440 144"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            {/* Layered Pixel Grass Turf */}
            <rect x="0" y="116" width="1440" height="28" fill="var(--grass-mid)" opacity="0.28" />
            <rect x="140" y="110" width="320" height="6" fill="var(--grass-mid)" opacity="0.24" />
            <rect x="590" y="112" width="260" height="4" fill="var(--grass-mid)" opacity="0.22" />
            <rect x="930" y="109" width="350" height="7" fill="var(--grass-mid)" opacity="0.24" />
            <rect x="0" y="128" width="1440" height="16" fill="var(--pine-deep)" opacity="0.22" />

            {/* 6 Swaying Pixel Grass Shoot Clusters Across Full Meadow */}
            <g className="botanical-breeze-a">
              <rect x="96" y="96" width="5" height="20" fill="var(--grass-deep)" opacity="0.72" />
              <rect x="105" y="89" width="5" height="27" fill="var(--grass-tip)" opacity="0.88" />
              <rect x="274" y="95" width="5" height="21" fill="var(--grass-deep)" opacity="0.74" />
              <rect x="283" y="86" width="5" height="30" fill="var(--grass-tip)" opacity="0.9" />
              <rect x="708" y="98" width="5" height="18" fill="var(--grass-mid)" opacity="0.76" />
              <rect x="717" y="90" width="5" height="26" fill="var(--grass-tip)" opacity="0.88" />
            </g>
            <g className="botanical-breeze-b">
              <rect x="492" y="98" width="5" height="18" fill="var(--grass-deep)" opacity="0.68" />
              <rect x="501" y="92" width="5" height="24" fill="var(--grass-mid)" opacity="0.82" />
              <rect x="980" y="96" width="5" height="20" fill="var(--grass-deep)" opacity="0.72" />
              <rect x="990" y="88" width="5" height="28" fill="var(--grass-tip)" opacity="0.86" />
              <rect x="1210" y="95" width="5" height="21" fill="var(--grass-mid)" opacity="0.76" />
              <rect x="1220" y="86" width="5" height="30" fill="var(--grass-tip)" opacity="0.9" />
            </g>

            {/* Meadow Firefly Sparks Above Grass Blades */}
            <rect x="252" y="76" width="4" height="4" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="640" y="84" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="860" y="80" width="4" height="4" fill="var(--pine-light)" className="ethereal-firefly" />
            <rect x="1085" y="78" width="4" height="4" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="1320" y="82" width="5" height="5" fill="var(--pine-light)" className="ethereal-firefly" />
          </svg>
        </m.div>
      </m.div>
    </div>
  );
}

/**
 * Bento 01 Mini-Visual: Pixel-Modern RAG knowledge to Task DAG flow nodes.
 */
export function RagDagMiniVisual() {
  return (
    <div
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-[2px] border border-border/80 bg-background/75 px-3"
      aria-hidden="true"
    >
      <svg viewBox="0 0 260 88" fill="none" shapeRendering="crispEdges" className="h-full w-full max-w-[260px]">
        <path
          d="M66 28 H94 V44 H114 M66 60 H94 V44 H114 M164 44 H196"
          stroke="var(--pine-light)"
          strokeWidth="2"
          opacity="0.75"
        />
        <rect x="12" y="16" width="54" height="24" rx="2" fill="var(--card)" stroke="var(--border)" />
        <text x="39" y="31" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--foreground)">
          Tài liệu
        </text>
        <rect x="12" y="48" width="54" height="24" rx="2" fill="var(--card)" stroke="var(--border)" />
        <text x="39" y="63" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--muted-foreground)">
          Mục tiêu
        </text>
        <rect
          x="110"
          y="30"
          width="58"
          height="28"
          rx="2"
          fill="color-mix(in srgb, var(--primary) 13%, var(--card))"
          stroke="var(--primary)"
          strokeOpacity="0.5"
        />
        <text x="139" y="47" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--primary)">
          Chia nhỏ
        </text>
        <rect x="196" y="30" width="54" height="28" rx="2" fill="var(--card)" stroke="var(--border)" />
        <rect x="203" y="41" width="6" height="6" fill="var(--grass-mid)" />
        <text x="230" y="47" textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--foreground)">
          Đầu việc
        </text>
      </svg>
    </div>
  );
}

/**
 * Bento 02 Mini-Visual: Square Pixel CP-SAT time-blocking respecting protected Habit slots.
 */
export function CpsatScheduleMiniVisual() {
  return (
    <div
      className="grid h-28 w-full content-center gap-2 overflow-hidden rounded-[2px] border border-border/80 bg-background/75 px-3.5 py-2.5"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between gap-2 rounded-[2px] border border-chestnut/40 bg-chestnut/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-chestnut">
        <span className="inline-flex items-center gap-1.5">
          <StaticIcon name="shield" size={12} />
          <span>07:00 · Bảo vệ thói quen</span>
        </span>
        <span className="font-mono text-[10px]">Cố định</span>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-[2px] border border-primary/40 bg-primary/[0.1] px-2.5 py-1.5 text-[11px] font-medium text-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-none bg-primary" />
          <span>09:00 · Tập trung sâu</span>
        </span>
        <span className="font-mono text-[10px] text-primary">Giờ tỉnh táo</span>
      </div>
    </div>
  );
}

/**
 * Bento 03 Mini-Visual: Pixel-Modern Orbital ring paired with Context Handover pill.
 */
export function OrbitalHandoverMiniVisual() {
  return (
    <div
      className="flex h-28 w-full items-center justify-center gap-3.5 overflow-hidden rounded-[2px] border border-border/80 bg-background/75 px-3.5"
      aria-hidden="true"
    >
      <div className="relative grid h-16 w-16 shrink-0 place-items-center">
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <rect x="6" y="6" width="52" height="52" rx="2" fill="none" stroke="var(--border)" strokeWidth="3.5" />
          <rect
            x="6"
            y="6"
            width="52"
            height="52"
            rx="2"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="3.5"
            strokeDasharray="208"
            strokeDashoffset="54"
          />
        </svg>
        <span className="absolute font-mono text-[11px] font-semibold text-foreground tabular-nums">
          25:00
        </span>
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="inline-flex w-fit items-center gap-1 rounded-[2px] bg-primary/12 px-2 py-0.5 text-[10px] font-medium text-primary">
          Ghi chú tiếp nối
        </span>
        <span className="truncate text-xs font-medium text-foreground">Mở lại là làm tiếp ngay…</span>
        <span className="text-[11px] text-muted-foreground">Không quên mạch suy nghĩ</span>
      </div>
    </div>
  );
}

/**
 * Pixel-Modern glass Marten Sanctuary showcase featuring floating square Plan Diff chips.
 */
export function MartenSanctuaryStage({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'ethereal-glass-pixel ethereal-sky relative grid place-items-center gap-4 overflow-hidden rounded-[2px] p-7 text-center sm:p-9',
        className,
      )}
    >
      <PixelCornerTicks />

      {/* Pixel pines framing the glass stage behind Marten */}
      <svg
        viewBox="0 0 360 90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full opacity-40 select-none"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <rect x="0" y="72" width="360" height="18" fill="var(--grass-mid)" opacity="0.26" />
        <PixelTreeSilhouette x={48} y={76} scale={0.95} fill="var(--pine-mid)" capFill="var(--pine-light)" />
        <PixelTreeSilhouette x={312} y={76} scale={0.95} fill="var(--pine-mid)" capFill="var(--pine-light)" />
      </svg>

      {/* Floating Pixel Glass Plan Diff Chips */}
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
        <span className="ethereal-float-a ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
          <StaticIcon name="check" size={13} className="text-primary" />
          <span>Không trùng thói quen</span>
        </span>
        <span className="ethereal-float-b ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
          <StaticIcon name="undo" size={13} className="text-chestnut" />
          <span>Áp dụng &amp; Hoàn tác 1 chạm</span>
        </span>
      </div>

      {/* Pixel Marten grounded cleanly on Pixel Meadow */}
      <div className="relative z-10 flex flex-col items-center py-1">
        <MartenMascot size="lg" pose="happy" label="Mascot Marten của Pyneath" />
        <MartenMeadowCluster className="-mt-1.5" />
      </div>

      <p className="relative z-10 m-0 max-w-xs text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
        Marten đồng hành trong Trợ lý AI lập lịch và từng chặng Pomodoro.
      </p>
    </div>
  );
}
