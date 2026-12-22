import type { ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';
import { StaticIcon, type StaticIconName } from './icons/StaticIcons';
import { Button, Popover, PopoverContent, PopoverTrigger } from './ui';
import { cn } from '../lib/cn';

export interface WorkspaceGuide {
  summary: string;
  steps: string[];
  tip?: string;
}

export function WorkspaceHeader({
  icon,
  title,
  headingId,
  badge,
  guide,
  center,
  actions,
  className,
}: {
  icon?: StaticIconName;
  title: string;
  headingId?: string;
  badge?: ReactNode;
  guide?: WorkspaceGuide;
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
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {icon && <StaticIcon name={icon} size={16} className="shrink-0 text-muted-foreground" />}
        <h1 id={headingId} className="m-0 text-sm font-semibold tracking-tight text-foreground sm:text-[15px]">
          {title}
        </h1>
        {badge}
        {guide && (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label={`Hướng dẫn nhanh: ${title}`}
                title="Hướng dẫn nhanh"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="grid w-80 max-w-[calc(100vw-2rem)] gap-2.5 p-3.5">
              <div className="grid gap-1">
                <strong className="text-xs font-semibold text-foreground">Cách dùng {title}</strong>
                <p className="m-0 text-xs leading-relaxed text-muted-foreground">{guide.summary}</p>
              </div>
              <ol className="m-0 grid list-decimal gap-1 pl-4 text-xs leading-relaxed text-foreground">
                {guide.steps.map(step => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {guide.tip && (
                <p className="m-0 rounded-[2px] border border-border/70 bg-muted/40 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  {guide.tip}
                </p>
              )}
            </PopoverContent>
          </Popover>
        )}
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
