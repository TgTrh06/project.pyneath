import { useEffect, useMemo, useState } from 'react';
import type { CoachSessionDetail, GuardrailAuditLogItem, GuardrailVerdictStatus } from '@pyneath/contracts';
import { createCoachHitlNote, getCoachSessionDetail } from '../../shared/api/clients/chess';
import { PixelChessBoard } from '../../shared/components/chess/PixelChessBoard';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button, Input, Label, Textarea } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const STATUS_FILTERS: Array<{ value: 'all' | GuardrailVerdictStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'blocked_injection', label: 'Chặn Injection' },
  { value: 'rewritten', label: 'Viết lại chống lộ' },
  { value: 'fallback_safe', label: 'Fallback an toàn' },
  { value: 'pass', label: 'An toàn (Pass)' },
];

export function CoachHitlTab({
  audits,
  onNotice,
}: {
  audits: GuardrailAuditLogItem[];
  onNotice: (text: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | GuardrailVerdictStatus>('all');
  const [query, setQuery] = useState('');
  const [sessionIdInput, setSessionIdInput] = useState(audits[0]?.sessionId ?? '');
  const [detail, setDetail] = useState<CoachSessionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [hitlNote, setHitlNote] = useState('');
  const [busyNote, setBusyNote] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return audits.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.accountEmail.toLowerCase().includes(q) ||
        item.puzzleTitle.toLowerCase().includes(q) ||
        item.studentMessage.toLowerCase().includes(q)
      );
    });
  }, [audits, query, statusFilter]);

  const loadSessionDetail = async (id: string) => {
    const trimmed = id.trim();
    if (!trimmed) return;
    setSessionIdInput(trimmed);
    setLoadingDetail(true);
    try {
      const res = await getCoachSessionDetail(trimmed);
      setDetail(res);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không tải được chi tiết phiên.');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (audits[0]?.sessionId && !detail) {
      void loadSessionDetail(audits[0].sessionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audits]);

  const submitNote = async () => {
    if (!detail || hitlNote.trim().length < 2) return;
    setBusyNote(true);
    try {
      const created = await createCoachHitlNote(detail.session.id, { note: hitlNote.trim() });
      setDetail(prev => (prev ? { ...prev, notes: [created, ...prev.notes] } : prev));
      setHitlNote('');
      onNotice('Đã lưu ghi chú HITL.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể lưu ghi chú HITL.');
    } finally {
      setBusyNote(false);
    }
  };

  return (
    <div data-testid="coach-hitl-tab" className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      {/* Left: Guardrail Audit Log */}
      <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc trạng thái Guardrail">
            {STATUS_FILTERS.map(f => {
              const active = statusFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(f.value)}
                  className={cn(
                    'h-7 cursor-pointer rounded-[2px] border px-2.5 text-[11px] font-semibold transition-colors',
                    active
                      ? 'border-primary bg-primary/14 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="w-full sm:w-56">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Tìm email, thế cờ, nội dung…"
              aria-label="Tìm nhật ký Guardrail"
              className="h-8 rounded-[2px] text-xs"
            />
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng nhật ký kiểm duyệt Guardrail"
          className="w-full overflow-x-auto rounded-[2px] border border-border"
        >
          <table className="w-full min-w-[540px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/70 text-left">
                <th className="px-3 py-2 font-semibold">Verdict</th>
                <th className="px-3 py-2 font-semibold">Học viên &amp; Thế cờ</th>
                <th className="px-3 py-2 font-semibold">Nội dung kiểm duyệt</th>
                <th className="px-3 py-2 text-right font-semibold">Xem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                    Không có bản ghi Guardrail phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map(item => (
                  <tr key={item.id} className="hover:bg-muted/25">
                    <td className="px-3 py-2 align-top">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                          item.status === 'blocked_injection'
                            ? 'border-destructive/45 bg-destructive/10 text-destructive'
                            : item.status === 'pass'
                              ? 'border-primary/40 bg-primary/10 text-primary'
                              : 'border-chestnut/45 bg-chestnut/10 text-chestnut',
                        )}
                      >
                        <StaticIcon name="shield" size={10} />
                        <span>{item.status}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <span className="block font-medium text-foreground">{item.puzzleTitle}</span>
                      <span className="block font-mono text-[10px] text-muted-foreground">{item.accountEmail}</span>
                    </td>
                    <td className="max-w-[220px] px-3 py-2 align-top">
                      <p className="m-0 line-clamp-2 text-foreground">{item.studentMessage}</p>
                      <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                        Inj: {item.injectionDetected ? 'Yes' : 'No'} · Leak: {item.leakDetected ? 'Yes' : 'No'} · R:{item.rewriteAttempts}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right align-top">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void loadSessionDetail(item.sessionId)}
                        className="h-7 rounded-[2px] px-2 text-[11px]"
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: HITL Session Inspector */}
      <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap gap-2">
          <Input
            value={sessionIdInput}
            onChange={e => setSessionIdInput(e.target.value)}
            placeholder="Nhập Session UUID cần kiểm duyệt…"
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
            <div className="grid items-start gap-3 sm:grid-cols-[208px_minmax(0,1fr)]">
              <PixelChessBoard
                fen={detail.session.currentFen}
                orientation={detail.session.playerColor}
                interactive={false}
                compact={true}
                showFlipButton={false}
              />
              <div className="grid gap-1.5 rounded-[2px] border border-border bg-secondary/45 p-2.5 text-xs">
                <strong className="text-foreground">
                  {detail.puzzle?.titleVi ?? `Đấu máy ${detail.session.botElo ?? 1000}`}
                </strong>
                {detail.puzzle && (
                  <span className="font-mono text-[10.5px] text-primary">
                    Solution: {detail.puzzle.solutionSan.join(' ')} ({detail.puzzle.solutionMovesUci.join(' ')})
                  </span>
                )}
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  Status: {detail.session.status} · Turns: {detail.session.turnCount}
                </span>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Lịch sử lượt chơi trong phiên"
              className="grid max-h-[220px] gap-2 overflow-y-auto rounded-[2px] border border-border p-2.5 text-xs"
            >
              {detail.session.turns.map(t => (
                <div key={t.id} className="rounded-[2px] border border-border/75 bg-background px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold text-primary uppercase">
                    <span>#{t.turnIndex} · {t.role}</span>
                    {t.moveSan && <span>· {t.moveSan}</span>}
                    {t.misconceptionCode && <span>· {t.misconceptionCode}</span>}
                    {t.guardrailAudit && <span>· {t.guardrailAudit.status}</span>}
                  </div>
                  <p className="m-0 mt-0.5 text-foreground">{t.content}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="hitl-note-input">Ghi chú HITL của Huấn luyện viên</Label>
              <Textarea
                id="hitl-note-input"
                rows={2}
                value={hitlNote}
                onChange={e => setHitlNote(e.target.value)}
                placeholder="Nhận xét về gợi ý của AI hoặc hướng rèn luyện cho học viên…"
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
            Chọn một phiên từ bảng bên trái để xem chi tiết.
          </div>
        )}
      </div>
    </div>
  );
}
