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

/**
 * Tier 1: Soft rolling 2D meadow + rounded pine silhouettes pinned gently above
 * the expanded sidebar footer. Deliberately static to stay unobtrusive during work.
 */
export function SidebarPineHorizon({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'pointer-events-none relative h-11 w-full overflow-hidden select-none',
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 220 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
        className="block h-full w-full"
      >
        {/* Distant soft pine silhouette cluster */}
        <path
          d="M26 36 C21 36 20 31 24 27 C21 26 22 21 26 17 C24 16 26 11 29 9 C32 11 34 16 32 17 C36 21 37 26 34 27 C38 31 37 36 32 36 Z"
          fill="var(--pine-mid)"
          opacity="0.22"
        />
        <path
          d="M46 37 C40 37 39 30 44 25 C40 24 41 18 46 13 C44 12 46 6 50 4 C54 6 56 12 54 13 C59 18 60 24 56 25 C61 30 60 37 54 37 Z"
          fill="var(--pine-deep)"
          opacity="0.26"
        />
        <path
          d="M174 37 C169 37 168 31 172 26 C169 25 170 19 175 15 C173 14 175 9 178 7 C181 9 183 14 181 15 C186 19 187 25 184 26 C188 31 187 37 182 37 Z"
          fill="var(--pine-mid)"
          opacity="0.24"
        />
        {/* Soft curved meadow hill */}
        <path
          d="M0 44 L0 36 Q55 27 115 34 T220 32 L220 44 Z"
          fill="var(--grass-mid)"
          opacity="0.2"
        />
        <path
          d="M0 44 L0 39 Q75 32 145 38 T220 36 L220 44 Z"
          fill="var(--pine-deep)"
          opacity="0.16"
        />
        {/* Gentle organic grass blades */}
        <path d="M68 37 Q65 29 63 26 Q68 30 70 37 Z" fill="var(--grass-deep)" opacity="0.55" />
        <path d="M72 37 Q73 27 77 24 Q75 31 74 37 Z" fill="var(--grass-tip)" opacity="0.55" />
        <path d="M161 36 Q158 29 156 26 Q160 30 163 36 Z" fill="var(--grass-mid)" opacity="0.5" />
        <path d="M165 36 Q167 27 171 25 Q168 31 167 36 Z" fill="var(--grass-tip)" opacity="0.55" />
      </svg>
    </div>
  );
}

/**
 * Tier 2: Delicate curved 2D pine needle sprig tucked into the right edge of WorkspaceHeader.
 */
export function HeaderPineSprig({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none inline-flex shrink-0 items-center select-none opacity-75',
        className,
      )}
      aria-hidden="true"
    >
      <svg width="44" height="24" viewBox="0 0 44 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M4 18 Q18 15 34 7"
          stroke="var(--pine-mid)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M12 16 Q9 10 13 7 Q15 11 14 15.5 Z"
          fill="var(--grass-mid)"
          opacity="0.65"
        />
        <path
          d="M19 13.5 Q18 7 23 5 Q24 9.5 21 13 Z"
          fill="var(--pine-light)"
          opacity="0.72"
        />
        <path
          d="M26 10.5 Q27 5 32 3.5 Q31 8 28 10 Z"
          fill="var(--grass-tip)"
          opacity="0.8"
        />
        <path
          d="M17 14.5 Q22 18 27 17 Q23 14 18 14 Z"
          fill="var(--pine-deep)"
          opacity="0.45"
        />
        <circle cx="36.5" cy="6" r="2.2" fill="var(--pine-light)" opacity="0.75" />
      </svg>
    </span>
  );
}

