import { useMemo } from 'react';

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
    <div className={`orbital-dial${onBreak ? ' is-break' : ''}`}>
      <div className="orbital-dial__aura" aria-hidden="true" />
      <svg className="orbital-dial__svg" viewBox="0 0 320 320" aria-hidden="true">
        <g className="orbital-dial__ticks">
          {ticks.map(t => (
            <line
              key={t.index}
              x1={t.x1.toFixed(2)}
              y1={t.y1.toFixed(2)}
              x2={t.x2.toFixed(2)}
              y2={t.y2.toFixed(2)}
              className={
                t.passed
                  ? t.major
                    ? 'orbital-tick is-major is-passed'
                    : 'orbital-tick is-passed'
                  : t.major
                    ? 'orbital-tick is-major'
                    : 'orbital-tick'
              }
            />
          ))}
        </g>

        <circle cx="160" cy="160" r={radius} className="orbital-dial__track" />
        <circle
          cx="160"
          cy="160"
          r={radius}
          className="orbital-dial__progress"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 160 160)"
        />
        {progress > 0.005 && progress < 0.998 && (
          <circle cx={headX.toFixed(2)} cy={headY.toFixed(2)} r="5.5" className="orbital-dial__head" />
        )}
      </svg>

      <div className="orbital-dial__center">
        <span className="orbital-dial__status">{statusText}</span>
        <div className="focus-room__timer orbital-dial__time" role="timer" aria-live="off" aria-label="Thời gian còn lại">
          {mins}:{secs}
        </div>
        <span className="orbital-dial__meta">
          {percent}% · Chặng {totalMinutes} phút
        </span>
      </div>
    </div>
  );
}
