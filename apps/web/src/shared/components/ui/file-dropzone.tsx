import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FileUp, X } from 'lucide-react';
import { cn } from '../../lib/cn';

const DEFAULT_ACCEPT = '.xml,.pdf,.jpg,.jpeg,.png';
const ALLOWED_EXTENSIONS = new Set(['.xml', '.pdf', '.jpg', '.jpeg', '.png']);
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface FileDropzoneProps {
  file?: File | null;
  onFileSelect: (file: File) => void;
  onClear?: () => void;
  onError?: (message: string) => void;
  accept?: string;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  title?: string;
  subtitle?: string;
  dropLabel?: string;
  className?: string;
  'data-testid'?: string;
}

export function FileDropzone({
  file = null,
  onFileSelect,
  onClear,
  onError,
  accept = DEFAULT_ACCEPT,
  disabled = false,
  loading = false,
  compact = false,
  title = 'Kéo thả hoặc nhấn chọn hóa đơn',
  subtitle = 'Hỗ trợ XML NĐ123 (khuyến nghị), PDF, JPG, PNG · tối đa 25MB',
  dropLabel = 'Thả tệp hóa đơn vào đây…',
  className,
  'data-testid': testId,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  const acceptFile = (candidate: File | undefined | null) => {
    if (!candidate) return;
    const lower = candidate.name.trim().toLowerCase();
    const dot = lower.lastIndexOf('.');
    const ext = dot >= 0 ? lower.slice(dot) : '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      onError?.('Chỉ hỗ trợ định dạng hóa đơn .xml, .pdf, .jpg hoặc .png.');
      return;
    }
    if (candidate.size <= 0 || candidate.size > MAX_FILE_BYTES) {
      onError?.('Dung lượng tệp phải lớn hơn 0 và không vượt quá 25MB.');
      return;
    }
    onFileSelect(candidate);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    acceptFile(picked);
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || loading) return;
    dragDepthRef.current += 1;
    setDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || loading) return;
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    if (disabled || loading) return;
    const dropped = e.dataTransfer.files?.[0];
    acceptFile(dropped);
  };

  const openPicker = () => {
    if (disabled || loading) return;
    inputRef.current?.click();
  };

  return (
    <div
      role="button"
      tabIndex={disabled || loading ? -1 : 0}
      aria-disabled={disabled || loading || undefined}
      data-testid={testId}
      data-dragging={dragging ? 'true' : 'false'}
      onClick={openPicker}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPicker();
        }
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        'group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-[border-color,background-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        compact ? 'gap-1.5 px-4 py-4' : 'gap-2 px-5 py-7',
        dragging
          ? 'scale-[1.005] border-primary bg-primary/10 shadow-[0_0_0_4px_rgba(12,107,120,0.12)]'
          : 'border-border bg-muted/25 hover:border-primary/55 hover:bg-primary/[0.04]',
        (disabled || loading) && 'pointer-events-none opacity-60',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled || loading}
        className="sr-only"
        onChange={handleChange}
        tabIndex={-1}
      />

      <span
        className={cn(
          'grid place-items-center rounded-xl border transition-colors',
          compact ? 'size-8' : 'size-10',
          dragging
            ? 'border-primary/40 bg-primary/15 text-primary'
            : 'border-border bg-card text-primary group-hover:border-primary/40',
        )}
      >
        <FileUp className={compact ? 'size-4' : 'size-5'} aria-hidden="true" />
      </span>

      <div className={cn('font-semibold text-foreground', compact ? 'text-[13px]' : 'text-[14px]')}>
        {dragging ? dropLabel : file ? file.name : title}
      </div>

      <div className={cn('text-muted-foreground', compact ? 'text-[11.5px]' : 'text-[12.5px]')}>
        {file
          ? `${(file.size / 1024).toFixed(1)} KB · ${loading ? 'Đang xử lý…' : 'Sẵn sàng'}`
          : subtitle}
      </div>

      {file && onClear && !loading && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onClear();
          }}
          aria-label="Xóa tệp đã chọn"
          className="absolute top-2.5 right-2.5 inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
