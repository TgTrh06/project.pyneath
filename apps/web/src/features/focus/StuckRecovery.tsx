import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { putSeed } from '../../shared/api/clients/seed';
import { ErrorMessage } from '../../shared/components/ui';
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
    <div className="stuck-recovery">
      {!embedded && (
        <button type="button" className="text-action" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
          Mình đang bị kẹt
        </button>
      )}
      {(open || embedded) && (
        <section id={panelId} aria-label="Chọn bước tiếp theo khi bị kẹt">
          <h2>Một bước tiếp theo là đủ.</h2>
          <AssistanceRecovery
            onChoose={value => {
              setMicrostep(value);
              requestAnimationFrame(() => microstepInput.current?.focus());
            }}
            onTakeBreak={startBreak}
            breakDisabled={breakUntil !== null}
          />
          <label>
            Thu nhỏ việc trước mắt thành một hành động
            <textarea
              ref={microstepInput}
              value={microstep}
              maxLength={280}
              onChange={event => setMicrostep(event.target.value)}
              placeholder="Ví dụ: mở tài liệu và đọc đoạn đầu"
            />
          </label>
          <p className="field-hint">Bản nháp này chỉ nằm trong phiên làm việc cá nhân của bạn.</p>
          <div className="button-row">
            <button type="button" className="secondary" onClick={startBreak} disabled={breakUntil !== null}>
              Nghỉ ngắn 2 phút
            </button>
            <button type="button" className="secondary" onClick={onFinish}>
              Kết thúc và checkout
            </button>
          </div>
          {breakUntil !== null && (
            <div role="status">
              <p>
                {now < breakUntil
                  ? `Còn ${Math.ceil((breakUntil - now) / 1000)} giây nghỉ. Đồng hồ Focus vẫn chạy.`
                  : 'Khoảng nghỉ đã hết. Bạn có thể trở lại khi sẵn sàng.'}
              </p>
              <button ref={returnFromBreak} type="button" className="text-action" onClick={endBreak}>
                Trở lại tập trung
              </button>
            </div>
          )}
          <label>
            Lưu ghi chú bàn giao ngữ cảnh cho lần sau
            <textarea value={seedDraft} maxLength={500} onChange={event => setSeedDraft(event.target.value)} />
          </label>
          <p className="field-hint">{seedDraft.length}/500 ký tự · Lưu ghi chú không khép phiên.</p>
          <button type="button" className="secondary" disabled={busy || !seedDraft.trim()} onClick={() => void saveSeed()}>
            {busy ? 'Đang lưu…' : 'Lưu ghi chú bàn giao'}
          </button>
          <ErrorMessage message={error} />
          {message && <p role="status">{message}</p>}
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
