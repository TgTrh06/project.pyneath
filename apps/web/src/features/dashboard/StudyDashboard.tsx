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
  Sheet,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-sm font-semibold text-foreground">Tiến độ tự học &amp; Nhật ký phiên</h2>
          <p className="mt-0.5 mb-0 text-xs text-muted-foreground">
            Nhìn lại các chặng tập trung và ghi nhận bước học gần đây.
          </p>
        </div>
        <div
          className="inline-flex gap-0.5 rounded-md border border-border bg-muted/60 p-0.5"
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
                'inline-flex h-7 items-center rounded-[5px] px-3 text-xs font-medium transition-colors cursor-pointer',
                days === d
                  ? 'border border-border bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {d} ngày
            </button>
          ))}
        </div>
      </div>

      <ErrorMessage message={error} retry={() => setRetry(value => value + 1)} />
      {loading && (
        <p role="status" className="text-[13px] text-muted-foreground">
          Đang tải tiến độ…
        </p>
      )}

      {!loading && data && (
        <>
          {data.progress ? (
            <ProgressCharts progress={data.progress} timezone={data.timezone} />
          ) : (
            <p className="text-xs text-muted-foreground">
              Chưa tải được biểu đồ tiến trình. Bạn vẫn có thể xem các ghi nhận bên dưới.
            </p>
          )}

          {data.openSeed && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5" aria-labelledby="next-step-title">
              <div className="min-w-0 flex-1">
                <h3 id="next-step-title" className="m-0 text-xs font-medium text-muted-foreground">
                  Ghi chú bàn giao hiện tại
                </h3>
                <p className="mt-0.5 mb-0 truncate text-[13px] font-medium text-foreground">{data.openSeed.text}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={onContinue}>
                Đến điểm tiếp tục
              </Button>
            </Card>
          )}

          <div className="grid gap-2.5" aria-labelledby="recent-steps-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="recent-steps-title" className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Những bước gần đây
              </h3>
              <div className="flex gap-1.5">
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
            </div>

            {data.steps.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Bước học đã chọn</TableHead>
                    <TableHead>Kết quả</TableHead>
                    <TableHead>Ghi chú</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.steps.map(step => (
                    <TableRow key={step.sessionId}>
                      <TableCell className="font-medium text-foreground">{step.stepText}</TableCell>
                      <TableCell>
                        <Badge variant={step.stepStatus === 'completed' ? 'success' : 'secondary'} dot>
                          {labels[step.stepStatus]}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[280px] truncate text-xs text-muted-foreground">
                        {step.note || '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditing(step.sessionId);
                            setStepText(step.stepText);
                            setStepStatus(step.stepStatus);
                            setNote(step.note ?? '');
                          }}
                        >
                          Sửa ghi nhận
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="m-0 rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                Sau phiên đầu tiên, bạn có thể ghi lại điều đã làm và bước tiếp theo.
              </p>
            )}
          </div>

          {data.unrecordedSessions.length > 0 && (
            <div className="grid gap-2">
              <h3 className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Phiên chưa ghi nhận ({data.unrecordedSessions.length})
              </h3>
              <ul className="m-0 grid divide-y divide-border/60 rounded-lg border border-border list-none p-0">
                {data.unrecordedSessions.map(session => (
                  <li key={session.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-[13px]">
                    <span className="truncate font-medium text-foreground">{session.intention ?? 'Phiên tự học'}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {new Date(session.startedAt).toLocaleDateString('vi-VN', { timeZone: data.timezone })}
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => onSession(session.id)}>
                        Mở ghi nhận
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {/* Right Side-Drawer: Edit Study Step Reflection */}
      <Sheet
        open={Boolean(editing)}
        onClose={() => !saving && setEditing(null)}
        title="Cập nhật ghi nhận phiên học"
      >
        {editing && (
          <form
            className="grid gap-3.5"
            onSubmit={event => {
              event.preventDefault();
              setSaving(true);
              setError('');
              void recordStudyStep(editing, {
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
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" disabled={saving} onClick={() => setEditing(null)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={saving || !stepText.trim()}>
                {saving ? 'Đang lưu…' : 'Lưu ghi nhận'}
              </Button>
            </div>
          </form>
        )}
      </Sheet>
    </section>
  );
}
