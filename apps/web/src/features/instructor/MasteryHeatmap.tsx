import type { KgConceptNode, LearnerMasteryRow } from '@pyneath/contracts';
import { cn } from '../../shared/lib/cn';

function cellTone(prob: number): { bg: string; text: string } {
  if (prob >= 0.85) return { bg: 'bg-primary/22 border-primary/45', text: 'text-foreground font-bold' };
  if (prob >= 0.65) return { bg: 'bg-primary/10 border-primary/25', text: 'text-foreground font-semibold' };
  if (prob >= 0.35) return { bg: 'bg-secondary border-border', text: 'text-foreground' };
  return { bg: 'bg-chestnut/14 border-chestnut/35', text: 'text-chestnut font-semibold' };
}

export function MasteryHeatmap({
  concepts,
  learners,
}: {
  concepts: KgConceptNode[];
  learners: LearnerMasteryRow[];
}) {
  if (learners.length === 0) {
    return (
      <div className="rounded-[2px] border border-border bg-card p-6 text-center text-xs text-muted-foreground">
        Chưa có dữ liệu làm chủ của lớp học.
      </div>
    );
  }

  return (
    <div data-testid="instructor-heatmap" className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="m-0 text-sm font-semibold text-foreground">
            Ma trận làm chủ lớp học ({learners.length} sinh viên × {concepts.length} khái niệm)
          </h2>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            Cột tên sinh viên cố định khi cuộn ngang để đối chiếu dễ dàng trên mọi kích thước màn hình.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded-[2px] border border-primary/45 bg-primary/22 px-1.5 py-0.5 text-foreground">≥ 85% Làm chủ</span>
          <span className="rounded-[2px] border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-foreground">65–84%</span>
          <span className="rounded-[2px] border border-border bg-secondary px-1.5 py-0.5 text-foreground">35–64%</span>
          <span className="rounded-[2px] border border-chestnut/35 bg-chestnut/14 px-1.5 py-0.5 text-chestnut">&lt; 35% Cần củng cố</span>
        </div>
      </div>

      {/* Contained Horizontal Scroll Wrapper so page never overflows */}
      <div className="w-full min-w-0 overflow-x-auto rounded-[2px] border border-border">
        <table className="w-max min-w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/70">
              <th
                scope="col"
                className="sticky left-0 z-20 min-w-[168px] border-r border-border bg-secondary px-3 py-2 text-left font-semibold text-foreground"
              >
                Sinh viên
              </th>
              <th scope="col" className="px-2.5 py-2 text-center font-mono text-[10.5px] font-semibold text-foreground">
                TB
              </th>
              <th scope="col" className="px-2.5 py-2 text-center font-mono text-[10.5px] font-semibold text-foreground">
                Lỗi chính
              </th>
              {concepts.map(c => (
                <th
                  key={c.id}
                  scope="col"
                  title={`${c.code}: ${c.titleVi}`}
                  className="min-w-[66px] px-2 py-2 text-center font-mono text-[10px] font-semibold text-muted-foreground"
                >
                  <span className="block text-foreground">{c.code}</span>
                  <span className="block max-w-[64px] truncate text-[9px] font-normal">{c.titleVi}</span>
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
                  <span className="block truncate max-w-[156px] text-xs font-semibold">{learner.displayName}</span>
                  <span className="block truncate max-w-[156px] font-mono text-[10px] text-muted-foreground">
                    {learner.email}
                  </span>
                </th>
                <td className="px-2.5 py-2 text-center font-mono font-bold text-primary tabular-nums">
                  {Math.round(learner.avgMastery * 100)}%
                </td>
                <td className="px-2.5 py-2 text-center font-mono text-[10.5px] text-muted-foreground">
                  {learner.topMisconceptionCode ?? '—'}
                </td>
                {concepts.map(c => {
                  const p = learner.masteryByConcept[c.id] ?? c.bktParams.pL0;
                  const pct = Math.round(p * 100);
                  const tone = cellTone(p);
                  return (
                    <td key={c.id} className="p-1 text-center">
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
    </div>
  );
}
