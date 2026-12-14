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
  const radius = 11;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <aside
      className="fixed right-4 bottom-20 z-40 md:bottom-5 md:right-5"
      aria-label="Phiên tập trung đang chạy"
    >
      <m.button
        type="button"
        className="flex max-w-[min(320px,calc(100vw-32px))] items-center gap-2.5 rounded-full border border-primary bg-background py-2 pl-2.5 pr-3 text-left text-foreground shadow-xl transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer"
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.96 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={() => onOpenSession(snapshot.id)}
      >
        <span className="sr-only">Quay lại phiên tập trung đang chạy: </span>
        <span className="relative grid h-7 w-7 shrink-0 place-items-center" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
            <circle cx="14" cy="14" r={radius} fill="none" stroke="var(--secondary)" strokeWidth={2.5} />
            <circle
              cx="14"
              cy="14"
              r={radius}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 400ms linear' }}
            />
          </svg>
          <span className="active-focus-pill__dot absolute h-1.5 w-1.5 rounded-full bg-primary" />
        </span>

        <span className="grid min-w-0 leading-tight">
          <strong className="text-sm font-bold text-primary tabular-nums">
            {mins}:{secs}
          </strong>
          <span className="truncate text-xs text-muted-foreground">{snapshot.intention}</span>
        </span>

        <span className="inline-flex shrink-0 items-center text-muted-foreground" aria-hidden="true">
          <StaticIcon name="chevronRight" size={16} />
        </span>
      </m.button>
    </aside>
  );
}
