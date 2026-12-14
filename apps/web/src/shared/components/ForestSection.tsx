import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../lib/cn';

export function ForestSection({
  title,
  children,
  open = false,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  const [expanded, setExpanded] = useState(open);
  return (
    <details
      open={expanded}
      onToggle={event => setExpanded(event.currentTarget.open)}
      className="group rounded-2xl border border-border bg-card shadow-xs transition-colors"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary/60 rounded-2xl [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-chestnut transition-transform duration-150', expanded && 'rotate-180')}
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-border/70 px-5 pb-5 pt-4 text-sm">{children}</div>
    </details>
  );
}
