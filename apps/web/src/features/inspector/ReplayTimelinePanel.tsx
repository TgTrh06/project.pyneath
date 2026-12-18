import { useEffect, useState } from 'react';
import type { WerewolfAiPersona, WerewolfGodView, WerewolfPhase } from '@pyneath/contracts';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { SuspicionHeatmap } from './SuspicionHeatmap';

const ROLE_LABEL: Record<string, string> = {
  werewolf: 'Ma Sói',
  seer: 'Tiên Tri',
  guard: 'Bảo Vệ',
  witch: 'Phù Thủy',
  hunter: 'Thợ Săn',
  villager: 'Dân Làng',
};

const PERSONA_LABEL: Record<WerewolfAiPersona, string> = {
  analytical: 'Phân tích',
  aggressive: 'Quyết liệt',
  cautious: 'Thận trọng',
  deceptive: 'Lươn lẹo',
  empathic: 'Đồng cảm',
};

const PHASE_LABEL: Record<WerewolfPhase, string> = {
  lobby: 'Phòng chờ',
  night: 'Đêm',
  day_discussion: 'Thảo luận',
  day_vote: 'Bỏ phiếu',
  hunter_shot: 'Thợ săn',
  finished: 'Kết thúc',
};

export function ReplayTimelinePanel({
  godView,
  onJumpToGodMessage,
}: {
  godView: WerewolfGodView;
  onJumpToGodMessage?: (messageId: string) => void;
}) {
  const snapshots = godView.suspicionHistory ?? [];
  const [selectedIndex, setSelectedIndex] = useState<number>(() => Math.max(0, snapshots.length - 1));

  useEffect(() => {
    setSelectedIndex(Math.max(0, snapshots.length - 1));
  }, [snapshots.length, godView.roomId]);

  const activeIndex = snapshots.length > 0 ? Math.min(selectedIndex, snapshots.length - 1) : -1;
  const activeSnapshot = activeIndex >= 0 ? snapshots[activeIndex] : null;
  const snapshotLabel = activeSnapshot
    ? `Ngày ${activeSnapshot.dayNumber} · ${PHASE_LABEL[activeSnapshot.phase] ?? activeSnapshot.phase}`
    : 'Trạng thái hiện tại';

  const report = godView.detectiveReport;

  return (
    <div className="grid gap-5" data-testid="replay-timeline-panel">
      {/* Interactive Phase-by-Phase Scrubber */}
      <div className="grid gap-3 rounded-[2px] border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
          <div>
            <h3 className="m-0 text-sm font-semibold text-foreground">
              Dòng thời gian Suy luận (Replay Timeline)
            </h3>
            <p className="m-0 mt-0.5 text-[11px] text-muted-foreground">
              Tua từng pha Đêm / Thảo luận / Bỏ phiếu để quan sát biến động ma trận nghi ngờ của AI.
            </p>
          </div>
          {snapshots.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={activeIndex <= 0}
                onClick={() => setSelectedIndex(i => Math.max(0, i - 1))}
                data-testid="replay-prev-btn"
              >
                ← Trước
              </Button>
              <span className="px-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                {activeIndex + 1}/{snapshots.length}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={activeIndex >= snapshots.length - 1}
                onClick={() => setSelectedIndex(i => Math.min(snapshots.length - 1, i + 1))}
                data-testid="replay-next-btn"
              >
                Sau →
              </Button>
            </div>
          )}
        </div>

        {snapshots.length === 0 ? (
          <p className="m-0 text-xs text-muted-foreground">
            Chưa có ảnh chụp lịch sử nghi ngờ nào được ghi nhận (bảng bên dưới hiển thị ma trận hiện tại).
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn mốc pha Replay">
            {snapshots.map((snap, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={`${snap.dayNumber}:${snap.phase}:${idx}`}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`replay-step-${idx}`}
                  onClick={() => setSelectedIndex(idx)}
                  className={cn(
                    'cursor-pointer rounded-[2px] border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                    selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background/80 text-foreground hover:border-primary/60 hover:bg-primary/10',
                  )}
                >
                  N{snap.dayNumber} · {PHASE_LABEL[snap.phase] ?? snap.phase}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Synced Suspicion Heatmap */}
      <SuspicionHeatmap
        seats={godView.seats}
        matrices={activeSnapshot?.matrices}
        snapshotLabel={snapshotLabel}
      />

      {/* Post-game Detective Report */}
      <div className="grid gap-4 rounded-[2px] border border-border bg-card p-4" data-testid="detective-report">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
          <div>
            <h3 className="m-0 text-sm font-semibold text-foreground">
              Báo cáo Thám tử (Detective Report)
            </h3>
            <p className="m-0 mt-0.5 text-[11px] text-muted-foreground">
              Tổng kết bước ngoặt, MVP, độ chuẩn xác Brier Score và nghệ thuật đánh lạc hướng của Bầy Sói.
            </p>
          </div>
          {report && (
            <Badge variant="outline" className="font-mono text-xs">
              Brier tổng: {report.overallBrierScore.toFixed(3)}
            </Badge>
          )}
        </div>

        {!report ? (
          <p className="m-0 text-xs text-muted-foreground">
            Báo cáo Thám tử sẽ được tự động tổng kết sau khi ván đấu kết thúc.
          </p>
        ) : (
          <div className="grid gap-4">
            <p className="m-0 rounded-[2px] border border-primary/30 bg-primary/[0.04] px-3 py-2 text-xs leading-relaxed text-foreground">
              {report.summary}
            </p>

            {/* Turning Point + MVP */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid content-start gap-2 rounded-[2px] border border-border bg-background/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs font-semibold uppercase tracking-wide text-primary">
                    Bước ngoặt (Turning Point)
                  </strong>
                  {report.turningPoint && (
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      N{report.turningPoint.dayNumber} · {PHASE_LABEL[report.turningPoint.phase] ?? report.turningPoint.phase}
                    </Badge>
                  )}
                </div>
                {report.turningPoint ? (
                  <>
                    <p className="m-0 text-xs font-semibold text-foreground">{report.turningPoint.title}</p>
                    <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                      {report.turningPoint.description}
                    </p>
                    {report.turningPoint.citedMessageIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10.5px] text-muted-foreground">Trích dẫn:</span>
                        {report.turningPoint.citedMessageIds.map((msgId, idx) => (
                          <button
                            key={msgId}
                            type="button"
                            data-testid={`detective-cite-${msgId}`}
                            onClick={() => onJumpToGodMessage?.(msgId)}
                            className="cursor-pointer rounded-[2px] border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary hover:bg-primary/20"
                          >
                            #msg{idx + 1} · {msgId.slice(-6)}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="m-0 text-xs text-muted-foreground">Chưa ghi nhận bước ngoặt nổi bật.</p>
                )}
              </div>

              <div className="grid content-start gap-2 rounded-[2px] border border-border bg-background/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs font-semibold uppercase tracking-wide text-primary">
                    Nhân vật xuất sắc (MVP)
                  </strong>
                  {report.mvp && (
                    <Badge variant={report.mvp.role === 'werewolf' ? 'destructive' : 'secondary'} className="text-[10px]">
                      {ROLE_LABEL[report.mvp.role] ?? report.mvp.role}
                    </Badge>
                  )}
                </div>
                {report.mvp ? (
                  <>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-foreground">{report.mvp.displayName}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Điểm: {report.mvp.score.toFixed(2)}
                      </span>
                    </div>
                    <p className="m-0 text-xs leading-relaxed text-muted-foreground">{report.mvp.reason}</p>
                  </>
                ) : (
                  <p className="m-0 text-xs text-muted-foreground">Chưa có danh hiệu MVP cho ván này.</p>
                )}
              </div>
            </div>

            {/* Per-Bot Brier Score Calibration Table */}
            <div className="grid gap-2">
              <h4 className="m-0 text-xs font-semibold uppercase tracking-wide text-foreground">
                Độ chuẩn xác xác suất (Brier Score Calibration · càng thấp càng chuẩn)
              </h4>
              {report.calibration.length === 0 ? (
                <p className="m-0 text-xs text-muted-foreground">Không có Bot phe Dân nào để tính Brier Score.</p>
              ) : (
                <div className="overflow-x-auto rounded-[2px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30" tabIndex={0} aria-label="Bảng độ chuẩn xác Brier Score">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                        <th className="px-3 py-2 font-semibold">Bot AI</th>
                        <th className="px-3 py-2 font-semibold">Persona</th>
                        <th className="px-3 py-2 font-semibold">Chiến lược</th>
                        <th className="px-3 py-2 font-semibold">Vai trò</th>
                        <th className="px-3 py-2 font-semibold text-right">Brier Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {report.calibration.map(entry => (
                        <tr key={entry.seatId}>
                          <td className="px-3 py-2 font-semibold text-foreground">{entry.displayName}</td>
                          <td className="px-3 py-2">
                            {entry.aiPersona ? (
                              <Badge variant="secondary" className="text-[10px]">
                                {PERSONA_LABEL[entry.aiPersona] ?? entry.aiPersona}
                              </Badge>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                            {entry.aiStrategy ?? '—'}
                          </td>
                          <td className="px-3 py-2">{ROLE_LABEL[entry.role] ?? entry.role}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-foreground">
                            {entry.brierScore.toFixed(3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Wolf Bluffing Highlights */}
            {report.bluffingHighlights.length > 0 && (
              <div className="grid gap-2">
                <h4 className="m-0 text-xs font-semibold uppercase tracking-wide text-foreground">
                  Pha Đánh lạc hướng của Bầy Sói (Bluffing Highlights)
                </h4>
                <div className="grid gap-2">
                  {report.bluffingHighlights.map(item => (
                    <article
                      key={`${item.messageId}-${item.seatId}`}
                      className="grid gap-1.5 rounded-[2px] border border-border bg-background/75 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-foreground">{item.displayName}</strong>
                          <Badge variant="destructive" className="text-[10px]">
                            Ma Sói
                          </Badge>
                          {item.claimedRole && (
                            <Badge variant="outline" className="text-[10px]">
                              Giả danh: {ROLE_LABEL[item.claimedRole] ?? item.claimedRole}
                            </Badge>
                          )}
                          <span className="font-mono text-[10.5px] text-muted-foreground">Ngày {item.dayNumber}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJumpToGodMessage?.(item.messageId)}
                          className="inline-flex min-h-6 cursor-pointer items-center rounded-[2px] border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-primary hover:bg-primary/20"
                        >
                          #msg · {item.messageId.slice(-6)}
                        </button>
                      </div>
                      {item.privateThought && (
                        <p className="m-0 text-[11px] text-muted-foreground">
                          <strong className="text-foreground">Nội tâm:</strong> {item.privateThought}
                        </p>
                      )}
                      <p className="m-0 text-xs text-foreground">
                        <strong>Phát ngôn:</strong> &ldquo;{item.publicContent}&rdquo;
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* Key #msg Citations */}
            {report.keyCitations.length > 0 && (
              <div className="grid gap-2">
                <h4 className="m-0 text-xs font-semibold uppercase tracking-wide text-foreground">
                  Trích dẫn #msg then chốt
                </h4>
                <ul className="m-0 grid list-none gap-2 p-0">
                  {report.keyCitations.map(cite => (
                    <li
                      key={cite.messageId}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-[2px] border border-border bg-background/75 p-2.5 text-xs"
                    >
                      <div className="grid min-w-0 flex-1 gap-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-foreground">{cite.senderName}</strong>
                          {cite.role && (
                            <Badge variant={cite.role === 'werewolf' ? 'destructive' : 'secondary'} className="text-[10px]">
                              {ROLE_LABEL[cite.role] ?? cite.role}
                            </Badge>
                          )}
                          <span className="font-mono text-[10.5px] text-muted-foreground">Ngày {cite.dayNumber}</span>
                          <span className="text-[11px] text-primary">· {cite.reason}</span>
                        </div>
                        <p className="m-0 text-muted-foreground">&ldquo;{cite.snippet}&rdquo;</p>
                      </div>
                      <button
                        type="button"
                        data-testid={`key-cite-${cite.messageId}`}
                        onClick={() => onJumpToGodMessage?.(cite.messageId)}
                        className="inline-flex min-h-6 shrink-0 cursor-pointer items-center rounded-[2px] border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-primary hover:bg-primary/20"
                      >
                        #msg · {cite.messageId.slice(-6)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
