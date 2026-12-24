import type { ReactNode } from 'react';
import { StaticIcon, type StaticIconName } from './icons/StaticIcons';
import { cn } from '../lib/cn';

export function WorkspaceHeader({
  icon,
  title,
  subtitle,
  headingId,
  badge,
  actions,
  className,
}: {
  icon?: StaticIconName;
  title: string;
  subtitle?: string;
  headingId?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-3.5 sm:px-6',
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {icon && <StaticIcon name={icon} size={16} className="shrink-0 text-muted-foreground" />}
          <h1 id={headingId} className="m-0 text-base font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && <p className="m-0 mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
