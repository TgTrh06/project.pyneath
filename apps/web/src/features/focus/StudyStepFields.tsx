import { useId } from 'react';
import type { StudyStepInput } from '@pyneath/contracts';
import { Button, Label, Textarea } from '../../shared/components/ui';

const STATUS_OPTIONS = [
  { value: '', label: 'Bỏ qua ghi nhận' },
  { value: 'completed', label: 'Đã hoàn thành' },
  { value: 'partial', label: 'Đã làm một phần' },
  { value: 'not_started', label: 'Chưa thực hiện' },
] as const;

export function StudyStepFields({
  step,
  setStep,
  status,
  setStatus,
  note,
  setNote,
}: {
  step: string;
  setStep: (value: string) => void;
  status: StudyStepInput['stepStatus'] | '';
  setStatus: (value: StudyStepInput['stepStatus'] | '') => void;
  note: string;
  setNote: (value: string) => void;
}) {
  const stepId = useId();
  const statusId = useId();
  const noteId = useId();

  return (
    <fieldset className="session-checkout-fields grid gap-3 rounded-xl border border-border bg-muted/20 p-4">
      <legend className="px-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Ghi nhận bước học (không bắt buộc)
      </legend>
      <div className="grid gap-1.5">
        <Label htmlFor={stepId}>Bước bạn đã chọn</Label>
        <Textarea
          id={stepId}
          rows={2}
          maxLength={280}
          value={step}
          onChange={event => setStep(event.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <span id={statusId} className="text-sm leading-none font-medium text-foreground">
          Kết quả
        </span>
        <div role="group" aria-labelledby={statusId} className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map(option => {
            const active = status === option.value;
            return (
              <Button
                key={option.value || 'skip'}
                type="button"
                variant={active ? 'default' : 'outline'}
                size="sm"
                aria-pressed={active}
                onClick={() => setStatus(option.value as StudyStepInput['stepStatus'] | '')}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
      </div>
      {status && (
        <div className="grid gap-1.5">
          <Label htmlFor={noteId}>Ghi chú riêng (không bắt buộc)</Label>
          <Textarea
            id={noteId}
            rows={2}
            maxLength={500}
            value={note}
            onChange={event => setNote(event.target.value)}
          />
        </div>
      )}
    </fieldset>
  );
}
