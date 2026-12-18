import { useState, type RefObject } from 'react';
import {
  AnimatePresence,
  m,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
import {
  MartenMeadowCluster,
  PixelCornerTicks,
  PixelGrassCtaAccent,
} from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { cn } from '../../shared/lib/cn';

export { PixelCornerTicks, PixelGrassCtaAccent };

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
 * Clean calm botanical ambient aura (no pixel grid overlay for crisp academic legibility).
 */
export function LandingAmbientCanvas() {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const aurora1Y = useTransform(scrollYProgress, [0, 1], [0, -120]);
  const aurora2Y = useTransform(scrollYProgress, [0, 1], [40, -160]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <m.div
        className="ambient-aurora-drift absolute -top-28 left-[14%] h-[420px] w-[min(640px,82vw)] rounded-full bg-[var(--canopy-glow)] blur-3xl will-change-transform"
        style={prefersReduced ? undefined : { y: aurora1Y }}
      />
      <m.div
        className="ambient-aurora-drift absolute top-[38%] right-[8%] h-[360px] w-[min(560px,78vw)] rounded-full bg-[var(--pine-light)]/10 blur-3xl will-change-transform"
        style={prefersReduced ? undefined : { y: aurora2Y, animationDelay: '-7s' }}
      />
    </div>
  );
}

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

  const moteX = useTransform(px, [-1, 1], [-10, 10]);
  const moteY = useTransform(py, [-1, 1], [-6, 6]);

  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden select-none', className)}
      aria-hidden="true"
    >
      <m.div
        className="pointer-events-none absolute -inset-4 will-change-transform"
        style={prefersReduced ? undefined : { x: moteX, y: moteY }}
      >
        {MOTE_POSITIONS.map((item, idx) => (
          <span
            key={idx}
            className={cn(
              'ethereal-firefly absolute rounded-none',
              item.tone === 'primary' ? 'bg-[var(--pine-light)]/55' : 'bg-[var(--grass-tip)]/60',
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
  const isHero = variant === 'hero';
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: isHero ? ['start start', 'end start'] : ['start end', 'end end'],
  });

  const zeroX = useMotionValue(0);
  const zeroY = useMotionValue(0);
  const px = pointerX ?? zeroX;
  const py = pointerY ?? zeroY;

  const farScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, 76] : [-60, 0]);
  const midScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, 26] : [-20, 0]);
  const nearScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, -44] : [32, 0]);

  const farPtrX = useTransform(px, [-1, 1], [-5, 5]);
  const midPtrX = useTransform(px, [-1, 1], [-12, 12]);
  const nearPtrX = useTransform(px, [-1, 1], [-18, 18]);

  return (
    <div
      data-testid={isHero ? 'hero-forest' : undefined}
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        isHero ? 'h-36 sm:h-48' : 'h-36 sm:h-48',
        className,
      )}
      aria-hidden="true"
    >
      <m.div
        className="absolute inset-y-0 -inset-x-8 w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: farScrollY, x: farPtrX }}
      >
        <svg viewBox="0 0 1440 220" fill="none" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className="block h-full w-full">
          <rect x="0" y="138" width="1440" height="82" fill="var(--pine-mid)" opacity="0.1" />
          <PixelTreeSilhouette x={155} y={154} scale={2.1} fill="var(--pine-mid)" opacity={0.2} />
          <PixelTreeSilhouette x={410} y={154} scale={1.9} fill="var(--pine-mid)" opacity={0.16} />
          <PixelTreeSilhouette x={1035} y={154} scale={1.95} fill="var(--pine-mid)" opacity={0.16} />
          <PixelTreeSilhouette x={1235} y={154} scale={2.2} fill="var(--pine-mid)" opacity={0.2} />
        </svg>
      </m.div>

      <m.div
        className="absolute inset-y-0 -inset-x-8 w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: midScrollY, x: midPtrX }}
      >
        <svg viewBox="0 0 1440 220" fill="none" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className="block h-full w-full">
          <rect x="0" y="168" width="1440" height="52" fill="var(--pine-deep)" opacity="0.18" />
          <g className="botanical-canopy-sway" style={{ opacity: 0.44 }}>
            <PixelTreeSilhouette x={76} y={182} scale={2.6} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
            <PixelTreeSilhouette x={312} y={180} scale={1.8} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
            <PixelTreeSilhouette x={1126} y={180} scale={1.85} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
            <PixelTreeSilhouette x={1358} y={182} scale={2.6} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
          </g>
        </svg>
      </m.div>

      <m.div
        className="relative z-10 -inset-x-8 h-full w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: nearScrollY, x: nearPtrX }}
      >
        <svg viewBox="0 0 1440 220" fill="none" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className="block h-full w-full">
          <rect x="0" y="184" width="1440" height="36" fill="var(--grass-mid)" opacity="0.3" />
          <rect x="0" y="198" width="1440" height="22" fill="var(--pine-deep)" opacity="0.24" />
          <g className="botanical-breeze-a">
            <rect x="86" y="156" width="6" height="28" fill="var(--grass-deep)" opacity="0.8" />
            <rect x="96" y="144" width="6" height="40" fill="var(--grass-tip)" opacity="0.9" />
            <rect x="702" y="158" width="6" height="26" fill="var(--grass-mid)" opacity="0.8" />
          </g>
          <g className="botanical-breeze-b">
            <rect x="976" y="156" width="6" height="28" fill="var(--grass-deep)" opacity="0.8" />
            <rect x="1214" y="144" width="6" height="40" fill="var(--grass-tip)" opacity="0.9" />
          </g>
        </svg>
      </m.div>
    </div>
  );
}

