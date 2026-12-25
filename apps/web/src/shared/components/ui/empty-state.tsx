import type { ReactNode } from 'react';
import { VeroMascot } from '../brand/BrandMark';
import { cn } from '../../lib/cn';

export function EmptyState({
  title,
  description,
  action,
  showMascot = true,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  showMascot?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-6 py-10 text-center',
        className,
      )}
    >
      {showMascot && (
        <VeroMascot
          className="mb-3 size-16 opacity-95 drop-shadow-xs"
          alt="Vero — linh vật Verune"
        />
      )}
      <h3 className="m-0 text-sm font-semibold text-foreground">{title}</h3>
      <p className="m-0 mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
