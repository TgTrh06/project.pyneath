import { useId, useRef, useState, type ReactNode } from 'react';
import { draftOwner } from '../auth/privateDrafts';
import { readBrandValue } from '../brandStorage';
import { Button } from './ui';

function storageKey(topic: string) {
  return `pyneath:hint:v1:${encodeURIComponent(draftOwner() ?? 'guest')}:${topic}`;
}
function wasDismissed(topic: string) {
  try {
    return readBrandValue(localStorage, storageKey(topic)) === 'done';
  } catch {
    return false;
  }
}

export function FirstTimeHint({
  topic,
  title,
  children,
  compact = false,
}: {
  topic: 'focus' | 'seed';
  title: string;
  children: ReactNode;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(() => !compact && !wasDismissed(topic));
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(storageKey(topic), 'done');
    } catch {
      // Hint remains dismissed in memory.
    }
    requestAnimationFrame(() => toggle.current?.focus());
  };

  return (
    <aside
      aria-labelledby={id}
      className="mb-4 rounded-xl border border-border bg-secondary/75 px-4 py-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong id={id} className="font-semibold text-foreground">
          {title}
        </strong>
        <Button
          ref={toggle}
          variant="link"
          size="sm"
          aria-expanded={open}
          aria-controls={`${id}-content`}
          onClick={() => setOpen(value => !value)}
        >
          {open ? 'Ẩn hướng dẫn' : 'Xem hướng dẫn'}
        </Button>
      </div>
      {open && (
        <div id={`${id}-content`} className="mt-2 space-y-2 text-muted-foreground">
          <p className="m-0 leading-relaxed">{children}</p>
          <Button variant="ghost" size="sm" onClick={dismiss}>
            Tôi đã hiểu
          </Button>
        </div>
      )}
    </aside>
  );
}
