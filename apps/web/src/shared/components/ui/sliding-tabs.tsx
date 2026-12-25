import { useId, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/cn';

export interface SlidingTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

const SLIDE_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 34,
  mass: 0.65,
};

/**
 * Reusable spring layoutId sliding pill bar for workspace tabs & status filters.
 * Uses high-contrast Primary active fill so selected states pop unmistakably in both light and dark themes.
 */
export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  surface = 'auto',
  ariaLabel = 'Bộ lọc',
  className,
}: {
  items: ReadonlyArray<SlidingTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  surface?: 'auto' | 'forest';
  ariaLabel?: string;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const groupId = useId();
  const isForest = surface === 'forest';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-xl border p-1',
        isForest
          ? 'border-white/14 bg-white/[0.04] backdrop-blur-md'
          : 'border-border bg-muted/65',
        className,
      )}
    >
      {items.map(item => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'relative inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150 active:scale-[0.985]',
              active
                ? isForest
                  ? 'font-semibold text-[#0b211b]'
                  : 'font-semibold text-primary-foreground'
                : isForest
                  ? 'text-[#b7ccc1] hover:text-[#f8f7f2]'
                  : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active && (
              <motion.span
                layoutId={prefersReducedMotion ? undefined : groupId}
                transition={SLIDE_SPRING}
                aria-hidden="true"
                className={cn(
                  'absolute inset-0 rounded-lg shadow-sm',
                  isForest ? 'bg-[#89ddb4]' : 'bg-primary',
                )}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
              {item.icon}
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 font-mono text-[11.5px] leading-none tabular-nums',
                    active
                      ? isForest
                        ? 'bg-[#102f28]/15 text-[#0b211b]'
                        : 'bg-primary-foreground/18 text-primary-foreground'
                      : isForest
                        ? 'bg-white/10 text-[#cfe2d8]'
                        : 'bg-background/80 text-muted-foreground',
                  )}
                >
                  {item.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
