import type { RefObject } from 'react';
import {
  m,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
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

const AMBIENT_FIREFLIES: Array<{
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  tone: 'primary' | 'grass';
}> = [
  { left: '5%', top: '14%', size: 5, delay: '-0.8s', duration: '7.4s', tone: 'grass' },
  { left: '12%', top: '76%', size: 6, delay: '-2.1s', duration: '8.2s', tone: 'primary' },
  { left: '19%', top: '34%', size: 4, delay: '-4.5s', duration: '6.6s', tone: 'grass' },
  { left: '28%', top: '86%', size: 5, delay: '-1.2s', duration: '7.8s', tone: 'primary' },
  { left: '36%', top: '18%', size: 4, delay: '-5.7s', duration: '6.9s', tone: 'primary' },
  { left: '44%', top: '56%', size: 6, delay: '-3.0s', duration: '8.5s', tone: 'grass' },
  { left: '52%', top: '26%', size: 5, delay: '-6.4s', duration: '7.1s', tone: 'primary' },
  { left: '61%', top: '82%', size: 6, delay: '-2.8s', duration: '7.6s', tone: 'grass' },
  { left: '68%', top: '12%', size: 4, delay: '-4.1s', duration: '6.5s', tone: 'grass' },
  { left: '74%', top: '62%', size: 7, delay: '-0.4s', duration: '8.0s', tone: 'primary' },
  { left: '81%', top: '30%', size: 5, delay: '-5.2s', duration: '7.3s', tone: 'grass' },
  { left: '89%', top: '72%', size: 6, delay: '-1.7s', duration: '7.9s', tone: 'primary' },
  { left: '94%', top: '44%', size: 4, delay: '-3.9s', duration: '6.8s', tone: 'grass' },
  { left: '16%', top: '52%', size: 5, delay: '-6.0s', duration: '8.3s', tone: 'primary' },
  { left: '58%', top: '42%', size: 4, delay: '-2.4s', duration: '7.0s', tone: 'grass' },
  { left: '86%', top: '14%', size: 5, delay: '-4.8s', duration: '7.5s', tone: 'primary' },
];

/**
 * Dreamy continuous full-page backdrop: scroll-shifting auroras, drifting pixel mist, and glowing fireflies.
 */
export function LandingAmbientCanvas() {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const aurora1Y = useTransform(scrollYProgress, [0, 1], [0, -140]);
  const aurora2Y = useTransform(scrollYProgress, [0, 1], [40, -180]);
  const cloudY = useTransform(scrollYProgress, [0, 1], [0, -90]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div className="ethereal-pixel-grid absolute inset-0 opacity-65" />

      <m.div
        className="ambient-aurora-drift absolute -top-28 left-[14%] h-[420px] w-[min(640px,82vw)] rounded-full bg-[var(--canopy-glow)] blur-3xl will-change-transform"
        style={prefersReduced ? undefined : { y: aurora1Y }}
      />
      <m.div
        className="ambient-aurora-drift absolute top-[38%] right-[8%] h-[360px] w-[min(560px,78vw)] rounded-full bg-[var(--pine-light)]/10 blur-3xl will-change-transform"
        style={prefersReduced ? undefined : { y: aurora2Y, animationDelay: '-7s' }}
      />

      <m.div
        className="absolute -inset-x-6 top-[16%] h-56 will-change-transform"
        style={prefersReduced ? undefined : { y: cloudY }}
      >
        <div className="ethereal-mist-a mx-auto flex max-w-6xl items-center justify-between px-12">
          <div className="h-3.5 w-56 bg-[var(--pine-light)]/10 shadow-[32px_10px_0_var(--canopy-glow)]" />
          <div className="h-3 w-44 bg-[var(--primary)]/10 shadow-[-28px_8px_0_var(--canopy-glow)]" />
        </div>
        <div className="ethereal-mist-b mx-auto mt-20 flex max-w-4xl items-center justify-center">
          <div className="h-3 w-72 bg-[var(--pine-light)]/8 shadow-[40px_10px_0_var(--canopy-glow)]" />
        </div>
      </m.div>

      <div className="absolute inset-0">
        {AMBIENT_FIREFLIES.map((item, idx) => (
          <span
            key={idx}
            className={cn(
              'ethereal-firefly absolute rounded-none',
              item.tone === 'primary' ? 'bg-[var(--pine-light)]/60' : 'bg-[var(--grass-tip)]/65',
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
                  ? '0 0 14px color-mix(in srgb, var(--pine-light) 65%, transparent)'
                  : '0 0 14px color-mix(in srgb, var(--grass-tip) 68%, transparent)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Dreamy Pixel mist bands & glowing square fireflies drifting gently across the Hero/Closing sky.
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

  const mistX = useTransform(px, [-1, 1], [-8, 8]);
  const mistY = useTransform(py, [-1, 1], [-4, 4]);
  const moteX = useTransform(px, [-1, 1], [-12, 12]);
  const moteY = useTransform(py, [-1, 1], [-8, 8]);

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
 * Towering ~224px 4-Layer Pixel Art Pine, Misted Ridge & Lush Grass Meadow
 * with pronounced Scroll + Spring Pointer Parallax.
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
  const isHero = variant === 'hero';
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: isHero ? ['start start', 'end start'] : ['start end', 'end end'],
  });

  const zeroX = useMotionValue(0);
  const zeroY = useMotionValue(0);
  const px = pointerX ?? zeroX;
  const py = pointerY ?? zeroY;

  const farScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, 96] : [-78, 0]);
  const distantScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, 62] : [-48, 0]);
  const midScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, 28] : [-22, 0]);
  const nearScrollY = useTransform(scrollYProgress, [0, 1], isHero ? [0, -56] : [44, 0]);

  const farPtrX = useTransform(px, [-1, 1], [-6, 6]);
  const farPtrY = useTransform(py, [-1, 1], [-2, 2]);
  const distantPtrX = useTransform(px, [-1, 1], [-11, 11]);
  const distantPtrY = useTransform(py, [-1, 1], [-4, 4]);
  const midPtrX = useTransform(px, [-1, 1], [-16, 16]);
  const midPtrY = useTransform(py, [-1, 1], [-6, 6]);
  const nearPtrX = useTransform(px, [-1, 1], [-22, 22]);
  const nearPtrY = useTransform(py, [-1, 1], [-8, 8]);

  return (
    <div
      data-testid={isHero ? 'hero-forest' : undefined}
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        isHero ? 'h-44 sm:h-56' : 'h-40 sm:h-52',
        className,
      )}
      aria-hidden="true"
    >
      {/* Layer 1: Far misted mountain ridge & low pixel mist band */}
      <m.div
        className="absolute inset-y-0 -inset-x-8 w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: farScrollY, x: farPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: farPtrY }}
        >
          <svg
            viewBox="0 0 1440 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            <rect x="0" y="122" width="1440" height="98" fill="var(--pine-mid)" opacity="0.1" />
            <rect x="70" y="106" width="360" height="16" fill="var(--pine-mid)" opacity="0.1" />
            <rect x="530" y="112" width="280" height="10" fill="var(--pine-light)" opacity="0.09" />
            <rect x="890" y="100" width="400" height="22" fill="var(--pine-mid)" opacity="0.1" />
            <rect x="0" y="92" width="1440" height="12" fill="var(--canopy-glow)" opacity="0.72" />
          </svg>
        </m.div>
      </m.div>

      {/* Layer 2: Distant towering pixel pine silhouettes */}
      <m.div
        className="absolute inset-y-0 -inset-x-8 w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: distantScrollY, x: distantPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: distantPtrY }}
        >
          <svg
            viewBox="0 0 1440 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            <rect x="0" y="148" width="1440" height="72" fill="var(--pine-mid)" opacity="0.13" />
            <PixelTreeSilhouette x={155} y={154} scale={2.2} fill="var(--pine-mid)" opacity={0.23} />
            <PixelTreeSilhouette x={235} y={156} scale={1.75} fill="var(--pine-mid)" opacity={0.19} />
            <PixelTreeSilhouette x={410} y={154} scale={2.0} fill="var(--pine-mid)" opacity={0.18} />
            <PixelTreeSilhouette x={560} y={156} scale={1.7} fill="var(--pine-mid)" opacity={0.15} />
            <PixelTreeSilhouette x={890} y={156} scale={1.75} fill="var(--pine-mid)" opacity={0.15} />
            <PixelTreeSilhouette x={1035} y={154} scale={2.05} fill="var(--pine-mid)" opacity={0.18} />
            <PixelTreeSilhouette x={1235} y={154} scale={2.3} fill="var(--pine-mid)" opacity={0.23} />
            <PixelTreeSilhouette x={1320} y={156} scale={1.85} fill="var(--pine-mid)" opacity={0.19} />
          </svg>
        </m.div>
      </m.div>

      {/* Layer 3: Mid-ground towering swaying pixel pine groves & canopy fireflies */}
      <m.div
        className="absolute inset-y-0 -inset-x-8 w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: midScrollY, x: midPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: midPtrY }}
        >
          <svg
            viewBox="0 0 1440 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            <rect x="0" y="168" width="1440" height="52" fill="var(--pine-deep)" opacity="0.2" />
            <rect x="240" y="158" width="260" height="10" fill="var(--pine-deep)" opacity="0.18" />
            <rect x="920" y="156" width="300" height="12" fill="var(--pine-deep)" opacity="0.18" />
            <g className="botanical-canopy-sway" style={{ opacity: 0.48 }}>
              <PixelTreeSilhouette x={76} y={182} scale={2.75} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={136} y={184} scale={2.15} fill="var(--pine-mid)" capFill="var(--pine-light)" />
              <PixelTreeSilhouette x={312} y={180} scale={1.85} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={478} y={182} scale={1.7} fill="var(--pine-mid)" capFill="var(--pine-light)" />
              <PixelTreeSilhouette x={968} y={182} scale={1.7} fill="var(--pine-mid)" capFill="var(--pine-light)" />
              <PixelTreeSilhouette x={1126} y={180} scale={1.9} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
              <PixelTreeSilhouette x={1292} y={184} scale={2.1} fill="var(--pine-mid)" capFill="var(--pine-light)" />
              <PixelTreeSilhouette x={1358} y={182} scale={2.75} fill="var(--pine-deep)" capFill="var(--pine-mid)" />
            </g>
            <rect x="195" y="102" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="640" y="124" width="4" height="4" fill="var(--pine-light)" className="ethereal-firefly" />
            <rect x="1216" y="96" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
          </svg>
        </m.div>
      </m.div>

      {/* Layer 4: Lush terraced foreground pixel grass meadow & meadow fireflies */}
      <m.div
        className="relative z-10 -inset-x-8 h-full w-[calc(100%+64px)] will-change-transform"
        style={prefersReduced ? undefined : { y: nearScrollY, x: nearPtrX }}
      >
        <m.div
          className="h-full w-full will-change-transform"
          style={prefersReduced ? undefined : { y: nearPtrY }}
        >
          <svg
            viewBox="0 0 1440 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="block h-full w-full"
          >
            {/* Rich Multi-Tiered Pixel Grass Meadow */}
            <rect x="0" y="182" width="1440" height="38" fill="var(--grass-mid)" opacity="0.34" />
            <rect x="120" y="174" width="350" height="8" fill="var(--grass-mid)" opacity="0.28" />
            <rect x="570" y="176" width="290" height="6" fill="var(--grass-mid)" opacity="0.26" />
            <rect x="920" y="172" width="380" height="10" fill="var(--grass-mid)" opacity="0.28" />
            <rect x="0" y="198" width="1440" height="22" fill="var(--pine-deep)" opacity="0.28" />

            {/* Lush Taller Foreground Pixel Grass Clusters */}
            <g className="botanical-breeze-a">
              <rect x="86" y="152" width="6" height="30" fill="var(--grass-deep)" opacity="0.82" />
              <rect x="96" y="140" width="6" height="42" fill="var(--grass-tip)" opacity="0.92" />
              <rect x="106" y="158" width="5" height="24" fill="var(--grass-mid)" opacity="0.78" />
              <rect x="266" y="150" width="6" height="32" fill="var(--grass-deep)" opacity="0.82" />
              <rect x="276" y="138" width="6" height="44" fill="var(--grass-tip)" opacity="0.94" />
              <rect x="702" y="154" width="6" height="28" fill="var(--grass-mid)" opacity="0.82" />
              <rect x="712" y="144" width="6" height="38" fill="var(--grass-tip)" opacity="0.9" />
              <rect x="850" y="158" width="5" height="24" fill="var(--grass-deep)" opacity="0.76" />
            </g>
            <g className="botanical-breeze-b">
              <rect x="486" y="156" width="6" height="26" fill="var(--grass-deep)" opacity="0.78" />
              <rect x="496" y="146" width="6" height="36" fill="var(--grass-mid)" opacity="0.88" />
              <rect x="976" y="152" width="6" height="30" fill="var(--grass-deep)" opacity="0.82" />
              <rect x="987" y="140" width="6" height="42" fill="var(--grass-tip)" opacity="0.92" />
              <rect x="1202" y="150" width="6" height="32" fill="var(--grass-mid)" opacity="0.84" />
              <rect x="1214" y="138" width="6" height="44" fill="var(--grass-tip)" opacity="0.94" />
              <rect x="1340" y="154" width="6" height="28" fill="var(--grass-deep)" opacity="0.8" />
            </g>

            {/* Glowing Meadow Firefly Sparks Above Grass Blades */}
            <rect x="148" y="134" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="342" y="128" width="5" height="5" fill="var(--pine-light)" className="ethereal-firefly" />
            <rect x="590" y="140" width="4" height="4" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="780" y="132" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="1030" y="136" width="4" height="4" fill="var(--pine-light)" className="ethereal-firefly" />
            <rect x="1170" y="128" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
            <rect x="1310" y="138" width="5" height="5" fill="var(--pine-light)" className="ethereal-firefly" />
          </svg>
        </m.div>
      </m.div>
    </div>
  );
}

