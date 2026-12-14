import { useEffect, useState } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import {
  clearActiveFocusSession,
  computeActiveRemainingSeconds,
  useActiveFocusSession,
} from '../shared/focus/activeSessionStore';

export function ActiveFocusPill({ onOpenSession }: { onOpenSession: (id: string) => void }) {
  const snapshot = useActiveFocusSession();
  const [remaining, setRemaining] = useState(() => computeActiveRemainingSeconds(snapshot));

  useEffect(() => {
    if (!snapshot) {
      setRemaining(0);
      return;
    }
    const update = () => {
      const left = computeActiveRemainingSeconds(snapshot, Date.now());
      setRemaining(left);
      if (left <= 0) {
        clearActiveFocusSession(snapshot.id);
      }
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [snapshot]);

  if (!snapshot || remaining <= 0) return null;

  const progress = Math.max(0, Math.min(1, 1 - remaining / Math.max(1, snapshot.totalSeconds)));
  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <aside
      className="fixed bottom-20 left-4 z-40 md:bottom-4 lg:left-auto lg:right-4"
      aria-label="Phiên tập trung đang chạy"
    >
      <m.button
        type="button"
        className="flex h-9 max-w-[min(300px,calc(100vw-32px))] items-center gap-2 rounded-full border border-border bg-popover py-1 pl-2 pr-3 text-left text-popover-foreground shadow-md transition-colors hover:border-primary/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.97 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onClick={() => onOpenSession(snapshot.id)}
      >
        <span className="sr-only">Quay lại phiên tập trung đang chạy: </span>
        <span className="relative grid h-6 w-6 shrink-0 place-items-center" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" className="-rotate-90">
            <circle cx="12" cy="12" r={radius} fill="none" stroke="var(--muted)" strokeWidth={2} />
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 400ms linear' }}
            />
          </svg>
          <span className="active-focus-pill__dot absolute h-1.5 w-1.5 rounded-full bg-primary" />
        </span>

        <span className="flex min-w-0 items-center gap-2">
          <strong className="font-mono text-xs font-semibold text-primary tabular-nums">
            {mins}:{secs}
          </strong>
          <span className="truncate text-xs text-muted-foreground">{snapshot.intention}</span>
        </span>

        <StaticIcon name="chevronRight" size={14} className="shrink-0 text-muted-foreground" />
      </m.button>
    </aside>
  );
}
