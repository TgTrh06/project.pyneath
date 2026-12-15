import type { RefObject } from 'react';
import { m, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { cn } from '../../shared/lib/cn';

const MOTE_POSITIONS: Array<{
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  kind: 'dot' | 'needle';
}> = [
  { left: '9%', top: '18%', size: 6, delay: '0s', duration: '10.5s', kind: 'dot' },
  { left: '19%', top: '42%', size: 10, delay: '-2.2s', duration: '12.4s', kind: 'needle' },
  { left: '28%', top: '14%', size: 5, delay: '-5.1s', duration: '11.2s', kind: 'dot' },
  { left: '46%', top: '20%', size: 4, delay: '-1.4s', duration: '9.8s', kind: 'dot' },
  { left: '66%', top: '15%', size: 6, delay: '-6.3s', duration: '13s', kind: 'dot' },
  { left: '78%', top: '34%', size: 11, delay: '-3.7s', duration: '11.6s', kind: 'needle' },
  { left: '89%', top: '18%', size: 5, delay: '-4.4s', duration: '10.8s', kind: 'dot' },
  { left: '92%', top: '54%', size: 7, delay: '-7.2s', duration: '12.2s', kind: 'dot' },
];

/**
 * Translucent light motes and delicate pine-needle wisps drifting softly in the Hero mist.
 */
export function FloatingLightMotes({ className }: { className?: string }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden select-none', className)}
      aria-hidden="true"
    >
      {MOTE_POSITIONS.map((item, idx) =>
        item.kind === 'dot' ? (
          <span
            key={idx}
            className="ethereal-mote absolute rounded-full bg-[var(--pine-light)]/55 blur-[0.5px]"
            style={{
              left: item.left,
              top: item.top,
              width: `${item.size}px`,
              height: `${item.size}px`,
              animationDelay: item.delay,
              animationDuration: item.duration,
            }}
          />
        ) : (
          <svg
            key={idx}
            width={item.size * 1.4}
            height={item.size}
            viewBox="0 0 18 12"
            fill="none"
            className="ethereal-mote absolute text-[var(--grass-tip)]/65"
            style={{
              left: item.left,
              top: item.top,
              animationDelay: item.delay,
              animationDuration: item.duration,
            }}
          >
            <path d="M2 10 Q8 2 16 4 Q10 10 2 10 Z" fill="currentColor" />
          </svg>
        ),
      )}
    </div>
  );
}

