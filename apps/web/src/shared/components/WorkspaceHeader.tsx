import type { ReactNode } from 'react';
import { StaticIcon, type StaticIconName } from './icons/StaticIcons';
import { cn } from '../lib/cn';

/**
 * Persistent page header bar: keeps a steady height and crisp border-b across routes
 * so navigation never causes horizontal dividers to jump or flicker, while title and
 * actions cross-fade smoothly inside.
 */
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
        'flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-3.5 sm:px-6',
        className,
      )}
    >
      <div className="header-content-enter min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          {icon && <StaticIcon name={icon} size={18} className="shrink-0 text-muted-foreground" />}
          <h1 id={headingId} className="m-0 text-[19px] leading-tight font-semibold tracking-tight text-foreground sm:text-xl">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && <p className="m-0 mt-1 text-[13.5px] leading-snug text-muted-foreground">{subtitle}</p>}
      </div>

      {actions && <div className="header-content-enter flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
