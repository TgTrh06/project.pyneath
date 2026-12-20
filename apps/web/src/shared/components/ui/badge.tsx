import type * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

export const badgeVariants = cva(
  'inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium whitespace-nowrap tabular-nums transition-colors',
  {
    variants: {
      variant: {
        default: 'border-primary/20 bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-foreground',
        outline: 'border-border bg-background text-muted-foreground',
        chestnut: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
        success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
        destructive: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant, dot = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
