import type * as React from 'react';
import { CircleCheck, Clock3 } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

export const badgeVariants = cva(
  'inline-flex min-h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[12.5px] font-medium tabular-nums transition-colors',
  {
    variants: {
      variant: {
        default: 'border-primary/20 bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-foreground',
        outline: 'border-border bg-card text-muted-foreground',
        chestnut: 'border-transparent bg-amber-soft text-amber',
        success: 'border-transparent bg-success text-success-foreground',
        pending: 'border-transparent bg-pending-soft text-pending',
        destructive: 'border-transparent bg-rose-soft text-rose',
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
      {(variant === 'success' || variant === 'pending') ? (
        variant === 'success'
          ? <CircleCheck className="size-3.5 shrink-0" aria-hidden="true" />
          : <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
      ) : dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
