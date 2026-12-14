import { useEffect, useId, useRef, type ReactNode } from "react";
import { m } from "motion/react";

export type Duration = 5 | 10 | 25 | 50;

export function DurationPicker({ value, onChange }: { value: Duration; onChange: (value: Duration) => void }) {
  const groupId = useId();
  return (
    <fieldset className="duration-picker">
      <legend>Khoảng tập trung</legend>
      <div className="duration-picker-group">
        {([5, 10, 25, 50] as const).map(minutes => {
          const active = value === minutes;
          return (
            <button
              type="button"
              className={active ? "duration-picker__option is-active" : "duration-picker__option"}
              key={minutes}
              aria-pressed={active}
              onClick={() => onChange(minutes)}
            >
              {active && (
                <m.span
                  layoutId={`duration-pill-${groupId}`}
                  className="duration-picker__pill"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  aria-hidden="true"
                />
              )}
              <span>{minutes} phút</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
export function ErrorMessage({ message, retry }: { message: string; retry?: () => void }) {
  return message ? <div className="notice error-notice" role="alert">{message}{retry && <button className="text-action" onClick={retry}>Thử lại</button>}</div> : null;
}
export function Dialog({ title, children, onClose, kind }: { title: string; children: ReactNode; onClose: () => void; kind?: "menu" }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    const dialog = ref.current!;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => { dialog.close(); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);

  return (
    <dialog
      className={kind === "menu" ? "pyneath-dialog pyneath-dialog-menu" : "pyneath-dialog"}
      ref={ref}
      aria-labelledby={id}
      onCancel={event => { event.preventDefault(); onClose(); }}
    >
      <div className="dialog-heading">
        <h2 id={id}>{title}</h2>
        <button className="secondary" onClick={onClose} aria-label="Đóng">×</button>
      </div>
      {children}
    </dialog>
  );
}
