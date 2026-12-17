import { cn } from '../../lib/cn';

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function growthStage(value: number): 'sprout' | 'growing' | 'flourish' {
  const ratio = clampRatio(value);
  if (ratio >= 0.75) return 'flourish';
  if (ratio >= 0.35) return 'growing';
  return 'sprout';
}

function PixelPine({
  x,
  y,
  scale = 1,
  tone = 'mid',
  opacity = 1,
}: {
  x: number;
  y: number;
  scale?: number;
  tone?: 'deep' | 'mid' | 'light';
  opacity?: number;
}) {
  const mainFill =
    tone === 'deep'
      ? 'var(--pine-deep)'
      : tone === 'light'
        ? 'var(--pine-light)'
        : 'var(--pine-mid)';
  const capFill = tone === 'deep' ? 'var(--pine-mid)' : 'var(--pine-light)';

  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      <rect x="-2" y="-6" width="4" height="6" fill="var(--chestnut)" opacity="0.82" />
      <rect x="-12" y="-12" width="24" height="6" fill={mainFill} />
      <rect x="-10" y="-18" width="20" height="6" fill={mainFill} />
      <rect x="-8" y="-24" width="16" height="6" fill={capFill} />
      <rect x="-6" y="-30" width="12" height="6" fill={capFill} />
      <rect x="-3" y="-36" width="6" height="6" fill="var(--pine-light)" />
    </g>
  );
}

/**
 * Tier 1: Stepped 2D Pixel meadow + pixel pine cluster bleeding edge-to-edge above Sidebar footer.
 */
export function SidebarPineHorizon({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'pointer-events-none relative h-16 w-full overflow-hidden select-none',
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 248 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="block h-full w-full"
      >
        {/* Distant pixel hills */}
        <rect x="0" y="48" width="248" height="16" fill="var(--pine-mid)" opacity="0.1" />
        <rect x="16" y="44" width="84" height="4" fill="var(--pine-mid)" opacity="0.1" />
        <rect x="148" y="42" width="100" height="6" fill="var(--pine-mid)" opacity="0.1" />

        {/* Pixel pine trees */}
        <PixelPine x={32} y={54} scale={0.78} tone="mid" opacity={0.34} />
        <PixelPine x={58} y={56} scale={1.02} tone="deep" opacity={0.4} />
        <PixelPine x={202} y={54} scale={0.9} tone="mid" opacity={0.36} />

        {/* Stepped foreground pixel meadow */}
        <rect x="0" y="54" width="248" height="10" fill="var(--grass-mid)" opacity="0.22" />
        <rect x="28" y="50" width="64" height="4" fill="var(--grass-mid)" opacity="0.18" />
        <rect x="164" y="50" width="84" height="4" fill="var(--grass-mid)" opacity="0.18" />
        <rect x="0" y="58" width="248" height="6" fill="var(--pine-deep)" opacity="0.16" />

        {/* Pixel grass blades */}
        <rect x="84" y="46" width="3" height="8" fill="var(--grass-deep)" opacity="0.58" />
        <rect x="89" y="42" width="3" height="12" fill="var(--grass-tip)" opacity="0.64" />
        <rect x="172" y="46" width="3" height="8" fill="var(--grass-mid)" opacity="0.52" />
        <rect x="177" y="43" width="3" height="11" fill="var(--grass-tip)" opacity="0.6" />
      </svg>
    </div>
  );
}

/**
 * Tier 2: Crisp Pixel pine needle sprig.
 */
export function HeaderPineSprig({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none inline-flex shrink-0 items-center select-none opacity-80',
        className,
      )}
      aria-hidden="true"
    >
      <svg
        width="44"
        height="24"
        viewBox="0 0 44 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
      >
        <rect x="6" y="16" width="12" height="2" fill="var(--pine-mid)" />
        <rect x="16" y="14" width="10" height="2" fill="var(--pine-mid)" />
        <rect x="24" y="11" width="10" height="2" fill="var(--pine-mid)" />
        <rect x="12" y="10" width="4" height="6" fill="var(--grass-mid)" opacity="0.72" />
        <rect x="20" y="8" width="4" height="6" fill="var(--pine-light)" opacity="0.78" />
        <rect x="28" y="6" width="4" height="5" fill="var(--grass-tip)" opacity="0.82" />
        <rect x="35" y="7" width="4" height="4" fill="var(--pine-light)" opacity="0.85" />
      </svg>
    </span>
  );
}

