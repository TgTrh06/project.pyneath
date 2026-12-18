import { useEffect, useState } from 'react';
import type {
  InstructorProblemView,
  InstructorSessionDetail,
  KgConceptNode,
  ProblemDifficulty,
} from '@pyneath/contracts';
import {
  createInstructorHitlNote,
  createInstructorProblem,
  deleteInstructorProblem,
  getInstructorSessionDetail,
  updateInstructorProblem,
} from '../../shared/api/clients/socratic';
import { MathText } from '../../shared/components/math/MathText';
import { Badge, Button, Dialog, Input, Label, Textarea } from '../../shared/components/ui';

export function ProblemCrudHitl({
  concepts,
  problems,
  initialSessionId,
  onProblemsChanged,
  onNotice,
}: {
  concepts: KgConceptNode[];
  problems: InstructorProblemView[];
  initialSessionId?: string | null;
  onProblemsChanged: () => Promise<void>;
  onNotice: (text: string) => void;
}) {
  const [editing, setEditing] = useState<InstructorProblemView | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyCrud, setBusyCrud] = useState(false);

  // Problem form fields
  const [conceptId, setConceptId] = useState(concepts[0]?.id ?? 'alg_linear_eq');
  const [difficulty, setDifficulty] = useState<ProblemDifficulty>('intermediate');
  const [titleVi, setTitleVi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [promptVi, setPromptVi] = useState('');
  const [promptEn, setPromptEn] = useState('');
  const [canonicalAnswer, setCanonicalAnswer] = useState('');
  const [solutionStepsText, setSolutionStepsText] = useState('');

  // HITL Transcript Review
  const [sessionIdInput, setSessionIdInput] = useState(initialSessionId ?? '');
  const [detail, setDetail] = useState<InstructorSessionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [hitlNote, setHitlNote] = useState('');
  const [busyNote, setBusyNote] = useState(false);

  const loadSessionDetail = async (id: string) => {
    const trimmed = id.trim();
    if (!trimmed) return;
    setLoadingDetail(true);
    try {
      const res = await getInstructorSessionDetail(trimmed);
      setDetail(res);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không tải được chi tiết phiên học.');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (initialSessionId) {
      setSessionIdInput(initialSessionId);
      void loadSessionDetail(initialSessionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId]);

  const openCreate = () => {
    setEditing(null);
    setConceptId(concepts[0]?.id ?? 'alg_linear_eq');
    setDifficulty('intermediate');
    setTitleVi('');
    setTitleEn('');
    setPromptVi('');
    setPromptEn('');
    setCanonicalAnswer('');
    setSolutionStepsText('');
    setCreating(true);
  };

  const openEdit = (prob: InstructorProblemView) => {
    setCreating(false);
    setEditing(prob);
    setConceptId(prob.conceptId);
    setDifficulty(prob.difficulty);
    setTitleVi(prob.titleVi);
    setTitleEn(prob.titleEn);
    setPromptVi(prob.promptVi);
    setPromptEn(prob.promptEn);
    setCanonicalAnswer(prob.canonicalAnswer);
    setSolutionStepsText(prob.solutionSteps.join('\n'));
  };

  const submitProblem = async () => {
    const steps = solutionStepsText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    if (!titleVi.trim() || !promptVi.trim() || !canonicalAnswer.trim() || steps.length === 0) {
      onNotice('Vui lòng điền đủ tiêu đề, đề bài, đáp án chuẩn và ít nhất 1 bước giải.');
      return;
    }
    setBusyCrud(true);
    try {
      const payload = {
        conceptId,
        difficulty,
        titleVi: titleVi.trim(),
        titleEn: titleEn.trim() || titleVi.trim(),
        promptVi: promptVi.trim(),
        promptEn: promptEn.trim() || promptVi.trim(),
        canonicalAnswer: canonicalAnswer.trim(),
        solutionSteps: steps,
      };
      if (editing) {
        await updateInstructorProblem(editing.id, payload);
        onNotice('Đã cập nhật bài toán.');
      } else {
        await createInstructorProblem(payload);
        onNotice('Đã tạo bài toán mới trong ngân hàng.');
      }
      setCreating(false);
      setEditing(null);
      await onProblemsChanged();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể lưu bài toán.');
    } finally {
      setBusyCrud(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyCrud(true);
    try {
      await deleteInstructorProblem(id);
      onNotice('Đã xóa bài toán.');
      await onProblemsChanged();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể xóa bài toán.');
    } finally {
      setBusyCrud(false);
    }
  };

  const submitNote = async () => {
    if (!detail || hitlNote.trim().length < 2) return;
    setBusyNote(true);
    try {
      const created = await createInstructorHitlNote(detail.session.id, { note: hitlNote.trim() });
      setDetail(prev => (prev ? { ...prev, notes: [created, ...prev.notes] } : prev));
      setHitlNote('');
      onNotice('Đã lưu ghi chú HITL cho phiên học.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể lưu ghi chú HITL.');
    } finally {
      setBusyNote(false);
    }
  };

  return (
    <div data-testid="problem-crud-hitl" className="grid min-w-0 gap-4 lg:grid-cols-2">
      {/* Left: Curriculum Problem CRUD */}
      <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="m-0 text-sm font-semibold text-foreground">
              Ngân hàng đề bài &amp; Đáp án chuẩn ({problems.length})
            </h2>
            <p className="m-0 mt-0.5 text-xs text-muted-foreground">
              Chỉ Giảng viên xem được <code className="font-mono">canonicalAnswer</code> và các bước giải.
            </p>
          </div>
          <Button type="button" size="sm" onClick={openCreate} className="h-8 rounded-[2px] text-xs font-semibold">
            + Thêm bài toán
          </Button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Danh sách bài toán theo nút đồ thị tri thức"
          className="grid max-h-[480px] gap-2 overflow-y-auto pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
        >
          {problems.map(prob => (
            <div key={prob.id} className="grid gap-1.5 rounded-[2px] border border-border/85 bg-background/85 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="font-mono text-[10px]">{prob.conceptId}</Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">{prob.difficulty}</Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={() => openEdit(prob)} className="h-6 rounded-[2px] px-2 text-[11px]">
                    Sửa
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busyCrud}
                    onClick={() => void handleDelete(prob.id)}
                    className="h-6 rounded-[2px] px-2 text-[11px]"
                  >
                    Xóa
                  </Button>
                </div>
              </div>
              <strong className="text-foreground">{prob.titleVi}</strong>
              <MathText text={prob.promptVi} className="text-xs text-muted-foreground" />
              <div className="rounded-[2px] bg-primary/8 px-2 py-1 font-mono text-[10.5px] text-primary">
                Canonical Answer: {prob.canonicalAnswer}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: HITL Transcript Review */}
      <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-4">
        <div>
          <h2 className="m-0 text-sm font-semibold text-foreground">Kiểm duyệt hội thoại HITL</h2>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            Nhập Session ID (hoặc bấm &ldquo;Xem phiên HITL&rdquo; ở tab Nhật ký Guardrail) để đọc transcript và thêm nhận xét sư phạm.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Input
            value={sessionIdInput}
            onChange={e => setSessionIdInput(e.target.value)}
            placeholder="Dán UUID phiên Socratic…"
            aria-label="Session ID cần kiểm duyệt HITL"
            className="h-8 flex-1 rounded-[2px] font-mono text-xs"
          />
          <Button
            type="button"
            size="sm"
            disabled={loadingDetail || !sessionIdInput.trim()}
            onClick={() => void loadSessionDetail(sessionIdInput)}
            className="h-8 rounded-[2px] text-xs"
          >
            {loadingDetail ? 'Đang tải…' : 'Mở phiên'}
          </Button>
        </div>

        {detail ? (
          <div className="grid gap-3">
            <div className="rounded-[2px] border border-border bg-secondary/45 p-2.5 text-xs">
              <strong className="block text-foreground">{detail.problem.titleVi}</strong>
              <span className="font-mono text-[10.5px] text-primary">
                Đáp án chuẩn: {detail.problem.canonicalAnswer} · Trạng thái: {detail.session.status}
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Nội dung hội thoại chi tiết HITL"
              className="grid max-h-[220px] gap-2 overflow-y-auto rounded-[2px] border border-border p-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
            >
              {detail.session.turns.map(t => (
                <div key={t.id} className="rounded-[2px] border border-border/75 bg-background px-2.5 py-2">
                  <span className="font-mono text-[10px] font-bold text-primary uppercase">
                    #{t.turnIndex} · {t.role} {t.misconceptionCode ? `· ${t.misconceptionCode}` : ''}
                  </span>
                  <MathText text={t.content} className="mt-0.5 text-xs text-foreground" />
                </div>
              ))}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="hitl-note-input">Thêm ghi chú HITL của Giảng viên</Label>
              <Textarea
                id="hitl-note-input"
                rows={2}
                value={hitlNote}
                onChange={e => setHitlNote(e.target.value)}
                placeholder="Nhận xét về chiến lược gợi ý Socratic hoặc lỗi của sinh viên…"
                className="rounded-[2px] text-xs"
              />
              <Button
                type="button"
                size="sm"
                disabled={busyNote || hitlNote.trim().length < 2}
                onClick={() => void submitNote()}
                className="h-8 w-fit rounded-[2px] text-xs"
              >
                {busyNote ? 'Đang lưu…' : 'Lưu ghi chú HITL'}
              </Button>
            </div>

            {detail.notes.length > 0 && (
              <div className="grid gap-1.5">
                <span className="font-mono text-[10px] font-semibold text-muted-foreground uppercase">
                  Ghi chú đã lưu ({detail.notes.length})
                </span>
                {detail.notes.map(n => (
                  <div key={n.id} className="rounded-[2px] border border-border bg-secondary/40 px-2.5 py-2 text-xs">
                    <span className="block font-mono text-[10px] text-muted-foreground">{n.instructorEmail}</span>
                    <p className="m-0 mt-0.5 text-foreground">{n.note}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-[2px] border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            Chưa chọn phiên nào để kiểm duyệt.
          </div>
        )}
      </div>

      {/* Create / Edit Problem Modal */}
      {(creating || editing) && (
        <Dialog
          title={editing ? 'Chỉnh sửa bài toán' : 'Thêm bài toán mới'}
          description="Cấu hình khái niệm KG, đề bài song ngữ và đáp án chuẩn server-side."
          onClose={() => {
            if (!busyCrud) {
              setCreating(false);
              setEditing(null);
            }
          }}
        >
          <div className="grid max-h-[70dvh] gap-2.5 overflow-y-auto pr-1 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Label htmlFor="crud-concept">Khái niệm KG</Label>
                <select
                  id="crud-concept"
                  value={conceptId}
                  onChange={e => setConceptId(e.target.value)}
                  className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs"
                >
                  {concepts.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.titleVi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="crud-diff">Độ khó</Label>
                <select
                  id="crud-diff"
                  value={difficulty}
                  onChange={e => setDifficulty(e.target.value as ProblemDifficulty)}
                  className="h-8 rounded-[2px] border border-border bg-background px-2 text-xs"
                >
                  <option value="foundational">foundational</option>
                  <option value="intermediate">intermediate</option>
                  <option value="advanced">advanced</option>
                </select>
              </div>
            </div>

            <div className="grid gap-1">
              <Label htmlFor="crud-title-vi">Tiêu đề (VI)</Label>
              <Input id="crud-title-vi" value={titleVi} onChange={e => setTitleVi(e.target.value)} className="h-8 text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="crud-title-en">Tiêu đề (EN)</Label>
              <Input id="crud-title-en" value={titleEn} onChange={e => setTitleEn(e.target.value)} className="h-8 text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="crud-prompt-vi">Đề bài (VI, hỗ trợ $...$)</Label>
              <Textarea id="crud-prompt-vi" rows={2} value={promptVi} onChange={e => setPromptVi(e.target.value)} className="text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="crud-prompt-en">Đề bài (EN)</Label>
              <Textarea id="crud-prompt-en" rows={2} value={promptEn} onChange={e => setPromptEn(e.target.value)} className="text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="crud-answer">Canonical Answer (ẩn với sinh viên)</Label>
              <Input id="crud-answer" value={canonicalAnswer} onChange={e => setCanonicalAnswer(e.target.value)} className="h-8 font-mono text-xs" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="crud-steps">Các bước giải chuẩn (mỗi dòng 1 bước)</Label>
              <Textarea id="crud-steps" rows={3} value={solutionStepsText} onChange={e => setSolutionStepsText(e.target.value)} className="text-xs" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyCrud}
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
              >
                Hủy
              </Button>
              <Button type="button" size="sm" disabled={busyCrud} onClick={() => void submitProblem()}>
                {busyCrud ? 'Đang lưu…' : 'Lưu bài toán'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
