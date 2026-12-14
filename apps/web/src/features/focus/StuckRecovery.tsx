import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { putSeed } from '../../shared/api/clients/seed';
import { Badge, Button, ErrorMessage, Label, Textarea } from '../../shared/components/ui';
import { AssistanceCoach } from '../assistance/public-api';

type Props = {
  microstep: string;
  setMicrostep: Dispatch<SetStateAction<string>>;
  seedDraft: string;
  setSeedDraft: Dispatch<SetStateAction<string>>;
  breakUntil: number | null;
  setBreakUntil: Dispatch<SetStateAction<number | null>>;
  onFinish: () => void;
  embedded?: boolean;
};

export function StuckRecovery({
  microstep,
  setMicrostep,
  seedDraft,
  setSeedDraft,
  breakUntil,
  setBreakUntil,
  onFinish,
  embedded = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(Date.now);
  const panelId = useId();
  const microstepFieldId = useId();
  const seedFieldId = useId();
  const microstepInput = useRef<HTMLTextAreaElement>(null);
  const returnFromBreak = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (breakUntil === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [breakUntil]);

  const startBreak = () => {
    setError('');
    setMessage('');
    const startedAt = Date.now();
    setNow(startedAt);
    setBreakUntil(startedAt + 120000);
    requestAnimationFrame(() => returnFromBreak.current?.focus());
  };

  const endBreak = () => {
    setBreakUntil(null);
    setError('');
    setMessage('Bạn có thể tiếp tục bằng một bước nhỏ.');
  };

  const saveSeed = async () => {
    if (busy || !seedDraft.trim()) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await putSeed(seedDraft.trim());
      setSeedDraft('');
      setMessage('Đã lưu ghi chú bàn giao ngữ cảnh. Phiên vẫn đang chạy.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stuck-recovery grid gap-3">
      {!embedded && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-fit"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(value => !value)}
        >
          Mình đang bị kẹt
        </Button>
      )}
      {(open || embedded) && (
        <section id={panelId} aria-label="Chọn bước tiếp theo khi bị kẹt" className="grid gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold tracking-tight text-foreground">Một bước tiếp theo là đủ.</h3>
            <Badge variant="outline">Gỡ kẹt</Badge>
          </div>
          <AssistanceRecovery
            onChoose={value => {
              setMicrostep(value);
              requestAnimationFrame(() => microstepInput.current?.focus());
            }}
            onTakeBreak={startBreak}
            breakDisabled={breakUntil !== null}
          />
          <div className="grid gap-1.5">
            <Label htmlFor={microstepFieldId}>Thu nhỏ việc trước mắt thành một hành động</Label>
            <Textarea
              id={microstepFieldId}
              ref={microstepInput}
              rows={2}
              value={microstep}
              maxLength={280}
              onChange={event => setMicrostep(event.target.value)}
              placeholder="Ví dụ: mở tài liệu và đọc đoạn đầu"
            />
            <p className="text-xs text-muted-foreground">Bản nháp này chỉ nằm trong phiên làm việc cá nhân của bạn.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={startBreak} disabled={breakUntil !== null}>
              Nghỉ ngắn 2 phút
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onFinish}>
              Kết thúc và checkout
            </Button>
          </div>

          {breakUntil !== null && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
            >
              <p className="tabular-nums">
                {now < breakUntil
                  ? `Còn ${Math.ceil((breakUntil - now) / 1000)} giây nghỉ. Đồng hồ Focus vẫn chạy.`
                  : 'Khoảng nghỉ đã hết. Bạn có thể trở lại khi sẵn sàng.'}
              </p>
              <Button ref={returnFromBreak} type="button" variant="ghost" size="sm" onClick={endBreak}>
                Trở lại tập trung
              </Button>
            </div>
          )}

          <div className="grid gap-1.5 border-t border-border pt-3">
            <Label htmlFor={seedFieldId}>Lưu ghi chú bàn giao ngữ cảnh cho lần sau</Label>
            <Textarea
              id={seedFieldId}
              rows={3}
              value={seedDraft}
              maxLength={500}
              onChange={event => setSeedDraft(event.target.value)}
            />
            <p className="text-xs text-muted-foreground tabular-nums">
              {seedDraft.length}/500 ký tự · Lưu ghi chú không khép phiên.
            </p>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || !seedDraft.trim()}
                onClick={() => void saveSeed()}
              >
                {busy ? 'Đang lưu…' : 'Lưu ghi chú bàn giao'}
              </Button>
            </div>
          </div>

          <ErrorMessage message={error} />
          {message && (
            <p role="status" className="text-xs font-medium text-primary">
              {message}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function AssistanceRecovery({
  onChoose,
  onTakeBreak,
  breakDisabled,
}: {
  onChoose: (value: string) => void;
  onTakeBreak: () => void;
  breakDisabled: boolean;
}) {
  const [currentStep, setCurrentStep] = useState('');
  if (import.meta.env.VITE_ASSISTANCE_DEMO !== 'true') return null;
  return (
    <AssistanceCoach
      capability="stuck_recovery"
      value={currentStep}
      onValueChange={setCurrentStep}
      onChoose={onChoose}
      onTakeBreak={onTakeBreak}
      breakDisabled={breakDisabled}
    />
  );
}
