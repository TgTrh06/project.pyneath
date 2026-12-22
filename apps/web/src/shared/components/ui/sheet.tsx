import type * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/cn';
import { DRAWER_TRANSITION, OVERLAY_TRANSITION } from '../../lib/motion';
import { useOverlayFocus } from './dialog';

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const focus = useOverlayFocus();
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Root
          open={open}
          onOpenChange={next => {
            if (!next) onClose();
          }}
        >
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay forceMount asChild>
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={OVERLAY_TRANSITION}
                className="fixed inset-0 z-[70] bg-black/30 backdrop-blur-[1px]"
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content forceMount asChild {...focus}>
              <m.div
                initial={reduced ? false : { x: '100%' }}
                animate={{ x: 0, transition: DRAWER_TRANSITION }}
                exit={reduced ? undefined : { x: '100%', transition: OVERLAY_TRANSITION }}
                className={cn(
                  'fixed inset-y-0 right-0 z-[75] flex h-dvh w-[min(420px,100vw)] flex-col border-l border-border bg-popover text-foreground shadow-2xl focus-visible:outline-none',
                  className,
                )}
              >
                <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
                  <DialogPrimitive.Title className="truncate text-base font-semibold tracking-tight text-foreground">
                    {title}
                  </DialogPrimitive.Title>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Đóng"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </header>
                <DialogPrimitive.Description
                  className={
                    description
                      ? 'border-b border-border bg-muted/20 px-4 py-2 text-xs text-muted-foreground'
                      : 'sr-only'
                  }
                >
                  {description ?? title}
                </DialogPrimitive.Description>
                <div className="flex-1 overflow-y-auto p-4">{children}</div>
                {footer && <footer className="shrink-0 border-t border-border bg-popover px-4 py-3">{footer}</footer>}
              </m.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}
    </AnimatePresence>
  );
}