export function SectionSkyParallax({
  targetRef,
}: {
  targetRef: RefObject<HTMLElement | null>;
  variant?: 'bento' | 'marten' | 'faq';
}) {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ['start end', 'end start'],
  });
  const driftY = useTransform(scrollYProgress, [0, 1], [-40, 40]);

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none" aria-hidden="true">
      <m.div
        className="absolute top-12 right-12 h-40 w-40 rounded-full bg-[var(--canopy-glow)] blur-2xl will-change-transform"
        style={prefersReduced ? undefined : { y: driftY }}
      />
    </div>
  );
}

/**
 * Pillar 01 Mini-Visual: LangGraph 3-Agent + SymPy ReAct pipeline.
 */
export function RagDagMiniVisual() {
  return (
    <div
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-[2px] border border-border/80 bg-background/80 px-3"
      aria-hidden="true"
    >
      <svg viewBox="0 0 260 88" fill="none" shapeRendering="crispEdges" className="h-full w-full max-w-[260px]">
        <path d="M72 44 H102 M162 44 H192" stroke="var(--pine-light)" strokeWidth="2" opacity="0.5" />
        <path
          d="M72 44 H102 M162 44 H192"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeDasharray="10 24"
          className="rag-flow-line"
        />
        <rect x="8" y="26" width="64" height="36" rx="2" fill="var(--card)" stroke="var(--border)" />
        <text x="40" y="42" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--foreground)">
          Eedi Detector
        </text>
        <text x="40" y="54" textAnchor="middle" fontSize="8" fill="var(--muted-foreground)">
          SymPy Diff
        </text>

        <rect
          x="100"
          y="22"
          width="64"
          height="44"
          rx="2"
          fill="color-mix(in srgb, var(--primary) 13%, var(--card))"
          stroke="var(--primary)"
          strokeOpacity="0.6"
        />
        <text x="132" y="41" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--primary)">
          ZPD Planner
        </text>
        <text x="132" y="54" textAnchor="middle" fontSize="8" fill="var(--foreground)">
          4 Tools ReAct
        </text>

        <rect x="192" y="26" width="60" height="36" rx="2" fill="var(--card)" stroke="var(--border)" />
        <text x="222" y="42" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--foreground)">
          Guardrail
        </text>
        <text x="222" y="54" textAnchor="middle" fontSize="8" fill="var(--primary)">
          0% Leak
        </text>
      </svg>
    </div>
  );
}

/**
 * Pillar 02 Mini-Visual: Corbett-Anderson BKT + 18-Node KG DAG.
 */