/**
 * 3-layer 2D Pine & Meadow Horizon with subtle scroll-linked parallax that turns off
 * gracefully under prefers-reduced-motion.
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
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        variant === 'hero' ? 'h-24 sm:h-32' : 'h-20 sm:h-28',
        className,
      )}
      aria-hidden="true"
    >
      {/* Layer 1: Far mist ridge & distant pines */}
      <m.div
        className="absolute inset-0 will-change-transform"
        style={prefersReduced ? undefined : { y: farY }}
      >
        <svg
          viewBox="0 0 1440 132"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="xMidYMax slice"
          className="block h-full w-full"
        >
          <path
            d="M0 132 L0 74 Q220 34 480 68 T960 56 T1440 70 L1440 132 Z"
            fill="var(--pine-mid)"
            opacity="0.12"
          />
          <path
            d="M158 92 C142 92 141 77 154 66 C145 63 148 48 160 38 C155 34 160 20 170 15 C180 20 185 34 180 38 C192 48 195 63 186 66 C199 77 198 92 182 92 Z"
            fill="var(--pine-mid)"
            opacity="0.16"
          />
          <path
            d="M1268 94 C1252 94 1251 79 1264 68 C1255 65 1258 50 1270 40 C1265 36 1270 22 1280 17 C1290 22 1295 36 1290 40 C1302 50 1305 65 1296 68 C1309 79 1308 94 1292 94 Z"
            fill="var(--pine-mid)"
            opacity="0.16"
          />
        </svg>
      </m.div>

      {/* Layer 2: Mid rounded pine groves swaying slowly */}
      <m.div
        className="absolute inset-0 will-change-transform"
        style={prefersReduced ? undefined : { y: midY }}
      >
        <svg
          viewBox="0 0 1440 132"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="xMidYMax slice"
          className="block h-full w-full"
        >
          <path
            d="M0 132 L0 94 Q280 72 560 90 T1120 82 T1440 92 L1440 132 Z"
            fill="var(--pine-deep)"
            opacity="0.14"
          />
          <g className="botanical-canopy-sway" style={{ opacity: 0.34 }}>
            <path
              d="M72 110 C56 110 55 95 67 84 C58 80 61 65 73 54 C68 50 73 36 83 30 C93 36 98 50 93 54 C105 65 108 80 99 84 C111 95 110 110 94 110 Z"
              fill="var(--pine-deep)"
            />
            <path
              d="M116 112 C104 112 103 100 112 91 C106 88 108 76 117 68 C113 65 117 54 124 49 C131 54 135 65 131 68 C140 76 142 88 136 91 C145 100 144 112 132 112 Z"
              fill="var(--pine-mid)"
            />
            <path
              d="M1332 112 C1318 112 1317 98 1328 87 C1320 84 1323 70 1334 60 C1329 56 1334 43 1343 37 C1352 43 1357 56 1352 60 C1363 70 1366 84 1358 87 C1369 98 1368 112 1354 112 Z"
              fill="var(--pine-deep)"
            />
          </g>
        </svg>
      </m.div>

      {/* Layer 3: Crisp foreground grass meadow & curved breeze blades */}
      <svg
        viewBox="0 0 1440 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        className="relative z-10 block h-full w-full"
      >
        <path
          d="M0 132 L0 108 Q360 88 740 106 T1440 100 L1440 132 Z"
          fill="var(--grass-mid)"
          opacity="0.22"
        />
        <path
          d="M0 132 L0 118 Q440 105 900 116 T1440 112 L1440 132 Z"
          fill="var(--pine-deep)"
          opacity="0.16"
        />
        <g className="botanical-breeze-a">
          <path d="M214 114 Q209 94 203 86 Q213 96 218 114 Z" fill="var(--grass-deep)" opacity="0.65" />
          <path d="M223 114 Q227 91 235 82 Q230 98 227 114 Z" fill="var(--grass-tip)" opacity="0.82" />
          <path d="M720 116 Q716 99 711 92 Q719 101 723 116 Z" fill="var(--grass-mid)" opacity="0.68" />
          <path d="M728 116 Q732 95 739 87 Q734 102 731 116 Z" fill="var(--grass-tip)" opacity="0.82" />
        </g>
        <g className="botanical-breeze-b">
          <path d="M1210 112 Q1206 95 1200 88 Q1209 96 1213 112 Z" fill="var(--grass-mid)" opacity="0.7" />
          <path d="M1219 112 Q1223 91 1231 82 Q1226 97 1222 112 Z" fill="var(--grass-tip)" opacity="0.84" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Bento 01 Mini-Visual: Connected RAG knowledge to Task DAG flow nodes.
 */
export function RagDagMiniVisual() {
  return (
    <div
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-border/80 bg-background/70 px-3"
      aria-hidden="true"
    >
      <svg viewBox="0 0 260 88" fill="none" className="h-full w-full max-w-[260px]">
        <path
          d="M66 28 C94 28 96 44 122 44 M66 60 C94 60 96 44 122 44 M156 44 C180 44 182 44 202 44"
          stroke="var(--pine-light)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="3 3"
          opacity="0.75"
        />
        <rect x="12" y="16" width="54" height="24" rx="7" fill="var(--card)" stroke="var(--border)" />
        <text x="39" y="31" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--foreground)">
          Tài liệu
        </text>
        <rect x="12" y="48" width="54" height="24" rx="7" fill="var(--card)" stroke="var(--border)" />
        <text x="39" y="63" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--muted-foreground)">
          Mục tiêu
        </text>
        <rect
          x="114"
          y="30"
          width="50"
          height="28"
          rx="8"
          fill="color-mix(in srgb, var(--primary) 12%, var(--card))"
          stroke="var(--primary)"
          strokeOpacity="0.45"
        />
        <text x="139" y="47" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--primary)">
          DAG
        </text>
        <rect x="196" y="30" width="54" height="28" rx="8" fill="var(--card)" stroke="var(--border)" />
        <circle cx="207" cy="44" r="3" fill="var(--grass-mid)" />
        <text x="228" y="47" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--foreground)">
          Việc
        </text>
      </svg>
    </div>
  );
}

