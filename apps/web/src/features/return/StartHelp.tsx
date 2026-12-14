import { useId, useRef, useState } from 'react';
import { Button, Dialog } from '../../shared/components/ui';

const examples = ['Mở tài liệu cần đọc.', 'Viết một câu đầu tiên.', 'Đọc lại email cần trả lời.'];

export function StartHelp({ value, onChoose }: { value: string; onChoose: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const apply = (text: string) => {
    setPending(null);
    setOpen(false);
    onChoose(text);
  };

  return (
    <div className="mt-2">
      <Button
        ref={trigger}
        variant="link"
        size="sm"
        className="px-0"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        Chưa biết bắt đầu từ đâu?
      </Button>
      {open && (
        <section
          id={id}
          aria-label="Hướng dẫn bắt đầu"
          className="my-2 grid gap-2.5 rounded-xl border border-border bg-secondary/75 p-3.5 text-sm"
        >
          <ol className="m-0 grid list-decimal gap-1 pl-5 text-foreground">
            <li>Chọn một việc đang vướng.</li>
            <li>Thu nhỏ thành việc có thể bắt đầu trong vài phút.</li>
            <li>Viết hành động đầu tiên vào ô nhập.</li>
          </ol>
          <p className="m-0 text-xs text-muted-foreground">Ví dụ có sẵn — bạn có thể sửa lại cho phù hợp.</p>
          <ul className="m-0 grid gap-1.5 list-none p-0">
            {examples.map(text => (
              <li key={text} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{text}</span>
                <Button
                  variant="link"
                  size="sm"
                  aria-label={`Dùng ví dụ: ${text}`}
                  onClick={() => (value.trim() && value !== text ? setPending(text) : apply(text))}
                >
                  Dùng ví dụ này
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              Đóng hướng dẫn
            </Button>
          </div>
        </section>
      )}
      {pending !== null && (
        <Dialog title="Thay nội dung đang viết?" onClose={() => setPending(null)}>
          <p className="m-0 text-sm text-muted-foreground">Nội dung trong ô nhập sẽ được thay bằng ví dụ:</p>
          <p className="m-0 rounded-xl border border-border bg-card p-3 text-sm font-medium">{pending}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setPending(null)}>
              Giữ nội dung của tôi
            </Button>
            <Button onClick={() => apply(pending)}>Thay bằng ví dụ</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
