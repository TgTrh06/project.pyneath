import * as React from 'react';
import { cn } from '../../lib/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  startIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', startIcon, ...props }, ref) => {
    const field = (
      <input
        ref={ref}
        type={type}
        className={cn(
          'flex h-[34px] w-full rounded-md border border-input bg-background px-2.5 py-1 text-[13px] text-foreground transition-colors file:border-0 file:bg-transparent file:text-[13px] file:font-medium placeholder:text-muted-foreground hover:border-foreground/20 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50',
          startIcon && 'pl-8',
          className,
        )}
        {...props}
      />
    );

    if (!startIcon) return field;

    return (
      <div className="relative flex w-full items-center">
        <span className="pointer-events-none absolute left-2.5 flex items-center text-muted-foreground">
          {startIcon}
        </span>
        {field}
      </div>
    );
  },
);
Input.displayName = 'Input';
