import { useEffect, useId, useState } from 'react';
import { getStudyDashboard, recordStudyStep } from '../../shared/api/clients/focus';
import type { StudyStepInput } from '@pyneath/contracts';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  ErrorMessage,
  Label,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ProgressCharts } from './ProgressCharts';

type Dashboard = Awaited<ReturnType<typeof getStudyDashboard>>;
const labels = {
  completed: 'Đã hoàn thành',
  partial: 'Đã làm một phần',
  not_started: 'Chưa thực hiện',
} as const;

export function StudyDashboard({
  onContinue,
  onSession,
}: {
  onContinue: () => void;
  onSession: (id: string) => void;
}) {
  const stepTextId = useId();
  const stepStatusId = useId();
  const stepNoteId = useId();

  const [offset, setOffset] = useState(0);
  const [days, setDays] = useState<7 | 30>(7);
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [stepText, setStepText] = useState('');
  const [stepStatus, setStepStatus] = useState<StudyStepInput['stepStatus']>('partial');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    void getStudyDashboard(offset, days)
      .then(value => {
        if (!cancelled) setData(value);
      })
      .catch(() => {
        if (!cancelled) setError('Chưa tải được tiến độ. Bạn có thể thử lại.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [offset, days, retry]);

  return (
    <section className="grid gap-5" aria-label="Tiến độ tự học">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-bold">Tiến độ tự học</h2>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Nhìn lại các chặng và những bước do bạn tự ghi nhận.
          </p>
        </div>
        <div
          className="inline-flex gap-1 rounded-xl border border-border bg-secondary p-1"
          role="group"
          aria-label="Khoảng thời gian"
        >
          {([7, 30] as const).map(d => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => {
                setOffset(0);
                setDays(d);
              }}
              className={cn(
                'min-h-8 min-w-20 rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                days === d ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {d} ngày
            </button>
          ))}
        </div>
      </div>

      <ErrorMessage message={error} retry={() => setRetry(value => value + 1)} />
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải tiến độ…
        </p>
      )}

      {!loading && data && (
        <>
          {data.progress ? (
            <ProgressCharts progress={data.progress} timezone={data.timezone} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Chưa tải được biểu đồ tiến trình. Bạn vẫn có thể xem các ghi nhận bên dưới.
            </p>
          )}

          <Card className="grid gap-3 p-5" aria-labelledby="recent-steps-title">
            <h3 id="recent-steps-title" className="m-0 text-base font-bold">
              Những bước gần đây
            </h3>
            {data.steps.length ? (
              <ul className="m-0 grid gap-3 list-none p-0">
                {data.steps.map(step => (
                  <li
                    key={step.sessionId}
                    className="grid gap-2 rounded-xl border border-border bg-background p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm font-semibold">{step.stepText}</strong>
                      <Badge variant={step.stepStatus === 'completed' ? 'success' : 'secondary'}>
                        {labels[step.stepStatus]}
                      </Badge>
                    </div>
                    {step.note && <p className="m-0 text-sm text-muted-foreground">{step.note}</p>}
                    {editing === step.sessionId ? (
                      <form
                        className="mt-1 grid gap-3"
                        onSubmit={event => {
                          event.preventDefault();
                          setSaving(true);
                          setError('');
                          void recordStudyStep(step.sessionId, {
                            stepText,
                            stepStatus,
                            note: note.trim() || null,
                          })
                            .then(() => {
                              setEditing(null);
                              setRetry(value => value + 1);
                            })
                            .catch(() => setError('Chưa lưu được ghi nhận. Nội dung bạn nhập vẫn ở đây.'))
                            .finally(() => setSaving(false));
                        }}
                      >
                        <div className="grid gap-1.5">
                          <Label htmlFor={stepTextId}>Bước học</Label>
                          <Textarea
                            id={stepTextId}
                            value={stepText}
                            maxLength={280}
                            required
                            onChange={event => setStepText(event.target.value)}
                          />
                        </div>
                        <div className="grid gap-1.5">
                          <Label htmlFor={stepStatusId}>Kết quả</Label>
                          <AppSelect
                            id={stepStatusId}
                            value={stepStatus}
                            onValueChange={val => setStepStatus(val as StudyStepInput['stepStatus'])}
                            options={Object.entries(labels).map(([value, label]) => ({ value, label }))}
                          />
                        </div>
                        <div className="grid gap-1.5">
                          <Label htmlFor={stepNoteId}>Ghi chú</Label>
                          <Textarea
                            id={stepNoteId}
                            value={note}
                            maxLength={500}
                            onChange={event => setNote(event.target.value)}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" size="sm" disabled={saving || !stepText.trim()}>
                            Lưu ghi nhận
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
                            Hủy
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <div>
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0"
                          onClick={() => {
                            setEditing(step.sessionId);
                            setStepText(step.stepText);
                            setStepStatus(step.stepStatus);
                            setNote(step.note ?? '');
                          }}
                        >
                          Sửa ghi nhận
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-sm text-muted-foreground">
                Sau phiên đầu tiên, bạn có thể ghi lại điều đã làm và bước tiếp theo.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {offset > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setOffset(Math.max(0, offset - 10))}>
                  Trước
                </Button>
              )}
              {data.hasMore && (
                <Button variant="secondary" size="sm" onClick={() => setOffset(offset + 10)}>
                  Xem thêm
                </Button>
              )}
            </div>
          </Card>

          <Card className="grid justify-items-start gap-2 p-5" aria-labelledby="next-step-title">
            <h3 id="next-step-title" className="m-0 text-base font-bold">
              Bước tiếp theo
            </h3>
            {data.openSeed ? (
              <>
                <p className="m-0 text-sm text-foreground">{data.openSeed.text}</p>
                <Button variant="link" size="sm" className="px-0" onClick={onContinue}>
                  Đến điểm tiếp tục
                </Button>
              </>
            ) : (
              <p className="m-0 text-sm text-muted-foreground">Chưa có điểm tiếp tục.</p>
            )}
          </Card>

          {data.unrecordedSessions.length > 0 && (
            <details className="rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer text-sm font-semibold">
                Phiên chưa ghi nhận ({data.unrecordedSessions.length})
              </summary>
              <ul className="mt-3 mb-0 grid gap-1.5 list-none p-0">
                {data.unrecordedSessions.map(session => (
                  <li key={session.id}>
                    <Button variant="link" size="sm" className="h-auto px-0 text-left" onClick={() => onSession(session.id)}>
                      {session.intention ?? 'Phiên tự học'} ·{' '}
                      {new Date(session.startedAt).toLocaleDateString('vi-VN', { timeZone: data.timezone })}
                    </Button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
