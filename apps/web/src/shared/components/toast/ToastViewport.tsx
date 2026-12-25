import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BellRing, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { cn } from '../../lib/cn';
import { dismissToast, useToasts, type ToastItem, type ToastTone } from './toastStore';

function ToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'important') {
    return <BellRing className="size-4 shrink-0" aria-hidden="true" />;
  }
  if (tone === 'error') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
        <path d="M12 7.5v5.5M12 16.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (tone === 'info') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
        <path d="M12 11v5.5M12 7.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="m8.2 12.4 2.5 2.5 5.1-5.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const toneAccentVar: Record<ToastTone, string> = {
  success: 'var(--emerald)',
  info: 'var(--primary)',
  error: 'var(--destructive)',
  important: 'var(--amber)',
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const { bi } = useI18n();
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
  const isImportant = Boolean(item.important);

  const handleAction = () => {
    item.onAction?.();
    onDismiss(item.id);
  };

  return (
    <div
      className={cn(
        'toast-card toast-spring-in relative pointer-events-auto rounded-xl bg-popover text-popover-foreground shadow-lg',
        isImportant ? 'px-4 py-3.5 shadow-xl' : 'px-4 py-3',
      )}
      data-tone={item.tone}
      data-important={isImportant ? 'true' : undefined}
      role={item.tone === 'error' || isImportant ? 'alert' : 'status'}
      aria-live={item.tone === 'error' || isImportant ? 'assertive' : 'polite'}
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
          rx="12"
          ry="12"
          pathLength="100"
          fill="none"
          stroke="var(--border)"
          strokeWidth={isImportant ? 1.8 : 1.5}
          style={{ width: 'calc(100% - 2px)', height: 'calc(100% - 2px)' }}
        />
        <rect
          className="toast-border-progress"
          x="1"
          y="1"
          rx="12"
          ry="12"
          pathLength="100"
          fill="none"
          stroke={accentColor}
          strokeWidth={isImportant ? 2 : 1.5}
          style={{
            width: 'calc(100% - 2px)',
            height: 'calc(100% - 2px)',
            animationDuration: `${item.durationMs}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </svg>

      <div className="relative z-10 flex items-start gap-2.5">
        <span
          className={cn(
            'mt-0.5 inline-flex shrink-0 items-center justify-center',
            isImportant && 'rounded-lg bg-amber-soft p-1.5',
          )}
          style={{ color: accentColor }}
          aria-hidden="true"
        >
          <ToneIcon tone={item.tone} />
        </span>

        <div className="min-w-0 flex-1">
          {isImportant && (
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span
                data-testid="important-toast-badge"
                className="inline-flex items-center gap-1 rounded-md border border-amber/30 bg-amber-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber"
              >
                <span className="size-1.5 rounded-full bg-amber animate-pulse" aria-hidden="true" />
                {item.badgeLabel ?? bi('Quan trọng', 'Important')}
              </span>
              {paused && (
                <span className="text-[10px] text-muted-foreground">
                  {bi('Đang giữ hiển thị', 'Paused')}
                </span>
              )}
            </div>
          )}

          {item.title && (
            <p className="m-0 text-[13px] font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">
              {item.title}
            </p>
          )}
          <p
            className={cn(
              'm-0 leading-snug [overflow-wrap:anywhere]',
              item.title ? 'mt-0.5 text-xs text-muted-foreground' : 'text-[13px] font-medium text-foreground',
            )}
          >
            {item.text}
          </p>

          {isImportant && item.onAction && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                data-testid="important-toast-action"
                onClick={handleAction}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.98]"
              >
                <span>{item.actionLabel ?? bi('Xem ngay', 'View now')}</span>
                <ArrowRight className="size-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                className="inline-flex h-7 cursor-pointer items-center rounded-md px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {bi('Để sau', 'Later')}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="-my-0.5 -mr-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
          aria-label={bi('Đóng thông báo', 'Dismiss notification')}
          onClick={() => onDismiss(item.id)}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ToastViewport({ hasMobileBottomNav = true }: { hasMobileBottomNav?: boolean }) {
  const { bi } = useI18n();
  const items = useToasts();
  if (items.length === 0) return null;

  return (
    <section
      className={cn(
        'toast-viewport pointer-events-none fixed right-3 left-3 z-[90] grid gap-2.5 sm:left-auto sm:right-4 sm:bottom-4 sm:w-[372px]',
        hasMobileBottomNav ? 'bottom-20 lg:bottom-4' : 'bottom-4',
      )}
      aria-label={bi('Thông báo hệ thống', 'System notifications')}
    >
      {items.map(item => (
        <ToastCard key={item.id} item={item} onDismiss={dismissToast} />
      ))}
    </section>
  );
}