/**
 * Tier 3 (Living): Pixel pine & stepped grass vignette for ReturnView Hero Card.
 */
export function BotanicalGreetingStrip({
  progress,
  className,
}: {
  progress: number;
  className?: string;
}) {
  const ratio = clampRatio(progress);
  const stage = growthStage(ratio);
  const canopyScale = 0.88 + ratio * 0.16;
  const topCrownOpacity = 0.4 + ratio * 0.6;

  return (
    <div
      className={cn(
        'pointer-events-none relative h-[68px] w-[180px] shrink-0 overflow-hidden select-none',
        className,
      )}
      data-stage={stage}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 180 68"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
        className="block h-full w-full"
      >
        {/* Stepped Pixel Meadow */}
        <rect x="8" y="56" width="164" height="12" fill="var(--grass-mid)" opacity="0.22" />
        <rect x="36" y="52" width="108" height="4" fill="var(--grass-mid)" opacity="0.2" />
        <rect x="16" y="62" width="148" height="6" fill="var(--pine-deep)" opacity="0.16" />

        {/* Companion Pixel Pine */}
        <PixelPine x={56} y={56} scale={0.75} tone="mid" opacity={0.42} />

        {/* Living Central Pixel Pine */}
        <g
          className="botanical-canopy-sway transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scale(${canopyScale.toFixed(3)})`, transformOrigin: '96px 58px' }}
        >
          <rect x="93" y="48" width="6" height="10" fill="var(--chestnut)" opacity="0.82" />
          <rect x="78" y="40" width="36" height="8" fill="var(--pine-deep)" />
          <rect x="82" y="32" width="28" height="8" fill="var(--pine-mid)" style={{ opacity: (0.72 + ratio * 0.28).toFixed(2) }} />
          <rect x="86" y="24" width="20" height="8" fill="var(--pine-light)" style={{ opacity: topCrownOpacity.toFixed(2) }} />
          <rect x="91" y="16" width="10" height="8" fill="var(--pine-light)" style={{ opacity: topCrownOpacity.toFixed(2) }} />
        </g>

        {/* Smooth 60fps Swaying Pixel Grass Blades */}
        <g className="botanical-breeze-a">
          <rect x="26" y="44" width="4" height="12" fill="var(--grass-deep)" opacity="0.72" />
          <rect x="32" y="38" width="4" height="18" fill="var(--grass-tip)" opacity="0.86" />
          <rect x="38" y="48" width="4" height="8" fill="var(--grass-mid)" opacity="0.74" />
        </g>
        <g className="botanical-breeze-b">
          <rect x="132" y="44" width="4" height="12" fill="var(--grass-mid)" opacity="0.78" />
          <rect x="138" y="38" width="4" height="18" fill="var(--grass-tip)" opacity="0.88" />
          <rect x="146" y="47" width="4" height="9" fill="var(--grass-deep)" opacity="0.65" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Tier 3 (Living): 7-day Pixel grass meadow strip inside HabitsView.
 */
export function HabitMeadowStrip({
  days,
  className,
}: {
  days: Array<{ dateStr: string; label: string; ratio: number; isToday?: boolean }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'pointer-events-none flex items-end justify-between gap-2 overflow-hidden rounded-lg border border-border bg-card/70 px-3 pt-2.5 pb-1.5 select-none botanical-mist',
        className,
      )}
      aria-hidden="true"
    >
      <div className="hidden min-w-0 sm:block">
        <span className="block text-[11px] font-medium text-muted-foreground">Thảm cỏ 7 ngày</span>
        <span className="block text-[10px] text-muted-foreground/80">Xanh tốt dần theo nhịp duy trì</span>
      </div>
      <div className="grid flex-1 grid-cols-7 gap-1.5 sm:max-w-[460px]">
        {days.map((day, idx) => {
          const r = clampRatio(day.ratio);
          const stage = growthStage(r);
          const scaleY = 0.36 + r * 0.68;
          const bladeOpacity = 0.35 + r * 0.65;
          return (
            <div
              key={day.dateStr}
              data-lush={stage}
              className={cn(
                'flex flex-col items-center rounded-md px-1 pt-1 transition-colors duration-300',
                day.isToday ? 'bg-primary/[0.06]' : 'bg-transparent',
              )}
            >
              <svg
                width="38"
                height="28"
                viewBox="0 0 38 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                shapeRendering="crispEdges"
                className="overflow-visible"
              >
                <rect x="5" y="24" width="28" height="3" fill="var(--grass-deep)" opacity="0.24" />
                <g
                  className={cn(
                    'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    idx % 2 === 0 ? 'botanical-breeze-a' : 'botanical-breeze-b',
                  )}
                  style={{
                    transform: `scaleY(${scaleY.toFixed(3)})`,
                    transformOrigin: '19px 25px',
                    opacity: bladeOpacity.toFixed(2),
                  }}
                >
                  <rect x="10" y="13" width="4" height="11" fill="var(--grass-deep)" />
                  <rect x="17" y="7" width="4" height="17" fill="var(--grass-mid)" />
                  <rect x="24" y="11" width="4" height="13" fill="var(--grass-tip)" />
                  {r >= 0.99 && <rect x="17" y="2" width="4" height="4" fill="var(--primary)" opacity="0.9" />}
                </g>
              </svg>
              <span
                className={cn(
                  'mt-0.5 font-mono text-[10px] leading-none tabular-nums',
                  day.isToday ? 'font-semibold text-primary' : 'text-muted-foreground',
                )}
              >
                {day.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Tier 3 (Living): Multi-layered Pixel Pine Sanctuary horizon for Focus SessionView.
 */
export function SanctuaryPineMeadow({
  progress,
  onBreak = false,
  className,
}: {
  progress: number;
  onBreak?: boolean;
  className?: string;
}) {
  const ratio = clampRatio(progress);
  const stage = growthStage(ratio);
  const treeScale = 0.86 + ratio * 0.2;
  const crownOpacity = 0.4 + ratio * 0.6;
  const sideScale = 0.82 + ratio * 0.18;

  return (
    <div
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        className,
      )}
      data-stage={stage}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="block h-28 w-full sm:h-36"
      >
        {/* Distant stepped botanical horizon band */}
        <rect x="0" y="120" width="1440" height="40" fill={onBreak ? 'var(--chestnut)' : 'var(--pine-mid)'} opacity="0.1" />
        <rect x="110" y="108" width="280" height="12" fill={onBreak ? 'var(--chestnut)' : 'var(--pine-mid)'} opacity="0.09" />
        <rect x="560" y="104" width="320" height="16" fill={onBreak ? 'var(--chestnut)' : 'var(--pine-mid)'} opacity="0.09" />
        <rect x="1030" y="110" width="260" height="10" fill={onBreak ? 'var(--chestnut)' : 'var(--pine-mid)'} opacity="0.09" />

        {/* Outer Distant Pixel Pines */}
        <g className="botanical-canopy-sway" style={{ opacity: 0.28 }}>
          <PixelPine x={96} y={134} scale={1.35} tone="deep" />
          <PixelPine x={240} y={134} scale={1.1} tone="mid" />
          <PixelPine x={1190} y={134} scale={1.15} tone="mid" />
          <PixelPine x={1330} y={134} scale={1.4} tone="deep" />
        </g>

        {/* Secondary Growing Pixel Pines */}
        <g
          className="botanical-canopy-sway transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scale(${sideScale.toFixed(3)})`, transformOrigin: '480px 136px', opacity: 0.56 }}
        >
          <PixelPine x={480} y={136} scale={1.35} tone="mid" />
        </g>
        <g
          className="botanical-canopy-sway transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scale(${sideScale.toFixed(3)})`, transformOrigin: '960px 136px', opacity: 0.56 }}
        >
          <PixelPine x={960} y={136} scale={1.35} tone="mid" />
        </g>

        {/* Living Central Sanctuary Pixel Pine */}
        <g
          className="botanical-canopy-sway transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scale(${treeScale.toFixed(3)})`, transformOrigin: '720px 136px' }}
        >
          <rect x="714" y="108" width="12" height="28" fill="var(--chestnut)" opacity="0.82" />
          <rect x="676" y="92" width="88" height="16" fill={onBreak ? 'var(--grass-deep)' : 'var(--pine-deep)'} />
          <rect
            x="686"
            y="76"
            width="68"
            height="16"
            fill={onBreak ? 'var(--grass-mid)' : 'var(--pine-mid)'}
            style={{ opacity: (0.65 + ratio * 0.35).toFixed(2) }}
          />
          <rect
            x="698"
            y="60"
            width="44"
            height="16"
            fill={onBreak ? 'var(--grass-tip)' : 'var(--pine-light)'}
            style={{ opacity: crownOpacity.toFixed(2) }}
          />
          <rect
            x="710"
            y="44"
            width="20"
            height="16"
            fill={onBreak ? 'var(--grass-tip)' : 'var(--pine-light)'}
            style={{ opacity: crownOpacity.toFixed(2) }}
          />
        </g>

        {/* Full-bleed Foreground Pixel Meadow */}
        <rect x="0" y="134" width="1440" height="26" fill="var(--grass-mid)" opacity="0.22" />
        <rect x="0" y="146" width="1440" height="14" fill="var(--pine-deep)" opacity="0.18" />

        {/* Swaying Pixel Grass Blades across Full Width */}
        <g className="botanical-breeze-a">
          <rect x="170" y="114" width="5" height="20" fill="var(--grass-deep)" opacity="0.7" />
          <rect x="180" y="106" width="5" height="28" fill="var(--grass-tip)" opacity="0.82" />
          <rect x="576" y="116" width="5" height="18" fill="var(--grass-deep)" opacity="0.74" />
          <rect x="586" y="108" width="5" height="26" fill="var(--grass-tip)" opacity="0.86" />
        </g>
        <g className="botanical-breeze-b">
          <rect x="352" y="118" width="5" height="16" fill="var(--grass-mid)" opacity="0.72" />
          <rect x="650" y="118" width="4" height="16" fill="var(--grass-mid)" opacity="0.78" />
          <rect x="786" y="116" width="4" height="18" fill="var(--grass-tip)" opacity="0.84" />
          <rect x="1086" y="118" width="5" height="16" fill="var(--grass-mid)" opacity="0.74" />
        </g>
        <g className="botanical-breeze-a">
          <rect x="850" y="114" width="5" height="20" fill="var(--grass-mid)" opacity="0.74" />
          <rect x="860" y="108" width="5" height="26" fill="var(--grass-tip)" opacity="0.86" />
          <rect x="1264" y="114" width="5" height="20" fill="var(--grass-deep)" opacity="0.72" />
          <rect x="1274" y="106" width="5" height="28" fill="var(--grass-tip)" opacity="0.84" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Tier 3: Stepped Pixel Forest backdrop for Auth screens.
 */
export function ForestHorizonBackdrop({
  variant = 'landing',
  className,
}: {
  variant?: 'landing' | 'auth';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'pointer-events-none w-full overflow-hidden select-none',
        variant === 'auth' ? 'h-24 opacity-85' : 'h-20 sm:h-28',
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="block h-full w-full"
      >
        <rect x="0" y="82" width="1200" height="28" fill="var(--pine-mid)" opacity="0.1" />
        <g className="botanical-canopy-sway" style={{ opacity: 0.34 }}>
          <PixelPine x={92} y={96} scale={1.45} tone="deep" />
          <PixelPine x={136} y={96} scale={1.1} tone="mid" />
          <PixelPine x={1084} y={96} scale={1.4} tone="deep" />
        </g>
        <rect x="0" y="94" width="1200" height="16" fill="var(--grass-mid)" opacity="0.22" />
        <rect x="0" y="102" width="1200" height="8" fill="var(--pine-deep)" opacity="0.16" />
        <g className="botanical-breeze-a">
          <rect x="180" y="78" width="5" height="16" fill="var(--grass-deep)" opacity="0.68" />
          <rect x="190" y="72" width="5" height="22" fill="var(--grass-tip)" opacity="0.82" />
        </g>
        <g className="botanical-breeze-b">
          <rect x="1018" y="78" width="5" height="16" fill="var(--grass-mid)" opacity="0.7" />
          <rect x="1028" y="72" width="5" height="22" fill="var(--grass-tip)" opacity="0.82" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Tier 2: Crisp Pixel meadow ground pad positioned neatly underneath Pixel Marten.
 */
export function MartenMeadowCluster({ className }: { className?: string }) {
  return (
    <span
      className={cn('pointer-events-none inline-flex items-center justify-center select-none', className)}
      aria-hidden="true"
    >
      <svg
        width="88"
        height="18"
        viewBox="0 0 88 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
      >
        <rect x="10" y="13" width="68" height="4" fill="var(--grass-mid)" opacity="0.28" />
        <rect x="18" y="11" width="52" height="2" fill="var(--grass-deep)" opacity="0.22" />
        <rect x="12" y="6" width="3" height="7" fill="var(--grass-deep)" opacity="0.68" />
        <rect x="17" y="3" width="3" height="10" fill="var(--grass-tip)" opacity="0.78" />
        <rect x="68" y="6" width="3" height="7" fill="var(--grass-mid)" opacity="0.7" />
        <rect x="73" y="4" width="3" height="9" fill="var(--grass-tip)" opacity="0.78" />
      </svg>
    </span>
  );
}

/**
 * Shared 16-bit Pixel Pine logo matching the Landing Page header & footer.
 */
export function PixelPineLogo({ className = 'h-5 w-5 text-primary' }: { className?: string }) {
  return (
    <svg
      className={cn(className, 'shrink-0')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      shapeRendering="crispEdges"
    >
      <rect x="11" y="18" width="2" height="4" fill="currentColor" />
      <rect x="4" y="14" width="16" height="4" fill="currentColor" />
      <rect x="6" y="10" width="12" height="4" fill="currentColor" />
      <rect x="8" y="6" width="8" height="4" fill="currentColor" />
      <rect x="10" y="3" width="4" height="3" fill="currentColor" />
    </svg>
  );
}

/**
 * Tiny 3x3px pixel markers placed at corners of Pixel-Modern glass & focus cards.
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

/**
 * Subtle palette-adaptive pixel-grass tufts perched along the outer top rim of primary CTA buttons.
 */
export function PixelGrassCtaAccent() {
  return (
    <span aria-hidden="true" className="pointer-events-none select-none">
      {/* Left 2-blade pixel sprout */}
      <svg
        viewBox="0 0 14 6"
        fill="none"
        shapeRendering="crispEdges"
        className="pixel-grass-tuft pointer-events-none absolute -top-[5px] left-2.5 h-[6px] w-[14px]"
      >
        <rect x="2" y="4" width="10" height="2" fill="var(--grass-deep)" />
        <rect x="3" y="2" width="2" height="2" fill="var(--grass-mid)" />
        <rect x="4" y="0" width="2" height="2" fill="var(--grass-tip)" />
        <rect x="8" y="2" width="2" height="2" fill="var(--grass-mid)" />
        <rect x="9" y="1" width="2" height="1" fill="var(--grass-tip)" />
      </svg>

      {/* Right fuller pixel-grass tuft */}
      <svg
        viewBox="0 0 22 8"
        fill="none"
        shapeRendering="crispEdges"
        className="pixel-grass-tuft pointer-events-none absolute -top-[7px] right-2.5 h-[8px] w-[22px]"
      >
        <rect x="2" y="6" width="18" height="2" fill="var(--grass-deep)" />
        <rect x="4" y="4" width="2" height="2" fill="var(--pine-mid)" />
        <rect x="5" y="2" width="2" height="2" fill="var(--grass-tip)" />
        <rect x="9" y="3" width="2" height="3" fill="var(--grass-mid)" />
        <rect x="10" y="1" width="2" height="2" fill="var(--grass-tip)" />
        <rect x="14" y="4" width="2" height="2" fill="var(--grass-mid)" />
        <rect x="15" y="2" width="2" height="2" fill="var(--grass-tip)" />
      </svg>
    </span>
  );
}
