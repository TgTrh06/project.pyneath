import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { ErrorMessage } from '../../shared/components/ui';
import './pilot.css';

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
      setStatus(`Đã ghi nhận đánh giá Pilot (${evaluation.participantCode}): SUS ${evaluation.susScore}/100, NASA-TLX ${evaluation.tlxWorkloadScore}/100.`);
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
    <section className="pilot-eval-section" aria-label="Đánh giá thực nghiệm Pilot Tầng 3">
      <div className="pilot-eval-header">
        <div>
          <p className="eyebrow">THỰC NGHIỆM TẦNG 3 (PILOT STUDY)</p>
          <h2>Phiếu khảo sát SUS &amp; NASA-TLX + Chỉ số hành vi</h2>
        </div>
        <div className="pilot-eval-badges">
          <span className="pilot-score-pill">SUS dự kiến: {liveSus} / 100</span>
          <span className="pilot-score-pill">NASA-TLX: {liveTlx} / 100</span>
          {savedEval && <span className="pilot-score-pill">Mã ẩn danh: {savedEval.participantCode}</span>}
        </div>
      </div>

      {telemetry && (
        <div className="pilot-telemetry-grid" aria-label="Chỉ số hành vi tự động từ phiên làm việc">
          <div className="pilot-telemetry-stat">
            <span>Tỉ lệ chấp nhận lịch (Plan Accept)</span>
            <strong>{telemetry.planAcceptanceRatePct}%</strong>
          </div>
          <div className="pilot-telemetry-stat">
            <span>Tỉ lệ hoàn tác (Undo Rate)</span>
            <strong>{telemetry.undoRatePct}%</strong>
          </div>
          <div className="pilot-telemetry-stat">
            <span>Phiên Pomodoro hoàn thành</span>
            <strong>{telemetry.completedPomodoros}</strong>
          </div>
          <div className="pilot-telemetry-stat">
            <span>Gián đoạn TB / phiên</span>
            <strong>{telemetry.meanInterruptionCount}</strong>
          </div>
        </div>
      )}

      {status && (
        <p className="notice" role="status">
          {status}
        </p>
      )}
      <ErrorMessage message={error} />

      <form className="pilot-form" onSubmit={e => void handleSubmit(e)}>
        <div className="pilot-meta-row">
          <label className="pilot-field">
            Nhóm người dùng tham gia
            <select value={role} onChange={e => setRole(e.target.value as PilotRole)}>
              <option value="student">Sinh viên / Đồ án</option>
              <option value="developer">Lập trình viên / Kỹ sư</option>
              <option value="researcher">Nghiên cứu viên</option>
              <option value="other">Lao động tri thức khác</option>
            </select>
          </label>
          <label className="pilot-field">
            Thời gian lập kế hoạch tiết kiệm (phút/tuần)
            <input
              type="number"
              min={0}
              max={600}
              value={savedMinutes}
              onChange={e => setSavedMinutes(Number(e.target.value) || 0)}
            />
          </label>
        </div>

        <fieldset className="pilot-sus-grid">
          <legend>Thang đo khả dụng hệ thống SUS (1 = Rất không đồng ý, 5 = Rất đồng ý)</legend>
          {SUS_QUESTIONS.map((question, idx) => (
            <div key={question} className="pilot-sus-item">
              <label htmlFor={`sus-q-${idx}`}>{question}</label>
              <select
                id={`sus-q-${idx}`}
                value={susAnswers[idx]}
                onChange={e => {
                  const val = Number(e.target.value);
                  setSusAnswers(prev => prev.map((item, i) => (i === idx ? val : item)));
                }}
              >
                <option value={1}>1 — Rất không đồng ý</option>
                <option value={2}>2 — Không đồng ý</option>
                <option value={3}>3 — Trung lập</option>
                <option value={4}>4 — Đồng ý</option>
                <option value={5}>5 — Rất đồng ý</option>
              </select>
            </div>
          ))}
        </fieldset>

        <fieldset className="pilot-tlx-grid">
          <legend>Thang đo tải nhận thức Raw NASA-TLX (0 – 100)</legend>
          {TLX_FIELDS.map(field => (
            <div key={field.key} className="pilot-tlx-item">
              <label htmlFor={`tlx-${field.key}`}>
                <span>{field.label}</span>
                <strong>{nasaTlx[field.key]}</strong>
              </label>
              <input
                id={`tlx-${field.key}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={nasaTlx[field.key]}
                aria-label={field.label}
                onChange={e => {
                  const val = Number(e.target.value);
                  setNasaTlx(prev => ({ ...prev, [field.key]: val }));
                }}
              />
              <small className="field-hint">{field.hint}</small>
            </div>
          ))}
        </fieldset>

        <label className="pilot-field">
          Góp ý cải thiện trải nghiệm (tùy chọn, không đưa vào file export ẩn danh)
          <textarea
            rows={2}
            maxLength={500}
            value={feedbackNote}
            onChange={e => setFeedbackNote(e.target.value)}
            placeholder="Ví dụ: Trace trực quan, muốn giữ khung giờ tối linh hoạt hơn..."
          />
        </label>

        <div className="pilot-eval-actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Đang gửi…' : savedEval ? 'Cập nhật đánh giá Pilot' : 'Gửi đánh giá Pilot'}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void handleExport('json')}>
            Xuất JSON nghiên cứu
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void handleExport('csv')}>
            Xuất CSV nghiên cứu
          </button>
        </div>
      </form>
    </section>
  );
}
