import type { CoachOverview } from '@pyneath/contracts';
import { cn } from '../../shared/lib/cn';

function cellTone(prob: number): { bg: string; text: string } {
  if (prob >= 0.85) return { bg: 'bg-primary/22 border-primary/45', text: 'text-foreground font-bold' };
  if (prob >= 0.65) return { bg: 'bg-primary/10 border-primary/25', text: 'text-foreground font-semibold' };
  if (prob >= 0.35) return { bg: 'bg-secondary border-border', text: 'text-foreground' };
  return { bg: 'bg-chestnut/14 border-chestnut/35', text: 'text-chestnut font-semibold' };
}

export function CoachOverviewTab({ overview }: { overview: CoachOverview }) {
  const { skills, learners, misconceptionStats } = overview;

  return (
    <div data-testid="coach-overview-tab" className="grid min-w-0 gap-4">
      {/* Mastery Heatmap across 16 chess skills */}
      <div className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="m-0 text-sm font-semibold text-foreground">
              Ma trận làm chủ 16 kỹ năng Cờ Vua ({learners.length} học viên × {skills.length} kỹ năng)
            </h2>
            <p className="m-0 mt-0.5 text-xs text-muted-foreground">
              Theo dõi mức độ thành thạo BKT và điểm hổng chiến thuật nổi bật của từng học viên.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <span className="rounded-[2px] border border-primary/45 bg-primary/22 px-1.5 py-0.5 text-foreground">≥ 85% Thành thạo</span>
            <span className="rounded-[2px] border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-foreground">65–84%</span>
            <span className="rounded-[2px] border border-border bg-secondary px-1.5 py-0.5 text-foreground">35–64%</span>
            <span className="rounded-[2px] border border-chestnut/35 bg-chestnut/14 px-1.5 py-0.5 text-chestnut">&lt; 35% Cần củng cố</span>
          </div>
        </div>

        {learners.length === 0 ? (
          <p className="m-0 py-6 text-center text-xs text-muted-foreground">Chưa có dữ liệu học viên.</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng độ thuần thục học viên theo 16 kỹ năng"
            className="w-full min-w-0 overflow-x-auto rounded-[2px] border border-border"
          >
            <table className="w-max min-w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/70">
                  <th
                    scope="col"
                    className="sticky left-0 z-20 min-w-[168px] border-r border-border bg-secondary px-3 py-2 text-left font-semibold text-foreground"
                  >
                    Học viên
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-center font-mono text-[10.5px] font-semibold text-foreground">
                    TB
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-center font-mono text-[10.5px] font-semibold text-foreground">
                    Đã giải
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-center font-mono text-[10.5px] font-semibold text-foreground">
                    Lỗi chính
                  </th>
                  {skills.map(sk => (
                    <th
                      key={sk.id}
                      scope="col"
                      title={`${sk.code}: ${sk.titleVi}`}
                      className="min-w-[68px] px-2 py-2 text-center font-mono text-[10px] font-semibold text-muted-foreground"
                    >
                      <span className="block text-foreground">{sk.code}</span>
                      <span className="block max-w-[64px] truncate text-[9px] font-normal">{sk.titleVi}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {learners.map(learner => (
                  <tr key={learner.accountId} className="hover:bg-muted/30">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-border bg-card px-3 py-2 text-left font-medium text-foreground"
                    >
                      <span className="block max-w-[156px] truncate text-xs font-semibold">{learner.displayName}</span>
                      <span className="block max-w-[156px] truncate font-mono text-[10px] text-muted-foreground">
                        {learner.email}
                      </span>
                    </th>
                    <td className="px-2.5 py-2 text-center font-mono font-bold text-primary tabular-nums">
                      {Math.round(learner.avgMastery * 100)}%
                    </td>
                    <td className="px-2.5 py-2 text-center font-mono tabular-nums">{learner.solvedCount}</td>
                    <td className="px-2.5 py-2 text-center font-mono text-[10.5px] text-muted-foreground">
                      {learner.topMisconceptionCode ?? '—'}
                    </td>
                    {skills.map(sk => {
                      const p = learner.masteryBySkill[sk.id] ?? sk.bktParams.pL0;
                      const pct = Math.round(p * 100);
                      const tone = cellTone(p);
                      return (
                        <td key={sk.id} className="p-1 text-center">
                          <div
                            className={cn(
                              'rounded-[2px] border px-1.5 py-1 font-mono text-[11px] tabular-nums',
                              tone.bg,
                              tone.text,
                            )}
                          >
                            {pct}%
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tactical Misconception Breakdown */}
      <div className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="m-0 text-sm font-semibold text-foreground">Thống kê sai lầm chiến thuật (CHESS-01..16)</h3>
            <p className="m-0 mt-0.5 text-xs text-muted-foreground">
              Tần suất các lỗi chiến thuật được phát hiện trên toàn lớp học.
            </p>
          </div>
        </div>

        {misconceptionStats.length === 0 ? (
          <p className="m-0 py-4 text-center text-xs text-muted-foreground">Chưa ghi nhận thống kê sai lầm.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {misconceptionStats.map(stat => (
              <div
                key={stat.code}
                className="grid gap-1 rounded-[2px] border border-border/80 bg-background/85 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-bold text-primary">{stat.code}</span>
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {stat.count} lượt ({Math.round(stat.share * 100)}%)
                  </span>
                </div>
                <strong className="text-foreground">{stat.titleVi}</strong>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[1px] bg-muted">
                  <div
                    className="h-full bg-chestnut"
                    style={{ width: `${Math.max(4, Math.min(100, Math.round(stat.share * 100)))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
