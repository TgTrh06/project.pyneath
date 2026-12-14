import { useEffect, useRef, useState } from 'react';
import { dismissToast, useToasts, type ToastItem, type ToastTone } from './toastStore';
import './toast.css';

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

  return (
    <div
      className="toast-card"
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
      <svg className="toast-border-svg" aria-hidden="true">
        <rect className="toast-border-track" x="1" y="1" rx="13" ry="13" pathLength="100" />
        <rect
          className="toast-border-progress"
          x="1"
          y="1"
          rx="13"
          ry="13"
          pathLength="100"
          style={{
            animationDuration: `${item.durationMs}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </svg>

      <div className="toast-body">
        <span className="toast-icon" aria-hidden="true">
          <ToneIcon tone={item.tone} />
        </span>
        <p className="toast-message">{item.text}</p>
        <button
          type="button"
          className="toast-close-btn"
          aria-label="Đóng thông báo"
          onClick={() => onDismiss(item.id)}
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function ToastViewport() {
  const items = useToasts();
  if (items.length === 0) return null;

  return (
    <section className="toast-viewport" aria-label="Thông báo hệ thống">
      {items.map(item => (
        <ToastCard key={item.id} item={item} onDismiss={dismissToast} />
      ))}
    </section>
  );
}
