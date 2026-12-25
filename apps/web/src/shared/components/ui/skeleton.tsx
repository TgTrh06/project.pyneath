import type * as React from 'react';
import { cn } from '../../lib/cn';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer rounded-md', className)}
      {...props}
    />
  );
}

export function TableRowsSkeleton({
  rows = 5,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="divide-y divide-border p-4" role="status" aria-label="Đang tải dữ liệu">
      <div className="grid gap-3 pb-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, idx) => (
          <Skeleton key={idx} className="h-3 w-20" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className="grid items-center gap-3 py-3.5"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }).map((__, cIdx) => (
            <Skeleton
              key={cIdx}
              className={cn(
                'h-3.5',
                cIdx === 0 ? 'w-20' : cIdx === columns - 1 ? 'ml-auto w-16' : 'w-3/4',
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
