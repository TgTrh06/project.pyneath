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
          'flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-[border-color,box-shadow] file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50',
          startIcon && 'pl-9',
          className,
        )}
        {...props}
      />
    );

    if (!startIcon) return field;

    return (
      <div className="relative flex w-full items-center">
        <span className="pointer-events-none absolute left-3 flex items-center text-muted-foreground">
          {startIcon}
        </span>
        {field}
      </div>
    );
  },
);
Input.displayName = 'Input';
