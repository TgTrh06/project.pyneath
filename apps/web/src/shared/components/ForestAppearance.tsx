import { useEffect, useRef, type ReactNode } from 'react';
import { ThemeSelect } from '../theme/ThemeSelect';

export function ForestAppearance({ children }: { children?: ReactNode }) {
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      const details = panel.current;
      if (event.target instanceof Node && details?.open && !details.contains(event.target)) {
        if (details.contains(document.activeElement)) details.querySelector('summary')?.focus();
        details.open = false;
      }
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  return (
    <details
      className="forest-appearance relative inline-block"
      ref={panel}
      onKeyDown={event => {
        if (event.key === 'Escape' && panel.current?.open) {
          event.stopPropagation();
          panel.current.open = false;
          panel.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary
        aria-label="Không khí khu rừng"
        title="Không khí khu rừng"
        className="inline-flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-border bg-card text-foreground shadow-xs transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="23" cy="9" r="4" fill="#e1b77b" />
          <path
            d="m12 5-6 10h3l-6 9h18l-6-9h3L12 5ZM12 24v5M22 1V0M29 9h3M27 3l2-2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      <div className="forest-appearance-panel absolute right-0 z-50 mt-2 grid w-72 gap-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-xl">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">Không khí khu rừng</h2>
        <ThemeSelect />
        {children}
      </div>
    </details>
  );
}
