import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  computeRawTlxScore,
  computeSusScore,
  type AnonymizedPilotExportRow,
  type NasaTlxRaw,
  type PilotEvaluation,
  type PilotRole,
  type PilotTelemetrySummary,
} from '@pyneath/contracts';
import { exportPilotDataset, getPilotSummary, submitPilotEvaluation } from '../../shared/api/clients/pilot';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Input,
  Label,
  Textarea,
} from '../../shared/components/ui';

const SUS_QUESTIONS: readonly string[] = [
  '1. Tôi nghĩ rằng mình sẽ muốn sử dụng hệ thống Pyneath thường xuyên.',
  '2. Tôi thấy hệ thống này phức tạp một cách không cần thiết.',
  '3. Tôi thấy hệ thống này dễ sử dụng.',
  '4. Tôi nghĩ rằng mình sẽ cần sự hỗ trợ của nhân viên kỹ thuật để dùng được hệ thống này.',
  '5. Tôi thấy các chức năng (RAG DAG, Lịch CP-SAT, Pomodoro) được tích hợp tốt với nhau.',
  '6. Tôi thấy hệ thống này có quá nhiều điểm thiếu nhất quán.',
  '7. Tôi hình dung hầu hết mọi người sẽ học cách dùng hệ thống này rất nhanh.',
  '8. Tôi thấy hệ thống này rất cồng kềnh / khó thao tác.',
  '9. Tôi cảm thấy rất tự tin khi sử dụng hệ thống này.',
  '10. Tôi cần phải học rất nhiều thứ trước khi có thể làm việc trôi chảy với hệ thống.',
];

const PILOT_ROLE_OPTIONS = [
  { value: 'student', label: 'Sinh viên / Đồ án' },
  { value: 'developer', label: 'Lập trình viên / Kỹ sư' },
  { value: 'researcher', label: 'Nghiên cứu viên' },
  { value: 'other', label: 'Lao động tri thức khác' },
] as const;

const SUS_SCALE_OPTIONS = [
  { value: '1', label: '1 — Rất không đồng ý' },
  { value: '2', label: '2 — Không đồng ý' },
  { value: '3', label: '3 — Trung lập' },
  { value: '4', label: '4 — Đồng ý' },
  { value: '5', label: '5 — Rất đồng ý' },
] as const;

const TLX_FIELDS: ReadonlyArray<{ key: keyof NasaTlxRaw; label: string; hint: string }> = [
  { key: 'mentalDemand', label: 'Áp lực trí óc (Mental Demand)', hint: '0 = rất nhẹ, 100 = rất căng thẳng' },
  { key: 'physicalDemand', label: 'Áp lực thể chất (Physical Demand)', hint: '0 = rất nhẹ, 100 = rất mệt' },
  { key: 'temporalDemand', label: 'Áp lực thời gian (Temporal Demand)', hint: '0 = thư thả, 100 = rất gấp' },
  { key: 'performance', label: 'Gánh nặng đạt mục tiêu (Performance Load)', hint: '0 = rất hài lòng, 100 = thất bại hoàn toàn' },
  { key: 'effort', label: 'Nỗ lực phải bỏ ra (Effort)', hint: '0 = rất ít, 100 = cực nhiều' },
  { key: 'frustration', label: 'Mức độ ức chế / khó chịu (Frustration)', hint: '0 = thoải mái, 100 = rất bực bội' },
];

const DEFAULT_TLX: NasaTlxRaw = {
  mentalDemand: 30,
  physicalDemand: 10,
  temporalDemand: 25,
  performance: 20,
  effort: 30,
  frustration: 15,
};

const DEFAULT_SUS = [4, 2, 4, 2, 5, 2, 4, 2, 4, 2];

