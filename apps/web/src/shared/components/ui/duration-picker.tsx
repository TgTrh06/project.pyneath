import { useId } from 'react';
import { m } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export type Duration = 5 | 10 | 25 | 50;

export function DurationPicker({
  value,
  onChange,
  compact = false,
}: {
  value: Duration;
  onChange: (value: Duration) => void;
  compact?: boolean;
}) {
  const groupId = useId();
  return (
    <fieldset className={cn('border-0 p-0', !compact && 'my-2')}>
      {!compact && (
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
          Khoảng tập trung
        </legend>
      )}
      <div
        role={compact ? 'group' : undefined}
        aria-label={compact ? 'Khoảng tập trung' : undefined}
        className="relative inline-grid grid-cols-4 gap-0.5 rounded-[2px] border border-border bg-muted/60 p-0.5"
      >
        {([5, 10, 25, 50] as const).map(minutes => {
          const active = value === minutes;
          return (
            <button
              key={minutes}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(minutes)}
              className={cn(
                'relative z-10 inline-flex h-8 items-center justify-center rounded-[2px] px-3 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {active && (
                <m.span
                  layoutId={`duration-pill-${groupId}`}
                  className="absolute inset-0 -z-10 rounded-[2px] border border-border bg-background shadow-2xs"
                  transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                  aria-hidden="true"
                />
              )}
              <span>{minutes} phút</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ErrorMessage({ message, retry }: { message: string; retry?: () => void }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-destructive/30 bg-destructive/8 px-3 py-2 text-[13px] text-destructive"
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </span>
      {retry && (
        <button
          type="button"
          onClick={retry}
          className="rounded-[2px] px-2 py-0.5 text-xs font-medium underline underline-offset-4 hover:bg-destructive/15 cursor-pointer"
        >
          Thử lại
        </button>
      )}
    </div>
  );
}
