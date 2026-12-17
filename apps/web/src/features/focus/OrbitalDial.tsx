import { useMemo } from 'react';
import { cn } from '../../shared/lib/cn';

export function OrbitalDial({
  remaining,
  totalSeconds,
  onBreak,
  reconciling,
}: {
  remaining: number;
  totalSeconds: number;
  onBreak: boolean;
  reconciling: boolean;
}) {
  const safeTotal = Math.max(60, totalSeconds);
  const clampedRemaining = Math.max(0, Math.min(safeTotal, remaining));
  const elapsed = Math.max(0, safeTotal - clampedRemaining);
  const progress = Math.max(0, Math.min(1, elapsed / safeTotal));
  const percent = Math.round(progress * 100);
  const totalMinutes = Math.round(safeTotal / 60);

  const mins = String(Math.floor(clampedRemaining / 60)).padStart(2, '0');
  const secs = String(clampedRemaining % 60).padStart(2, '0');

  const radius = 122;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const angleRad = (progress * 360 - 90) * (Math.PI / 180);
  const headX = 160 + radius * Math.cos(angleRad);
  const headY = 160 + radius * Math.sin(angleRad);

  const ticks = useMemo(
    () =>
      Array.from({ length: 60 }, (_, index) => {
        const major = index % 5 === 0;
        const theta = ((index * 6 - 90) * Math.PI) / 180;
        const inner = major ? 136 : 140;
        const outer = 144;
        return {
          index,
          major,
          passed: index / 60 <= progress,
          x1: 160 + inner * Math.cos(theta),
          y1: 160 + inner * Math.sin(theta),
          x2: 160 + outer * Math.cos(theta),
          y2: 160 + outer * Math.sin(theta),
        };
      }),
    [progress],
  );

  const statusText = reconciling
    ? 'Đang xác nhận…'
    : onBreak
      ? 'Đang nghỉ ngắn 2 phút'
      : clampedRemaining <= 120
        ? 'Chặng nước rút'
        : 'Đang tập trung sâu';

  return (
    <div
      className={cn(
        'orbital-dial relative mx-auto grid h-[290px] w-[290px] place-items-center select-none sm:h-[310px] sm:w-[310px]',
        onBreak && 'is-break',
      )}
    >
      <div
        className={cn(
          'orbital-dial__aura pointer-events-none absolute inset-7 animate-pulse rounded-full opacity-35 blur-2xl transition-colors duration-700 motion-reduce:animate-none',
          onBreak ? 'bg-amber-500/35' : 'bg-primary/30',
        )}
        aria-hidden="true"
      />
      <div
        className={cn(
          'pointer-events-none absolute inset-4 rounded-full border border-dashed transition-colors duration-500',
          onBreak ? 'border-amber-500/20' : 'border-primary/20',
        )}
        aria-hidden="true"
      />
      <svg className="orbital-dial__svg relative z-10 h-full w-full" viewBox="0 0 320 320" aria-hidden="true">
        <g className="orbital-dial__ticks">
          {ticks.map(t => (
            <line
              key={t.index}
              x1={t.x1.toFixed(2)}
              y1={t.y1.toFixed(2)}
              x2={t.x2.toFixed(2)}
              y2={t.y2.toFixed(2)}
              strokeWidth={t.major ? 1.5 : 1}
              strokeLinecap="round"
              className={cn(
                'orbital-tick transition-colors duration-300',
                t.passed
                  ? onBreak
                    ? 'is-passed stroke-amber-500'
                    : 'is-passed stroke-primary'
                  : t.major
                    ? 'is-major stroke-muted-foreground/40'
                    : 'stroke-border',
                t.major && 'is-major',
              )}
            />
          ))}
        </g>

        <circle
          cx="160"
          cy="160"
          r={radius}
          fill="none"
          strokeWidth="3"
          className="orbital-dial__track stroke-border"
        />
        <circle
          cx="160"
          cy="160"
          r={radius}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          className={cn(
            'orbital-dial__progress transition-[stroke-dashoffset,stroke] duration-500 ease-linear',
            onBreak ? 'stroke-amber-500' : 'stroke-primary',
          )}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 160 160)"
        />
        {progress > 0.005 && progress < 0.998 && (
          <g>
            <circle
              cx={headX.toFixed(2)}
              cy={headY.toFixed(2)}
              r="9"
              className={cn('opacity-30 transition-colors', onBreak ? 'fill-amber-400' : 'fill-primary')}
            />
            <circle
              cx={headX.toFixed(2)}
              cy={headY.toFixed(2)}
              r="4.5"
              className={cn(
                'orbital-dial__head transition-colors',
                onBreak ? 'fill-amber-500 stroke-background' : 'fill-primary stroke-background',
              )}
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {/* Subtle Milestone Stepper under the center numbers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-7 z-20 flex items-center gap-1.5"
      >
        {[0.25, 0.5, 0.75, 1].map(milestone => {
          const reached = progress >= milestone - 0.01;
          return (
            <span
              key={milestone}
              className={cn(
                'h-1.5 w-3 rounded-[1px] transition-colors duration-300',
                reached
                  ? onBreak
                    ? 'bg-amber-500'
                    : 'bg-primary'
                  : 'bg-border/80',
              )}
            />
          );
        })}
      </div>

      <div className="orbital-dial__center pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 text-center">
        <span className="orbital-dial__status text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          {statusText}
        </span>
        <div
          className="focus-room__timer orbital-dial__time font-mono text-5xl font-semibold tracking-tight text-foreground tabular-nums sm:text-[3.4rem]"
          role="timer"
          aria-live="off"
          aria-label="Thời gian còn lại"
        >
          {mins}:{secs}
        </div>
        <span className="orbital-dial__meta font-mono text-xs text-muted-foreground tabular-nums">
          {percent}% · Chặng {totalMinutes} phút
        </span>
      </div>
    </div>
  );
}