export function CpsatScheduleMiniVisual() {
  return (
    <div
      className="grid h-28 w-full content-center gap-2 overflow-hidden rounded-[2px] border border-border/80 bg-background/80 px-3.5 py-2.5"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between gap-2 rounded-[2px] border border-primary/40 bg-primary/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-foreground">
        <span className="inline-flex items-center gap-1.5">
          <StaticIcon name="dag" size={12} className="text-primary" />
          <span>18-Node KG DAG · Neo4j</span>
        </span>
        <span className="font-mono text-[10px] text-primary">4 Tiers</span>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-[2px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-none bg-primary" />
          <span>Corbett-Anderson BKT</span>
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">Hint Discount</span>
      </div>
    </div>
  );
}

/**
 * Pillar 03 Mini-Visual: Dual-Layer 0%-Leak SymPy Guardrail.
 */
export function OrbitalHandoverMiniVisual() {
  return (
    <div
      className="flex h-28 w-full items-center justify-center gap-3.5 overflow-hidden rounded-[2px] border border-border/80 bg-background/80 px-3.5"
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
            strokeDashoffset="20"
            className="orbital-breathe"
          />
        </svg>
        <span className="absolute font-mono text-[11px] font-bold text-primary tabular-nums">0%</span>
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-[2px] bg-primary/12 px-2 py-0.5 font-mono text-[10px] font-medium text-primary">
          <StaticIcon name="shield" size={11} />
          <span>SymPy + Injection Guard</span>
        </span>
        <span className="truncate text-xs font-medium text-foreground">Earned Confirmation Rule</span>
        <span className="text-[11px] text-muted-foreground">Chặn rò rỉ đáp án &amp; Rewrite tối đa 2 lần</span>
      </div>
    </div>
  );
}

const KG_TIER_DECK = [
  {
    id: 'tier1',
    name: 'Tier 1 · Nền tảng',
    badge: '4 khái niệm',
    status: 'mastered',
    detail: 'Phương trình bậc nhất, Bậc hai & Phân tích nhân tử, Bất đẳng thức, Miền xác định & Hợp hàm.',
  },
  {
    id: 'tier2',
    name: 'Tier 2 · Giải tích',
    badge: '5 khái niệm',
    status: 'zpd_ready',
    detail: 'Giới hạn & Liên tục, Đạo hàm cơ bản, Quy tắc dây chuyền (Chain Rule), Vector & Tích vô hướng, Bayes.',
  },
  {
    id: 'tier3',
    name: 'Tier 3 · Ma trận',
    badge: '5 khái niệm',
    status: 'needs_remediation',
    detail: 'Cực trị & Tối ưu, Tích phân đổi biến u-Sub, Từng phần, Ma trận & Định thức, Trị riêng & Vector riêng.',
  },
  {
    id: 'tier4',
    name: 'Tier 4 · Tổng hợp',
    badge: '4 khái niệm',
    status: 'locked',
    detail: 'Phương trình vi phân cấp 1, Đạo hàm riêng & Gradient, Biến ngẫu nhiên & Kỳ vọng, Quy nạp toán học.',
  },
] as const;

export function MartenSanctuaryStage({ className }: { className?: string }) {
  const [selectedTierId, setSelectedTierId] = useState<string>('tier2');
  const activeTier = KG_TIER_DECK.find(t => t.id === selectedTierId) ?? KG_TIER_DECK[0];

  return (
    <div
      className={cn(
        'ethereal-glass-pixel ethereal-sky relative grid place-items-center gap-4 overflow-hidden rounded-[2px] p-6 text-center sm:p-7',
        className,
      )}
    >
      <PixelCornerTicks />

      <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
        <span className="ethereal-float-a ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
          <StaticIcon name="check" size={13} className="text-primary" />
          <span>18 Khái niệm KG · 4 Tầng</span>
        </span>
        <span className="ethereal-float-b ethereal-glass-pixel inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-xs font-medium text-foreground">
          <StaticIcon name="shield" size={13} className="text-chestnut" />
          <span>0% Rò rỉ Đáp án</span>
        </span>
      </div>

      <div className="relative z-10 grid w-full gap-2.5">
        <div
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
          role="group"
          aria-label="Chọn xem 4 tầng Knowledge Graph"
        >
          {KG_TIER_DECK.map(tier => {
            const active = tier.id === activeTier.id;
            return (
              <button
                key={tier.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedTierId(tier.id)}
                className={cn(
                  'grid cursor-pointer justify-items-center gap-0.5 rounded-[2px] border px-2 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                  active
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border/85 bg-background/85 text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="truncate font-semibold">{tier.name}</span>
                <span className="font-mono text-[10px] text-primary">{tier.badge}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-start gap-3 rounded-[2px] border border-border/85 bg-background/90 px-3.5 py-2.5 text-left">
          <div className="min-w-0 grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-xs font-semibold text-foreground">{activeTier.name}</strong>
              <span className="rounded-[2px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ZPD: {activeTier.status}
              </span>
            </div>
            <p className="m-0 text-[12px] leading-relaxed text-muted-foreground">{activeTier.detail}</p>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex flex-col items-center py-0.5">
        <MartenMascot size="md" pose="guiding" label="Gia sư Chồn Thông Socratic của Pyneath" />
        <MartenMeadowCluster className="-mt-1.5" />
      </div>

      <p className="relative z-10 m-0 max-w-[320px] pb-1 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
        Chồn Thông theo dõi mức độ làm chủ BKT trên từng nút tri thức và đề xuất rẽ nhánh ôn tập tiên quyết khi cần.
      </p>
    </div>
  );
}

export type MiddleSectionId = 'how-it-works' | 'experience' | 'before-you-start';

const DIGITAL_PINE_WAYPOINTS: Array<{
  id: MiddleSectionId;
  num: string;
  label: string;
  top: number;
  beadX: number;
  rightOffset: number;
}> = [
  { id: 'how-it-works', num: '02', label: 'Kiến trúc', top: 28, beadX: 22, rightOffset: 32 },
  { id: 'experience', num: '03', label: 'KG & BKT', top: 102, beadX: 22, rightOffset: 32 },
  { id: 'before-you-start', num: '04', label: 'Hỏi đáp', top: 176, beadX: 22, rightOffset: 32 },
];

const SQUARE_PULSE_RAIL_PATH =
  'M 22 18 V 54 H 12 V 64 H 28 V 72 H 22 V 128 H 12 V 138 H 28 V 146 H 22 V 190';

export function DigitalPineScrollRail({
  visible,
  activeId,
  progress,
}: {
  visible: boolean;
  activeId: MiddleSectionId | null;
  progress: number;
}) {
  const prefersReduced = useReducedMotion();
  const clampedProgress = Math.max(0, Math.min(1, progress));

  return (
    <AnimatePresence>
      {visible && (
        <m.nav
          key="digital-pine-rail"
          aria-label="Tiến độ trang giới thiệu"
          data-testid="forest-scroll-rail"
          initial={prefersReduced ? false : { opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, x: 14 }}
          transition={{ duration: 0.22 }}
          className="fixed top-1/2 right-3.5 z-30 hidden -translate-y-1/2 items-center xl:flex"
        >
          <div className="relative h-[204px] w-[88px]">
            <svg width="32" height="204" viewBox="0 0 32 204" fill="none" className="pointer-events-none absolute top-0 right-0" aria-hidden="true">
              <g fill="var(--primary)" opacity="0.9" shapeRendering="crispEdges">
                <rect x="21" y="2" width="2" height="2" />
                <rect x="19" y="4" width="6" height="3" />
                <rect x="17" y="7" width="10" height="3" />
                <rect x="21" y="10" width="2" height="2" />
              </g>
              <g shapeRendering="crispEdges">
                <path d={SQUARE_PULSE_RAIL_PATH} stroke="var(--border)" strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter" opacity="0.82" />
                <path
                  d={SQUARE_PULSE_RAIL_PATH}
                  stroke="var(--primary)"
                  strokeWidth="2"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={100 - clampedProgress * 100}
                  className="transition-[stroke-dashoffset] duration-150 ease-out motion-reduce:transition-none"
                />
                <path
                  d={SQUARE_PULSE_RAIL_PATH}
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  pathLength={100}
                  strokeDasharray="12 88"
                  className="ecg-pulse-travel"
                />
              </g>
              <g shapeRendering="crispEdges">
                {DIGITAL_PINE_WAYPOINTS.map(item => {
                  const isActive = activeId === item.id;
                  return (
                    <g key={item.id}>
                      {isActive && (
                        <rect x={item.beadX - 6} y={item.top - 6} width="12" height="12" fill="var(--primary)" className="ecg-node-pulse" />
                      )}
                      <rect
                        x={item.beadX - 3}
                        y={item.top - 3}
                        width="6"
                        height="6"
                        fill={isActive ? 'var(--primary)' : 'var(--card)'}
                        stroke={isActive ? 'var(--primary)' : 'var(--border)'}
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}
                <rect x="21" y="194" width="2" height="2" fill="var(--primary)" opacity="0.65" />
              </g>
            </svg>

            {DIGITAL_PINE_WAYPOINTS.map(item => {
              const isActive = activeId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-current={isActive ? 'location' : undefined}
                  style={{ top: `${item.top}px`, right: `${item.rightOffset}px` }}
                  onClick={() => {
                    document.getElementById(item.id)?.scrollIntoView({
                      behavior: prefersReduced ? 'auto' : 'smooth',
                      block: 'start',
                    });
                  }}
                  className="group absolute inline-flex h-7 -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-[2px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <span className={cn('font-mono text-[10px] tracking-wider tabular-nums transition-colors', isActive ? 'font-semibold text-primary' : 'text-muted-foreground group-hover:text-foreground')}>
                    {item.num}
                  </span>
                  <span className={cn('h-[2px] transition-all duration-200 motion-reduce:transition-none', isActive ? 'w-4 bg-primary' : 'w-2 bg-border group-hover:w-3 group-hover:bg-primary/65')} aria-hidden="true" />
                  <span className="pointer-events-none absolute right-full mr-2 whitespace-nowrap rounded-[2px] border border-border bg-popover px-2 py-1 font-mono text-[11px] font-medium text-popover-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    {item.num} · {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </m.nav>
      )}
    </AnimatePresence>
  );
}
