import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { dismissToast, useToasts, type ToastItem, type ToastTone } from './toastStore';

function ToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'error') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
        <path d="M12 7.5v5.5M12 16.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (tone === 'info') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
        <path d="M12 11v5.5M12 7.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="m8.2 12.4 2.5 2.5 5.1-5.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const toneAccentVar: Record<ToastTone, string> = {
  success: 'var(--primary)',
  info: 'var(--chestnut)',
  error: 'var(--destructive)',
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(item.durationMs);
  const startedAtRef = useRef(Date.now());

  useEffect(() => {
    remainingRef.current = item.durationMs;
  }, [item.id, item.durationMs]);

  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = setTimeout(() => {
      onDismiss(item.id);
    }, Math.max(50, remainingRef.current));

    return () => {
      clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [item.id, paused, onDismiss]);

  const accentColor = toneAccentVar[item.tone];

  return (
    <div
      className={cn(
        'toast-card relative pointer-events-auto rounded-2xl bg-background px-3.5 py-3 text-foreground shadow-xl',
      )}
      data-tone={item.tone}
      role={item.tone === 'error' ? 'alert' : 'status'}
      aria-live={item.tone === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <svg className="toast-border-svg pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <rect
          x="1"
          y="1"
          rx="15"
          ry="15"
          pathLength="100"
          fill="none"
          stroke="var(--border)"
          strokeWidth={2.25}
          style={{ width: 'calc(100% - 2px)', height: 'calc(100% - 2px)' }}
        />
        <rect
          className="toast-border-progress"
          x="1"
          y="1"
          rx="15"
          ry="15"
          pathLength="100"
          fill="none"
          stroke={accentColor}
          strokeWidth={2.25}
          style={{
            width: 'calc(100% - 2px)',
            height: 'calc(100% - 2px)',
            animationDuration: `${item.durationMs}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </svg>

      <div className="relative z-10 flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex shrink-0 items-center justify-center" style={{ color: accentColor }} aria-hidden="true">
          <ToneIcon tone={item.tone} />
        </span>
        <p className="m-0 min-w-0 flex-1 text-sm font-medium leading-snug [overflow-wrap:anywhere]">{item.text}</p>
        <button
          type="button"
          className="-my-1 -mr-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-pointer"
          aria-label="Đóng thông báo"
          onClick={() => onDismiss(item.id)}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ToastViewport() {
  const items = useToasts();
  if (items.length === 0) return null;

  return (
    <section
      className="toast-viewport pointer-events-none fixed right-3 top-3 left-3 z-[90] grid gap-2.5 sm:left-auto sm:right-4 sm:top-4 sm:w-[380px]"
      aria-label="Thông báo hệ thống"
    >
      {items.map(item => (
        <ToastCard key={item.id} item={item} onDismiss={dismissToast} />
      ))}
    </section>
  );
}
