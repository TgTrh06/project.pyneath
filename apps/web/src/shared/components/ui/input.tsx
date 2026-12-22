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
          'flex h-10 w-full rounded-lg border border-input bg-card px-3 py-1.5 text-sm text-foreground transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground hover:border-foreground/65 aria-invalid:border-destructive focus-visible:outline-none focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50',
          startIcon && 'pl-9',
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
