import { useEffect, useId, useRef, type ReactNode } from 'react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button } from '../../shared/components/ui';

// Keep tools mounted while closed: recovery state and drafts survive modal close.
export function SoloToolPanel({
  enabled,
  open,
  title,
  onClose,
  children,
}: {
  enabled: boolean;
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    if (!enabled || !open) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      document.body.style.overflow = overflow;
      if (dialog.open) dialog.close();
      if (previous?.isConnected) previous.focus();
    };
  }, [enabled, open]);

  if (!enabled) return <>{children}</>;

  return (
    <dialog
      ref={ref}
      className="solo-tool-panel m-auto max-h-[86vh] w-[min(92vw,34rem)] overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs"
      aria-labelledby={id}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-3.5">
        <h2 id={id} className="text-base font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        <Button type="button" variant="outline" size="icon" onClick={onClose} aria-label={`Đóng ${title}`}>
          <StaticIcon name="x" size={14} />
        </Button>
      </header>
      <div className="solo-tool-content max-h-[calc(86vh-3.75rem)] overflow-y-auto p-5">{children}</div>
    </dialog>
  );
}
