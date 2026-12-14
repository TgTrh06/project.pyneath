import { useId } from 'react';
import { m } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export type Duration = 5 | 10 | 25 | 50;

export function DurationPicker({
  value,
  onChange,
}: {
  value: Duration;
  onChange: (value: Duration) => void;
}) {
  const groupId = useId();
  return (
    <fieldset className="my-3 border-0 p-0">
      <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Khoảng tập trung
      </legend>
      <div className="relative grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-secondary p-1.5 sm:grid-cols-4">
        {([5, 10, 25, 50] as const).map(minutes => {
          const active = value === minutes;
          return (
            <button
              key={minutes}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(minutes)}
              className={cn(
                'relative z-10 min-h-9 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {active && (
                <m.span
                  layoutId={`duration-pill-${groupId}`}
                  className="absolute inset-0 -z-10 rounded-lg bg-primary shadow-sm"
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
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
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </span>
      {retry && (
        <button
          type="button"
          onClick={retry}
          className="rounded-md px-2 py-1 text-xs font-semibold underline underline-offset-4 hover:bg-destructive/15 cursor-pointer"
        >
          Thử lại
        </button>
      )}
    </div>
  );
}
