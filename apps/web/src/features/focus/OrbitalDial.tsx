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

  const radius = 118;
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
        const inner = major ? 133 : 138;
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
        'orbital-dial relative mx-auto my-2 grid h-[300px] w-[300px] place-items-center select-none sm:h-[320px] sm:w-[320px]',
        onBreak && 'is-break',
      )}
    >
      <div
        className={cn(
          'orbital-dial__aura pointer-events-none absolute inset-6 rounded-full opacity-35 blur-2xl transition-colors duration-500 animate-pulse motion-reduce:animate-none',
          onBreak ? 'bg-amber-500/35' : 'bg-primary/25',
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
              strokeWidth={t.major ? 2 : 1}
              strokeLinecap="round"
              className={cn(
                'orbital-tick transition-colors duration-300',
                t.passed
                  ? onBreak
                    ? 'is-passed stroke-amber-500'
                    : 'is-passed stroke-primary'
                  : t.major
                    ? 'is-major stroke-muted-foreground/45'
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
          strokeWidth="6"
          className="orbital-dial__track stroke-border/70"
        />
        <circle
          cx="160"
          cy="160"
          r={radius}
          fill="none"
          strokeWidth="7"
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
          <circle
            cx={headX.toFixed(2)}
            cy={headY.toFixed(2)}
            r="5.5"
            className={cn(
              'orbital-dial__head transition-colors',
              onBreak ? 'fill-amber-500 stroke-background' : 'fill-primary stroke-background',
            )}
            strokeWidth="2.5"
          />
        )}
      </svg>

      <div className="orbital-dial__center pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 text-center">
        <span className="orbital-dial__status text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          {statusText}
        </span>
        <div
          className="focus-room__timer orbital-dial__time font-mono text-5xl font-bold tracking-tight text-foreground tabular-nums sm:text-[3.5rem]"
          role="timer"
          aria-live="off"
          aria-label="Thời gian còn lại"
        >
          {mins}:{secs}
        </div>
        <span className="orbital-dial__meta text-xs font-medium text-muted-foreground tabular-nums">
          {percent}% · Chặng {totalMinutes} phút
        </span>
      </div>
    </div>
  );
}