/**
 * Bento 02 Mini-Visual: CP-SAT time-blocking respecting protected Habit slots.
 */
export function CpsatScheduleMiniVisual() {
  return (
    <div
      className="grid h-28 w-full content-center gap-2 overflow-hidden rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between gap-2 rounded-md border border-chestnut/35 bg-chestnut/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-chestnut">
        <span className="inline-flex items-center gap-1.5">
          <StaticIcon name="shield" size={12} />
          <span>07:00 · Bảo vệ thói quen</span>
        </span>
        <span className="font-mono text-[10px]">Cố định</span>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-md border border-primary/35 bg-primary/[0.09] px-2.5 py-1.5 text-[11px] font-medium text-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <span>09:00 · Deep Work (Emax)</span>
        </span>
        <span className="font-mono text-[10px] text-primary">CP-SAT</span>
      </div>
    </div>
  );
}

/**
 * Bento 03 Mini-Visual: Compact Orbital ring paired with Context Handover pill.
 */
export function OrbitalHandoverMiniVisual() {
  return (
    <div
      className="flex h-28 w-full items-center justify-center gap-3.5 overflow-hidden rounded-xl border border-border/80 bg-background/70 px-3.5"
      aria-hidden="true"
    >
      <div className="relative grid h-16 w-16 shrink-0 place-items-center">
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <circle cx="32" cy="32" r="26" fill="none" stroke="var(--border)" strokeWidth="4" />
          <circle
            cx="32"
            cy="32"
            r="26"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="163.36"
            strokeDashoffset="44"
            transform="rotate(-90 32 32)"
          />
        </svg>
        <span className="absolute font-mono text-[11px] font-semibold text-foreground tabular-nums">
          25:00
        </span>
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
          Ghi chú tiếp nối
        </span>
        <span className="truncate text-xs font-medium text-foreground">Mở lại phần tối ưu API…</span>
        <span className="text-[11px] text-muted-foreground">Bàn giao ngữ cảnh riêng tư</span>
      </div>
    </div>
  );
}

/**
 * Ethereal glass Marten Sanctuary showcase featuring floating Plan Diff badges.
 */
export function MartenSanctuaryStage({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'ethereal-glass ethereal-sky relative grid place-items-center gap-4 overflow-hidden rounded-2xl p-7 text-center sm:p-9',
        className,
      )}
    >
      {/* Subtle rounded pines framing the glass stage behind Marten */}
      <svg
        viewBox="0 0 360 90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full opacity-35 select-none"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <path d="M0 90 L0 68 Q90 48 180 64 T360 60 L360 90 Z" fill="var(--grass-mid)" opacity="0.32" />
        <path
          d="M44 74 C36 74 36 65 42 58 C37 56 39 47 45 41 C42 39 45 31 50 28 C55 31 58 39 55 41 C61 47 63 56 58 58 C64 65 64 74 56 74 Z"
          fill="var(--pine-mid)"
        />
        <path
          d="M306 74 C298 74 298 65 304 58 C299 56 301 47 307 41 C304 39 307 31 312 28 C317 31 320 39 317 41 C323 47 325 56 320 58 C326 65 326 74 318 74 Z"
          fill="var(--pine-mid)"
        />
      </svg>

      {/* Floating Ethereal Plan Diff Chips */}
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
        <span className="ethereal-float-a ethereal-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-foreground">
          <StaticIcon name="check" size={13} className="text-primary" />
          <span>Không trùng thói quen</span>
        </span>
        <span className="ethereal-float-b ethereal-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-foreground">
          <StaticIcon name="undo" size={13} className="text-chestnut" />
          <span>Áp dụng &amp; Hoàn tác 1 chạm</span>
        </span>
      </div>

      {/* Mascot grounded cleanly on meadow */}
      <div className="relative z-10 flex flex-col items-center py-1">
        <MartenMascot size="lg" pose="happy" label="Mascot Marten của Pyneath" />
        <MartenMeadowCluster className="-mt-2" />
      </div>

      <p className="relative z-10 m-0 max-w-xs text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
        Marten đồng hành trong Trợ lý AI lập lịch và từng chặng Pomodoro.
      </p>
    </div>
  );
}
