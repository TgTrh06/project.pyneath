import type { KgGraph, LearnerDashboard } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button } from '../../shared/components/ui';

export function ProgressTab({
  dashboard,
  graph,
  onPracticeSkill,
}: {
  dashboard: LearnerDashboard;
  graph: KgGraph | null;
  onPracticeSkill: (skillId: string) => void;
}) {
  const solvedSessions = dashboard.recentSessions.filter(s => s.status === 'solved').length;
  const totalChaptersCompleted = dashboard.chapterProgress.filter(
    ch => ch.totalCount > 0 && ch.masteredCount >= ch.totalCount,
  ).length;

  const reviewSkills = (graph?.nodes ?? [])
    .filter(n => n.pMastery < 0.7 || n.zpdStatus === 'needs_remediation')
    .sort((a, b) => a.pMastery - b.pMastery)
    .slice(0, 4);

  return (
    <div data-testid="learner-progress-tab" className="grid min-w-0 gap-4">
      {/* Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[2px] border border-border bg-card p-4">
          <span className="block text-xs text-muted-foreground">Chương đã hoàn thành</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-primary tabular-nums">
            {totalChaptersCompleted} / {dashboard.chapterProgress.length}
          </span>
        </div>

        <div className="rounded-[2px] border border-border bg-card p-4">
          <span className="block text-xs text-muted-foreground">Thế cờ / ván đã hoàn thành</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-foreground tabular-nums">
            {solvedSessions}
          </span>
        </div>

        <div className="rounded-[2px] border border-border bg-card p-4">
          <span className="block text-xs text-muted-foreground">Ước lượng Elo hiện tại</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-primary tabular-nums">
            {dashboard.profile.estimatedElo} Elo
          </span>
        </div>
      </div>

      {/* 4-Chapter Progress */}
      <div className="grid gap-3 rounded-[2px] border border-border bg-card p-4 sm:p-5">
        <h2 className="m-0 text-base font-semibold text-foreground">Tiến độ theo từng chương</h2>
        <div className="grid gap-3">
          {dashboard.chapterProgress.map(ch => {
            const pct = Math.round(ch.avgMastery * 100);
            return (
              <div key={ch.chapterNumber} className="grid gap-1.5 rounded-[2px] border border-border/80 bg-background/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <strong className="text-foreground">
                    Chương {ch.chapterNumber} · {ch.titleVi}
                  </strong>
                  <span className="font-mono text-muted-foreground">
                    {ch.masteredCount}/{ch.totalCount} kỹ năng vững · {pct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-[1px] bg-muted">
                  <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Areas to Review */}
      <div className="grid gap-3 rounded-[2px] border border-border bg-card p-4 sm:p-5">
        <div>
          <h2 className="m-0 text-base font-semibold text-foreground">Chủ đề nên ôn lại gần đây</h2>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            Tập trung vào những mảng chiến thuật này sẽ giúp sức cờ của bạn tăng đều nhất.
          </p>
        </div>

        {reviewSkills.length === 0 ? (
          <p className="m-0 text-xs text-muted-foreground">
            Bạn đang giữ phong độ rất tốt ở mọi kỹ năng đã mở!
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {reviewSkills.map(skill => (
              <div
                key={skill.id}
                className="flex items-center justify-between gap-3 rounded-[2px] border border-border/85 bg-background/85 p-3"
              >
                <div className="min-w-0">
                  <strong className="block truncate text-xs font-semibold text-foreground">{skill.titleVi}</strong>
                  <span className="block text-[11px] text-muted-foreground">
                    Độ thuần thục: {Math.round(skill.pMastery * 100)}%
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onPracticeSkill(skill.id)}
                  className="h-7 shrink-0 gap-1 rounded-[2px] px-2.5 text-[11px]"
                >
                  <StaticIcon name="play" size={11} />
                  <span>Ôn ngay</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