/**
 * Misty side parallax pine groves drifting at opposing scroll speeds on Sections 2, 3, and 4.
 */
export function SectionParallaxGroves({
  targetRef,
  variant,
}: {
  targetRef: RefObject<HTMLElement | null>;
  variant: 'bento' | 'marten' | 'faq';
}) {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ['start end', 'end start'],
  });

  const leftY = useTransform(scrollYProgress, [0, 1], [-70, 78]);
  const rightY = useTransform(scrollYProgress, [0, 1], [74, -64]);
  const mistY = useTransform(scrollYProgress, [0, 1], [-36, 44]);

  const leftScale = variant === 'bento' ? 2.45 : variant === 'marten' ? 2.6 : 2.3;
  const rightScale = variant === 'bento' ? 2.35 : variant === 'marten' ? 2.5 : 2.65;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Opposing left misty pixel grove */}
      <m.div
        className="absolute inset-y-0 left-0 w-44 sm:w-64 will-change-transform"
        style={prefersReduced ? undefined : { y: leftY }}
      >
        <svg viewBox="0 0 240 480" fill="none" shapeRendering="crispEdges" className="h-full w-full">
          <PixelTreeSilhouette
            x={52}
            y={variant === 'marten' ? 350 : 390}
            scale={leftScale}
            fill="var(--pine-mid)"
            capFill="var(--pine-light)"
            opacity={0.22}
          />
          <PixelTreeSilhouette
            x={116}
            y={variant === 'marten' ? 420 : 450}
            scale={leftScale * 0.78}
            fill="var(--pine-deep)"
            capFill="var(--pine-mid)"
            opacity={0.26}
          />
          <rect x="136" y="210" width="5" height="5" fill="var(--grass-tip)" className="ethereal-firefly" />
        </svg>
      </m.div>

      {/* Opposing right misty pixel grove */}
      <m.div
        className="absolute inset-y-0 right-0 w-44 sm:w-64 will-change-transform"
        style={prefersReduced ? undefined : { y: rightY }}
      >
        <svg viewBox="0 0 240 480" fill="none" shapeRendering="crispEdges" className="h-full w-full">
          <PixelTreeSilhouette
            x={186}
            y={variant === 'faq' ? 340 : 380}
            scale={rightScale}
            fill="var(--pine-mid)"
            capFill="var(--pine-light)"
            opacity={0.22}
          />
          <PixelTreeSilhouette
            x={124}
            y={435}
            scale={rightScale * 0.76}
            fill="var(--pine-deep)"
            capFill="var(--pine-mid)"
            opacity={0.26}
          />
          <rect x="86" y="190" width="5" height="5" fill="var(--pine-light)" className="ethereal-firefly" />
          <rect x="150" y="310" width="4" height="4" fill="var(--grass-tip)" className="ethereal-firefly" />
        </svg>
      </m.div>

      {/* Drifting pixel mist ribbon */}
      <m.div
        className="absolute inset-x-0 top-[42%] h-24 will-change-transform"
        style={prefersReduced ? undefined : { y: mistY }}
      >
        <div className="ethereal-mist-a mx-auto flex max-w-6xl justify-between px-12 opacity-60">
          <div className="h-2.5 w-44 bg-[var(--pine-light)]/10" />
          <div className="h-2.5 w-36 bg-[var(--grass-tip)]/10" />
        </div>
      </m.div>
    </div>
  );
}

