import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../../lib/cn';

export function CopyButton({
  value,
  label = 'Sao chép',
  copiedLabel = 'Đã sao chép',
  compact = false,
  className,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  compact?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored gracefully in non-secure test contexts.
    }
  };

  return (
    <button
      type="button"
      onClick={e => void handleCopy(e)}
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-card text-[11px] font-medium transition-colors hover:bg-muted focus-visible:outline-none',
        compact ? 'px-1.5 py-1' : 'px-2 py-1',
        copied ? 'border-emerald/40 bg-emerald-soft text-emerald' : 'text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      {copied ? (
        <Check className="size-3 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="size-3 shrink-0" aria-hidden="true" />
      )}
      {!compact && <span>{copied ? copiedLabel : label}</span>}
    </button>
  );
}
