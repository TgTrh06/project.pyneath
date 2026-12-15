import type { ReactNode } from 'react';
import { StaticIcon, type StaticIconName } from './icons/StaticIcons';
import { cn } from '../lib/cn';

export function WorkspaceHeader({
  icon,
  title,
  headingId,
  badge,
  center,
  actions,
  className,
}: {
  icon?: StaticIconName;
  title: string;
  headingId?: string;
  badge?: ReactNode;
  center?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'botanical-mist sticky top-0 z-20 flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-3 overflow-hidden border-b border-border bg-background/95 px-4 py-2 backdrop-blur-xs sm:px-6',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <StaticIcon name={icon} size={16} className="shrink-0 text-muted-foreground" />}
        <h1 id={headingId} className="m-0 truncate text-[15px] font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        {badge}
      </div>

      {(center || actions) && (
        <div className="flex flex-wrap items-center gap-2">
          {center}
          {actions}
        </div>
      )}
    </header>
  );
}
