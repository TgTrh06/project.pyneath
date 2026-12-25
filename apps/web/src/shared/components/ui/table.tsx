import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  density?: 'comfortable' | 'standard' | 'compact';
  embedded?: boolean;
}

export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ className, density = 'standard', embedded = false, ...props }, ref) => (
    <div
      tabIndex={0}
      className={cn(
        'w-full overflow-x-auto',
        !embedded && 'rounded-xl border border-border bg-card shadow-panel',
      )}
    >
      <table ref={ref} data-density={density} className={cn('w-full caption-bottom text-sm border-collapse', className)} {...props} />
    </div>
  ),
);
Table.displayName = 'Table';

export const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <thead ref={ref} className={cn('bg-muted/70 [&_tr]:border-b [&_tr]:border-border', className)} {...props} />
  ),
);
TableHeader.displayName = 'TableHeader';

export const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={cn('[&_tr:last-child]:border-0', className)} {...props} />
  ),
);
TableBody.displayName = 'TableBody';

export const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn('border-b border-border/70 transition-colors hover:bg-accent/50 focus-within:bg-accent/50', className)}
      {...props}
    />
  ),
);
TableRow.displayName = 'TableRow';

export const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th
      ref={ref}
      className={cn(
        'h-11 px-3.5 text-left align-middle text-[12.5px] font-medium text-muted-foreground whitespace-nowrap',
        className,
      )}
      {...props}
    />
  ),
);
TableHead.displayName = 'TableHead';

export const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} className={cn('px-3.5 py-2.5 align-middle text-sm text-foreground', className)} {...props} />
  ),
);
TableCell.displayName = 'TableCell';

export type SortDirection = 'asc' | 'desc';

export function SortableTableHead({
  label,
  active,
  direction,
  onSort,
  align = 'left',
  className,
}: {
  label: string;
  active: boolean;
  direction: SortDirection;
  onSort: () => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const Icon = !active ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn(align === 'right' && 'text-right', className)}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          'inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-xs font-medium transition-colors hover:bg-muted hover:text-foreground cursor-pointer',
          active ? 'text-foreground' : 'text-muted-foreground',
          align === 'right' && 'ml-auto flex-row-reverse',
        )}
      >
        <span>{label}</span>
        <Icon className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
      </button>
    </TableHead>
  );
}
