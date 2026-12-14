import { useEffect, useState } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import {
  clearActiveFocusSession,
  computeActiveRemainingSeconds,
  useActiveFocusSession,
} from '../shared/focus/activeSessionStore';
import './power-shell.css';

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
    <aside className="active-focus-pill-landmark" aria-label="Phiên tập trung đang chạy">
      <m.button
        type="button"
        className="active-focus-pill"
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.96 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={() => onOpenSession(snapshot.id)}
      >
        <span className="sr-only">Quay lại phiên tập trung đang chạy: </span>
        <span className="active-focus-pill__ring" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 28 28">
            <circle cx="14" cy="14" r={radius} className="active-focus-pill__track" />
            <circle
              cx="14"
              cy="14"
              r={radius}
              className="active-focus-pill__arc"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="active-focus-pill__dot" />
        </span>

        <span className="active-focus-pill__copy">
          <strong className="active-focus-pill__time tabular-nums">
            {mins}:{secs}
          </strong>
          <span className="active-focus-pill__title">{snapshot.intention}</span>
        </span>

        <span className="active-focus-pill__action" aria-hidden="true">
          <StaticIcon name="chevronRight" size={16} />
        </span>
      </m.button>
    </aside>
  );
}