/**
 * Bento 01 Mini-Visual: Live glowing pixel impulses running along Task flow.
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
          opacity="0.45"
        />
        <path
          d="M66 28 H94 V44 H114 M66 60 H94 V44 H114 M164 44 H196"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeDasharray="12 44"
          className="rag-flow-line"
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
        <rect x="203" y="41" width="6" height="6" fill="var(--grass-mid)" className="animate-pulse" />
        <text x="230" y="47" textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--foreground)">
          Đầu việc
        </text>
      </svg>
    </div>
  );
}

/**
 * Bento 02 Mini-Visual: Live time-blocking sweep respecting protected Habit slots.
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
      <div className="relative flex items-center justify-between gap-2 overflow-hidden rounded-[2px] border border-primary/40 bg-primary/[0.1] px-2.5 py-1.5 text-[11px] font-medium text-foreground">
        <span
          className="schedule-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-primary/20 to-transparent"
          aria-hidden="true"
        />
        <span className="relative z-10 inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-none bg-primary animate-pulse" />
          <span>09:00 · Tập trung sâu</span>
        </span>
        <span className="relative z-10 font-mono text-[10px] text-primary">Giờ tỉnh táo</span>
      </div>
    </div>
  );
}

/**
 * Bento 03 Mini-Visual: Breathing 25:00 orbital ring paired with live Context Handover pill.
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
            className="orbital-breathe"
          />
        </svg>
        <span className="absolute font-mono text-[11px] font-semibold text-foreground tabular-nums">
          25:00
        </span>
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-[2px] bg-primary/12 px-2 py-0.5 text-[10px] font-medium text-primary">
          <span className="h-1.5 w-1.5 rounded-none bg-primary animate-pulse" />
          <span>Ghi chú tiếp nối</span>
        </span>
        <span className="truncate text-xs font-medium text-foreground">Mở lại là làm tiếp ngay…</span>
        <span className="text-[11px] text-muted-foreground">Không quên mạch suy nghĩ</span>
      </div>
    </div>
  );
}

/**
 * Pixel-Modern glass Marten Sanctuary showcase featuring towering background pines, fireflies & floating chips.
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

      {/* Towering Pixel pines & fireflies framing the glass stage behind Marten */}
      <svg
        viewBox="0 0 360 116"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-55 select-none"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <rect x="0" y="96" width="360" height="20" fill="var(--grass-mid)" opacity="0.28" />
        <PixelTreeSilhouette x={42} y={102} scale={1.35} fill="var(--pine-mid)" capFill="var(--pine-light)" />
        <PixelTreeSilhouette x={86} y={104} scale={0.95} fill="var(--pine-deep)" capFill="var(--pine-mid)" opacity={0.85} />
        <PixelTreeSilhouette x={274} y={104} scale={0.95} fill="var(--pine-deep)" capFill="var(--pine-mid)" opacity={0.85} />
        <PixelTreeSilhouette x={318} y={102} scale={1.35} fill="var(--pine-mid)" capFill="var(--pine-light)" />
        <rect x="116" y="42" width="4" height="4" fill="var(--grass-tip)" className="ethereal-firefly" />
        <rect x="242" y="34" width="4" height="4" fill="var(--pine-light)" className="ethereal-firefly" />
        <rect x="180" y="22" width="3" height="3" fill="var(--grass-tip)" className="ethereal-firefly" />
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