/**
 * Tier 3 (Living): Organic pine & meadow cluster for the ReturnView greeting strip.
 * Foliage scales smoothly as daily completion progresses (`progress: 0..1`).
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
  const canopyScale = 0.86 + ratio * 0.2;
  const topCanopyOpacity = 0.35 + ratio * 0.6;

  return (
    <div
      className={cn(
        'pointer-events-none relative h-11 w-[112px] shrink-0 overflow-hidden select-none',
        className,
      )}
      data-stage={stage}
      aria-hidden="true"
    >
      <svg viewBox="0 0 112 44" fill="none" xmlns="http://www.w3.org/2000/svg" className="block h-full w-full">
        {/* Background soft hill */}
        <path
          d="M2 44 Q30 33 58 37 T110 35 L110 44 Z"
          fill="var(--grass-mid)"
          opacity="0.22"
        />
        <path
          d="M4 44 Q42 36 80 40 T110 39 L110 44 Z"
          fill="var(--pine-deep)"
          opacity="0.2"
        />

        {/* Living Pine Sapling */}
        <g
          className="botanical-canopy-sway transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scale(${canopyScale.toFixed(3)})`, transformOrigin: '64px 39px' }}
        >
          <path d="M64 38 L64 25" stroke="var(--chestnut)" strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
          {/* Rounded lower tier */}
          <path
            d="M52 31 C49 31 49 26 55 23 C59 21 69 21 73 23 C79 26 79 31 76 31 Z"
            fill="var(--pine-deep)"
          />
          {/* Rounded middle tier */}
          <path
            d="M55 24 C52 24 53 19 58 16 C61 14 67 14 70 16 C75 19 76 24 73 24 Z"
            fill="var(--pine-mid)"
            style={{ opacity: (0.68 + ratio * 0.32).toFixed(2) }}
          />
          {/* Blooming crown tier */}
          <path
            d="M58 17 C56 17 57 12 64 8 C71 12 72 17 70 17 Z"
            fill="var(--pine-light)"
            className="transition-opacity duration-500"
            style={{ opacity: topCanopyOpacity.toFixed(2) }}
          />
        </g>

        {/* Left & Right Swaying Grass Blades */}
        <g className="botanical-breeze-a">
          <path d="M24 39 Q20 29 17 24 Q23 29 26 39 Z" fill="var(--grass-deep)" opacity="0.72" />
          <path d="M28 39 Q30 27 34 22 Q32 30 30 39 Z" fill="var(--grass-tip)" opacity="0.85" />
          <path d="M33 40 Q38 32 42 29 Q38 35 35 40 Z" fill="var(--grass-mid)" opacity="0.75" />
        </g>
        <g className="botanical-breeze-b">
          <path d="M84 39 Q82 30 79 26 Q84 31 86 39 Z" fill="var(--grass-mid)" opacity="0.78" />
          <path d="M88 39 Q91 28 96 24 Q92 31 90 39 Z" fill="var(--grass-tip)" opacity="0.88" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Tier 3 (Living): 7-day interactive grass meadow strip inside HabitsView.
 * Each day's blade tuft grows taller and lusher as habits are checked in.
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
                className="overflow-visible"
              >
                <path d="M4 26 Q19 22 34 26 Z" fill="var(--grass-deep)" opacity="0.22" />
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
                  <path d="M13 25 Q9 15 6 11 Q12 15 15 25 Z" fill="var(--grass-deep)" />
                  <path d="M18 25 Q18 11 20 5 Q22 14 21 25 Z" fill="var(--grass-mid)" />
                  <path d="M24 25 Q28 14 32 10 Q27 17 26 25 Z" fill="var(--grass-tip)" />
                  {r >= 0.99 && (
                    <circle cx="20" cy="4" r="2" fill="var(--primary)" opacity="0.85" />
                  )}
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
 * Tier 3 (Living): Rich multi-layered 2D Pine & Grass horizon anchoring Focus Sanctuary.
 * The central pine's canopy fills out smoothly as focus session progress reaches 100%.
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
  const treeScale = 0.88 + ratio * 0.16;
  const crownOpacity = 0.32 + ratio * 0.68;

  return (
    <div
      className={cn(
        'pointer-events-none relative w-full max-w-2xl overflow-hidden select-none',
        className,
      )}
      data-stage={stage}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 640 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax meet"
        className="block h-24 w-full sm:h-28"
      >
        {/* Distant soft misted ridge */}
        <path
          d="M0 120 L0 88 Q120 62 240 82 T480 76 T640 84 L640 120 Z"
          fill={onBreak ? 'var(--chestnut)' : 'var(--pine-mid)'}
          opacity="0.1"
        />

        {/* Flanking soft pine silhouettes */}
        <g className="botanical-canopy-sway" style={{ opacity: 0.28 }}>
          <path
            d="M110 92 C98 92 96 81 106 73 C99 71 101 59 110 51 C106 49 110 38 117 34 C124 38 128 49 124 51 C133 59 135 71 128 73 C138 81 136 92 124 92 Z"
            fill="var(--pine-deep)"
          />
          <path
            d="M518 92 C507 92 505 82 514 74 C508 72 510 61 518 53 C515 51 518 41 524 37 C530 41 533 51 530 53 C538 61 540 72 534 74 C543 82 541 92 530 92 Z"
            fill="var(--pine-deep)"
          />
        </g>

        {/* Central Living Sanctuary Pine */}
        <g
          className="botanical-canopy-sway transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scale(${treeScale.toFixed(3)})`, transformOrigin: '320px 96px' }}
        >
          <path d="M320 96 L320 66" stroke="var(--chestnut)" strokeWidth="4.5" strokeLinecap="round" opacity="0.72" />
          {/* Bottom rounded pine tier */}
          <path
            d="M288 80 C280 80 282 67 297 60 C306 56 334 56 343 60 C358 67 360 80 352 80 Z"
            fill={onBreak ? 'var(--grass-deep)' : 'var(--pine-deep)'}
          />
          {/* Middle rounded pine tier */}
          <path
            d="M295 62 C288 62 291 50 304 43 C312 39 328 39 336 43 C349 50 352 62 345 62 Z"
            fill={onBreak ? 'var(--grass-mid)' : 'var(--pine-mid)'}
            style={{ opacity: (0.62 + ratio * 0.38).toFixed(2) }}
          />
          {/* Upper crown tier blooming smoothly with progress */}
          <path
            d="M304 44 C299 44 302 32 320 20 C338 32 341 44 336 44 Z"
            fill={onBreak ? 'var(--grass-tip)' : 'var(--pine-light)'}
            className="transition-opacity duration-700"
            style={{ opacity: crownOpacity.toFixed(2) }}
          />
        </g>

        {/* Foreground layered rolling meadow */}
        <path
          d="M0 120 L0 98 Q160 84 320 94 T640 94 L640 120 Z"
          fill="var(--grass-mid)"
          opacity="0.22"
        />
        <path
          d="M0 120 L0 105 Q200 94 400 104 T640 101 L640 120 Z"
          fill="var(--pine-deep)"
          opacity="0.16"
        />

        {/* Multi-phase curved 2D swaying grass clusters */}
        <g className="botanical-breeze-a">
          <path d="M166 101 Q160 84 155 77 Q164 85 169 101 Z" fill="var(--grass-deep)" opacity="0.68" />
          <path d="M174 101 Q177 80 183 72 Q179 86 177 101 Z" fill="var(--grass-tip)" opacity="0.82" />
          <path d="M182 102 Q188 89 194 84 Q188 94 185 102 Z" fill="var(--grass-mid)" opacity="0.72" />
        </g>
        <g className="botanical-breeze-b">
          <path d="M276 98 Q272 86 268 81 Q275 88 278 98 Z" fill="var(--grass-mid)" opacity="0.75" />
          <path d="M362 98 Q365 84 371 78 Q367 89 364 98 Z" fill="var(--grass-tip)" opacity="0.82" />
        </g>
        <g className="botanical-breeze-a">
          <path d="M448 100 Q442 84 437 77 Q446 86 451 100 Z" fill="var(--grass-mid)" opacity="0.72" />
          <path d="M456 100 Q460 82 467 74 Q462 88 459 100 Z" fill="var(--grass-tip)" opacity="0.84" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Tier 3: Subtle multi-layered horizon backdrop for Landing & Auth screens.
 * Uses `preserveAspectRatio="none"` + parent `overflow-hidden` so viewport width never overflows.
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
        className="block h-full w-full"
      >
        <path
          d="M0 110 L0 80 Q180 56 360 76 T740 70 T1200 78 L1200 110 Z"
          fill="var(--pine-mid)"
          opacity="0.1"
        />
        {/* Left & Right rounded pine clusters */}
        <g className="botanical-canopy-sway" style={{ opacity: 0.28 }}>
          <path
            d="M84 94 C71 94 70 81 80 72 C73 69 75 56 85 47 C80 44 84 32 92 27 C100 32 104 44 99 47 C109 56 111 69 104 72 C114 81 113 94 100 94 Z"
            fill="var(--pine-deep)"
          />
          <path
            d="M126 96 C117 96 116 86 123 79 C118 77 119 67 126 60 C123 58 126 49 132 45 C138 49 141 58 138 60 C145 67 146 77 141 79 C148 86 147 96 138 96 Z"
            fill="var(--pine-mid)"
          />
          <path
            d="M1076 95 C1065 95 1064 83 1072 75 C1066 72 1068 60 1077 52 C1073 49 1076 38 1083 34 C1090 38 1093 49 1089 52 C1098 60 1100 72 1094 75 C1102 83 1101 95 1090 95 Z"
            fill="var(--pine-deep)"
          />
        </g>
        <path
          d="M0 110 L0 94 Q280 78 600 92 T1200 88 L1200 110 Z"
          fill="var(--grass-mid)"
          opacity="0.2"
        />
        {/* Gentle grass tufts */}
        <g className="botanical-breeze-a">
          <path d="M180 95 Q176 80 171 74 Q179 81 183 95 Z" fill="var(--grass-deep)" opacity="0.65" />
          <path d="M188 95 Q191 77 197 70 Q193 83 191 95 Z" fill="var(--grass-tip)" opacity="0.8" />
        </g>
        <g className="botanical-breeze-b">
          <path d="M1022 93 Q1018 79 1013 73 Q1021 80 1025 93 Z" fill="var(--grass-mid)" opacity="0.68" />
          <path d="M1030 93 Q1034 76 1040 70 Q1036 82 1033 93 Z" fill="var(--grass-tip)" opacity="0.8" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Tier 2: Compact curved 2D meadow base tucked smoothly beside Marten in Empty States.
 */
export function MartenMeadowCluster({ className }: { className?: string }) {
  return (
    <span
      className={cn('pointer-events-none inline-flex items-end select-none', className)}
      aria-hidden="true"
    >
      <svg width="36" height="24" viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M2 22 Q18 17 34 22 Z" fill="var(--grass-mid)" opacity="0.28" />
        <path d="M9 21 Q6 12 4 9 Q9 12 11 21 Z" fill="var(--grass-deep)" opacity="0.72" />
        <path d="M14 21 Q15 9 18 5 Q18 13 17 21 Z" fill="var(--grass-tip)" opacity="0.86" />
        <path d="M23 21 C20 21 20 17 23 14 C21 13 23 9 26 7 C29 9 31 13 29 14 C32 17 32 21 29 21 Z" fill="var(--pine-mid)" opacity="0.72" />
      </svg>
    </span>
  );
}
