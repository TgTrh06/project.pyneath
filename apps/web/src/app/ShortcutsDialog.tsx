import { useEffect, useRef } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import { Button } from '../shared/components/ui';

const SHORTCUT_ITEMS = [
  { keys: 'Ctrl / Cmd + K', desc: 'Mở bảng lệnh nhanh (tìm tab, bảng màu, thao tác)' },
  { keys: 'G → 1 .. 6', desc: 'Chuyển nhanh 6 không gian làm việc chính' },
  { keys: 'F', desc: 'Quay lại phiên tập trung hoặc mở nhanh Hôm nay' },
  { keys: 'M', desc: 'Mở nhanh khung trò chuyện Marten cạnh bên' },
  { keys: '[', desc: 'Thu gọn / mở rộng thanh bên (Icon Rail)' },
  { keys: '?', desc: 'Mở hoặc đóng bảng phím tắt này' },
  { keys: 'Esc', desc: 'Đóng hộp thoại hoặc bảng lệnh hiện tại' },
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Phím tắt bàn phím"
      className="fixed inset-0 z-[95] grid place-items-start justify-items-center bg-black/55 px-4 pb-6 pt-[min(11vh,110px)] backdrop-blur-xs"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <m.div
        className="flex w-[min(490px,100%)] flex-col overflow-hidden rounded-[2px] border border-border bg-popover text-popover-foreground shadow-2xl"
        initial={{ opacity: 0, y: -8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center justify-between border-b border-border px-4.5 py-3.5">
          <div className="flex items-center gap-2">
            <StaticIcon name="keyboard" size={18} />
            <h2 className="m-0 text-base font-bold">Phím tắt điều hướng</h2>
          </div>
          <Button
            ref={closeRef}
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={onClose}
            aria-label="Đóng bảng phím tắt"
          >
            <StaticIcon name="x" size={15} />
          </Button>
        </div>

        <ul className="m-0 grid gap-1.5 list-none px-4.5 py-3.5">
          {SHORTCUT_ITEMS.map(item => (
            <li
              key={item.keys}
              className="flex items-center justify-between gap-3.5 border-b border-border py-2 text-sm last:border-b-0"
            >
              <span className="text-foreground">{item.desc}</span>
              <kbd className="shrink-0 whitespace-nowrap rounded-[2px] border border-border bg-card px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </m.div>
    </section>
  );
}
