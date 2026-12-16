import type { RefObject } from 'react';
import { m, useReducedMotion, useScroll, useTransform } from 'motion/react';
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
  { left: '8%', top: '20%', size: 6, delay: '0s', duration: '10.5s', tone: 'primary' },
  { left: '17%', top: '44%', size: 4, delay: '-2.2s', duration: '12.4s', tone: 'grass' },
  { left: '27%', top: '16%', size: 6, delay: '-5.1s', duration: '11.2s', tone: 'grass' },
  { left: '43%', top: '24%', size: 4, delay: '-1.4s', duration: '9.8s', tone: 'primary' },
  { left: '64%', top: '17%', size: 6, delay: '-6.3s', duration: '13s', tone: 'primary' },
  { left: '77%', top: '36%', size: 8, delay: '-3.7s', duration: '11.6s', tone: 'grass' },
  { left: '88%', top: '21%', size: 4, delay: '-4.4s', duration: '10.8s', tone: 'primary' },
  { left: '92%', top: '52%', size: 6, delay: '-7.2s', duration: '12.2s', tone: 'grass' },
];

/**
 * Square Pixel fireflies drifting gently across the Hero sky at 60fps.
 */
export function FloatingLightMotes({ className }: { className?: string }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden select-none', className)}
      aria-hidden="true"
    >
      {MOTE_POSITIONS.map((item, idx) => (
        <span
          key={idx}
          className={cn(
            'ethereal-mote absolute rounded-none',
            item.tone === 'primary' ? 'bg-[var(--pine-light)]/60' : 'bg-[var(--grass-tip)]/65',
          )}
          style={{
            left: item.left,
            top: item.top,
            width: `${item.size}px`,
            height: `${item.size}px`,
            animationDelay: item.delay,
            animationDuration: item.duration,
          }}
        />
      ))}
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
 * 3-Layer Pixel Art Pine & Terraced Meadow Horizon with smooth 60fps scroll-linked parallax.
 */
export function LandingParallaxForest({
  targetRef,
  variant = 'hero',
  className,
}: {
  targetRef: RefObject<HTMLElement | null>;
  variant?: 'hero' | 'closing';
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ['start end', 'end start'],
  });

  const farY = useTransform(scrollYProgress, [0, 1], [-8, 12]);
  const midY = useTransform(scrollYProgress, [0, 1], [-3, 7]);

  return (
    <div
      data-testid={variant === 'hero' ? 'hero-forest' : undefined}
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        variant === 'hero' ? 'h-24 sm:h-32' : 'h-20 sm:h-28',
        className,
      )}
      aria-hidden="true"
    >
      {/* Layer 1: Far misted pixel ridge & distant pixel pines */}
      <m.div
        className="absolute inset-0 will-change-transform"
        style={prefersReduced ? undefined : { y: farY }}
      >
        <svg
          viewBox="0 0 1440 132"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="xMidYMax slice"
          shapeRendering="crispEdges"
          className="block h-full w-full"
        >
          <rect x="0" y="76" width="1440" height="56" fill="var(--pine-mid)" opacity="0.1" />
          <rect x="120" y="68" width="280" height="8" fill="var(--pine-mid)" opacity="0.1" />
          <rect x="860" y="64" width="320" height="12" fill="var(--pine-mid)" opacity="0.1" />
          <PixelTreeSilhouette x={170} y={84} scale={1.15} fill="var(--pine-mid)" opacity={0.18} />
          <PixelTreeSilhouette x={1276} y={86} scale={1.2} fill="var(--pine-mid)" opacity={0.18} />
        </svg>
      </m.div>

      {/* Layer 2: Mid-ground pixel pine groves swaying gently */}
      <m.div
        className="absolute inset-0 will-change-transform"
        style={prefersReduced ? undefined : { y: midY }}
      >
        <svg
          viewBox="0 0 1440 132"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="xMidYMax slice"
          shapeRendering="crispEdges"
          className="block h-full w-full"
        >
          <rect x="0" y="96" width="1440" height="36" fill="var(--pine-deep)" opacity="0.14" />
          <rect x="260" y="90" width="220" height="6" fill="var(--pine-deep)" opacity="0.14" />
          <rect x="980" y="88" width="260" height="8" fill="var(--pine-deep)" opacity="0.14" />
          <g className="botanical-canopy-sway" style={{ opacity: 0.38 }}>
            <PixelTreeSilhouette x={84} y={108} scale={1.45} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
            <PixelTreeSilhouette x={126} y={110} scale={1.1} fill="var(--pine-mid)" capFill="var(--pine-light)" />
            <PixelTreeSilhouette x={1344} y={108} scale={1.45} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
            <PixelTreeSilhouette x={1302} y={110} scale={1.0} fill="var(--pine-mid)" capFill="var(--pine-light)" />
          </g>
        </svg>
      </m.div>

      {/* Layer 3: Crisp stepped foreground pixel meadow & swaying grass shoots */}
      <svg
        viewBox="0 0 1440 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="relative z-10 block h-full w-full"
      >
        <rect x="0" y="108" width="1440" height="24" fill="var(--grass-mid)" opacity="0.22" />
        <rect x="180" y="103" width="320" height="5" fill="var(--grass-mid)" opacity="0.18" />
        <rect x="920" y="103" width="340" height="5" fill="var(--grass-mid)" opacity="0.18" />
        <rect x="0" y="118" width="1440" height="14" fill="var(--pine-deep)" opacity="0.16" />

        <g className="botanical-breeze-a">
          <rect x="214" y="88" width="5" height="20" fill="var(--grass-deep)" opacity="0.68" />
          <rect x="223" y="80" width="5" height="28" fill="var(--grass-tip)" opacity="0.84" />
          <rect x="720" y="92" width="5" height="16" fill="var(--grass-mid)" opacity="0.7" />
          <rect x="729" y="84" width="5" height="24" fill="var(--grass-tip)" opacity="0.82" />
        </g>
        <g className="botanical-breeze-b">
          <rect x="1210" y="88" width="5" height="20" fill="var(--grass-mid)" opacity="0.72" />
          <rect x="1220" y="80" width="5" height="28" fill="var(--grass-tip)" opacity="0.84" />
        </g>
      </svg>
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