function rowsToCsv(rows: readonly AnonymizedPilotExportRow[]): string {
  const header = [
    'participantCode',
    'role',
    'susScore',
    'tlxWorkloadScore',
    'mentalDemand',
    'physicalDemand',
    'temporalDemand',
    'performance',
    'effort',
    'frustration',
    'perceivedTimeSavedMinutes',
    'planAcceptanceRatePct',
    'undoRatePct',
    'completedPomodoros',
    'meanInterruptionCount',
    'submittedAt',
  ];
  const lines = rows.map(row =>
    [
      row.participantCode,
      row.role,
      row.susScore,
      row.tlxWorkloadScore,
      row.nasaTlx.mentalDemand,
      row.nasaTlx.physicalDemand,
      row.nasaTlx.temporalDemand,
      row.nasaTlx.performance,
      row.nasaTlx.effort,
      row.nasaTlx.frustration,
      row.perceivedTimeSavedMinutes,
      row.telemetry.planAcceptanceRatePct,
      row.telemetry.undoRatePct,
      row.telemetry.completedPomodoros,
      row.telemetry.meanInterruptionCount,
      row.submittedAt,
    ].join(','),
  );
  return [header.join(','), ...lines].join('\n');
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PilotEvaluationSection() {
  const [telemetry, setTelemetry] = useState<PilotTelemetrySummary | null>(null);
  const [savedEval, setSavedEval] = useState<PilotEvaluation | null>(null);
  const [role, setRole] = useState<PilotRole>('student');
  const [susAnswers, setSusAnswers] = useState<number[]>(DEFAULT_SUS);
  const [nasaTlx, setNasaTlx] = useState<NasaTlxRaw>(DEFAULT_TLX);
  const [savedMinutes, setSavedMinutes] = useState<number>(35);
  const [feedbackNote, setFeedbackNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const roleId = useId();
  const savedMinutesId = useId();
  const feedbackId = useId();

  const loadSummary = useCallback(async () => {
    try {
      const res = await getPilotSummary();
      setTelemetry(res.telemetry);
      if (res.evaluation) {
        setSavedEval(res.evaluation);
        setRole(res.evaluation.role);
        setSusAnswers(res.evaluation.susAnswers);
        setNasaTlx(res.evaluation.nasaTlx);
        setSavedMinutes(res.evaluation.perceivedTimeSavedMinutes);
        setFeedbackNote(res.evaluation.feedbackNote ?? '');
      }
    } catch {
      // Optional section loads silently if offline
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const liveSus = useMemo(() => computeSusScore(susAnswers), [susAnswers]);
  const liveTlx = useMemo(() => computeRawTlxScore(nasaTlx), [nasaTlx]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const { evaluation } = await submitPilotEvaluation({
        role,
        susAnswers,
        nasaTlx,
        perceivedTimeSavedMinutes: Math.max(0, Math.min(600, Math.round(savedMinutes))),
        feedbackNote: feedbackNote.trim() ? feedbackNote.trim() : null,
      });
      setSavedEval(evaluation);
      setTelemetry(evaluation.telemetry);
      setStatus(
        `Đã ghi nhận đánh giá Pilot (${evaluation.participantCode}): SUS ${evaluation.susScore}/100, NASA-TLX ${evaluation.tlxWorkloadScore}/100.`,
      );
    } catch (err) {
      setError((err as Error).message || 'Không thể lưu phiếu đánh giá Pilot.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const payload = await exportPilotDataset();
      if (format === 'json') {
        triggerDownload('pyneath-pilot-evaluations.json', JSON.stringify(payload, null, 2), 'application/json');
      } else {
        triggerDownload('pyneath-pilot-evaluations.csv', rowsToCsv(payload.rows), 'text/csv;charset=utf-8');
      }
      setStatus(`Đã xuất ${payload.count} bản ghi nghiên cứu ẩn danh (.${format}).`);
    } catch (err) {
      setError((err as Error).message || 'Không thể xuất dữ liệu Pilot.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="pilot-eval-section" aria-label="Đánh giá thực nghiệm Pilot Tầng 3">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-1">
          <p className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            THỰC NGHIỆM TẦNG 3 (PILOT STUDY)
          </p>
          <CardTitle className="text-lg">Phiếu khảo sát SUS &amp; NASA-TLX + Chỉ số hành vi</CardTitle>
          <CardDescription>Đo lường khả dụng hệ thống và tải nhận thức theo phiên làm việc thực tế.</CardDescription>
        </div>
        <div className="pilot-eval-badges flex flex-wrap gap-2">
          <Badge variant="secondary" className="tabular-nums">
            SUS dự kiến: {liveSus} / 100
          </Badge>
          <Badge variant="outline" className="tabular-nums">
            NASA-TLX: {liveTlx} / 100
          </Badge>
          {savedEval && <Badge>Mã ẩn danh: {savedEval.participantCode}</Badge>}
        </div>
      </CardHeader>

      <CardContent className="grid gap-5">
        {telemetry && (
          <div
            className="pilot-telemetry-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            aria-label="Chỉ số hành vi tự động từ phiên làm việc"
          >
            <div className="pilot-telemetry-stat grid gap-1 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
              <span className="text-xs text-muted-foreground">Tỉ lệ chấp nhận lịch</span>
              <strong className="text-lg font-bold text-foreground tabular-nums">
                {telemetry.planAcceptanceRatePct}%
              </strong>
            </div>
            <div className="pilot-telemetry-stat grid gap-1 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
              <span className="text-xs text-muted-foreground">Tỉ lệ hoàn tác (Undo)</span>
              <strong className="text-lg font-bold text-foreground tabular-nums">{telemetry.undoRatePct}%</strong>
            </div>
            <div className="pilot-telemetry-stat grid gap-1 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
              <span className="text-xs text-muted-foreground">Pomodoro hoàn thành</span>
              <strong className="text-lg font-bold text-foreground tabular-nums">{telemetry.completedPomodoros}</strong>
            </div>
            <div className="pilot-telemetry-stat grid gap-1 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
              <span className="text-xs text-muted-foreground">Gián đoạn TB / phiên</span>
              <strong className="text-lg font-bold text-foreground tabular-nums">
                {telemetry.meanInterruptionCount}
              </strong>
            </div>
          </div>
        )}

        {status && (
          <p
            className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-medium text-foreground"
            role="status"
          >
            {status}
          </p>
        )}
        <ErrorMessage message={error} />

        <form className="pilot-form grid gap-5" onSubmit={e => void handleSubmit(e)}>
          <div className="pilot-meta-row grid gap-4 sm:grid-cols-2">
            <div className="pilot-field grid gap-1.5">
              <Label htmlFor={roleId}>Nhóm người dùng tham gia</Label>
              <AppSelect
                id={roleId}
                value={role}
                onValueChange={val => setRole(val as PilotRole)}
                options={[...PILOT_ROLE_OPTIONS]}
                ariaLabel="Nhóm người dùng tham gia"
              />
            </div>
            <div className="pilot-field grid gap-1.5">
              <Label htmlFor={savedMinutesId}>Thời gian lập kế hoạch tiết kiệm (phút/tuần)</Label>
              <Input
                id={savedMinutesId}
                type="number"
                min={0}
                max={600}
                value={savedMinutes}
                onChange={e => setSavedMinutes(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <fieldset className="pilot-sus-grid grid gap-3 rounded-xl border border-border bg-muted/15 p-4">
            <legend className="px-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Thang đo khả dụng hệ thống SUS (1 = Rất không đồng ý, 5 = Rất đồng ý)
            </legend>
            <div className="grid gap-3 md:grid-cols-2">
              {SUS_QUESTIONS.map((question, idx) => {
                const qId = `sus-q-${idx}`;
                return (
                  <div
                    key={question}
                    className="pilot-sus-item grid gap-1.5 rounded-lg border border-border/70 bg-background/70 p-3"
                  >
                    <Label htmlFor={qId} className="text-xs leading-relaxed font-medium text-foreground">
                      {question}
                    </Label>
                    <AppSelect
                      id={qId}
                      value={String(susAnswers[idx])}
                      onValueChange={val => {
                        const parsed = Number(val);
                        setSusAnswers(prev => prev.map((item, i) => (i === idx ? parsed : item)));
                      }}
                      options={[...SUS_SCALE_OPTIONS]}
                      ariaLabel={question}
                    />
                  </div>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="pilot-tlx-grid grid gap-3 rounded-xl border border-border bg-muted/15 p-4">
            <legend className="px-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Thang đo tải nhận thức Raw NASA-TLX (0 – 100)
            </legend>
            <div className="grid gap-3 md:grid-cols-2">
              {TLX_FIELDS.map(field => {
                const sliderId = `tlx-${field.key}`;
                return (
                  <div
                    key={field.key}
                    className="pilot-tlx-item grid gap-1.5 rounded-lg border border-border/70 bg-background/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor={sliderId} className="text-xs font-medium text-foreground">
                        {field.label}
                      </Label>
                      <Badge variant="outline" className="tabular-nums">
                        {nasaTlx[field.key]}
                      </Badge>
                    </div>
                    <input
                      id={sliderId}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={nasaTlx[field.key]}
                      aria-label={field.label}
                      className="h-2 w-full cursor-pointer accent-primary"
                      onChange={e => {
                        const val = Number(e.target.value);
                        setNasaTlx(prev => ({ ...prev, [field.key]: val }));
                      }}
                    />
                    <small className="text-[11px] text-muted-foreground">{field.hint}</small>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <div className="pilot-field grid gap-1.5">
            <Label htmlFor={feedbackId}>
              Góp ý cải thiện trải nghiệm (tùy chọn, không đưa vào file export ẩn danh)
            </Label>
            <Textarea
              id={feedbackId}
              rows={2}
              maxLength={500}
              value={feedbackNote}
              onChange={e => setFeedbackNote(e.target.value)}
              placeholder="Ví dụ: Trace trực quan, muốn giữ khung giờ tối linh hoạt hơn..."
            />
          </div>

          <div className="pilot-eval-actions flex flex-wrap gap-2.5">
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang gửi…' : savedEval ? 'Cập nhật đánh giá Pilot' : 'Gửi đánh giá Pilot'}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void handleExport('json')}>
              Xuất JSON nghiên cứu
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void handleExport('csv')}>
              Xuất CSV nghiên cứu
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
