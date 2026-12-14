import { useEffect, useRef } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import './power-shell.css';

const SHORTCUT_ITEMS = [
  { keys: 'Ctrl / Cmd + K', desc: 'Mở bảng lệnh nhanh (tìm tab, bảng màu, thao tác)' },
  { keys: 'G → 1 .. 6', desc: 'Chuyển nhanh 6 không gian làm việc chính' },
  { keys: 'F', desc: 'Quay lại phiên tập trung hoặc mở nhanh Hôm nay' },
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
      className="cmd-backdrop"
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
        className="cmd-dialog cmd-dialog--shortcuts"
        initial={{ opacity: 0, y: -8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="shortcuts-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <StaticIcon name="keyboard" size={18} />
            <h2 style={{ margin: 0, fontSize: '1.02rem' }}>Phím tắt điều hướng</h2>
          </div>
          <button ref={closeRef} type="button" className="cmd-close-btn" onClick={onClose} aria-label="Đóng bảng phím tắt">
            <StaticIcon name="x" size={16} />
          </button>
        </div>

        <ul className="shortcuts-list">
          {SHORTCUT_ITEMS.map(item => (
            <li key={item.keys}>
              <span>{item.desc}</span>
              <kbd className="cmd-kbd">{item.keys}</kbd>
            </li>
          ))}
        </ul>
      </m.div>
    </section>
  );
}
