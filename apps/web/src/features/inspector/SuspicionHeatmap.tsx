import type { WerewolfGodView } from '@pyneath/contracts';
import { Badge } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const ROLE_LABEL: Record<string, string> = {
  werewolf: 'Ma Sói',
  seer: 'Tiên Tri',
  guard: 'Bảo Vệ',
  witch: 'Phù Thủy',
  hunter: 'Thợ Săn',
  villager: 'Dân Làng',
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function cellToneClass(score: number): string {
  if (score >= 0.65) return 'bg-destructive/20 text-foreground';
  if (score >= 0.35) return 'bg-amber-500/20 text-foreground';
  return 'bg-primary/15 text-foreground';
}

export function SuspicionHeatmap({
  seats,
  matrices,
  snapshotLabel,
}: {
  seats: WerewolfGodView['seats'];
  matrices?: Record<string, Record<string, number>>;
  snapshotLabel?: string;
}) {
  const orderedSeats = [...seats].sort((a, b) => a.seatIndex - b.seatIndex);
  const aiObservers = orderedSeats.filter(s => s.isAi);

  return (
    <div
      className="grid gap-3 rounded-[2px] border border-border bg-card p-4"
      data-testid="suspicion-heatmap"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div>
          <h3 className="m-0 text-sm font-semibold text-foreground">
            Bản đồ Nhiệt Nghi ngờ (Bayesian ToM N×N)
          </h3>
          <p className="m-0 mt-0.5 text-[11px] text-muted-foreground">
            Hàng là Bot AI quan sát · Cột là mục tiêu bị đánh giá xác suất Ma Sói (0%–100%).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {snapshotLabel && (
            <Badge variant="outline" className="font-mono text-[10.5px]">
              {snapshotLabel}
            </Badge>
          )}
          <span className="inline-flex items-center gap-1 rounded-[2px] bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            Thấp &lt;35%
          </span>
          <span className="inline-flex items-center gap-1 rounded-[2px] bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            Trung bình 35–64%
          </span>
          <span className="inline-flex items-center gap-1 rounded-[2px] bg-destructive/20 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            Cao ≥65%
          </span>
        </div>
      </div>

      {aiObservers.length === 0 ? (
        <p className="m-0 text-xs text-muted-foreground">
          Bàn chơi không có Bot AI nào để hiển thị ma trận nghi ngờ.
        </p>
      ) : (
        <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30" tabIndex={0} aria-label="Bảng ma trận nghi ngờ">
          <table className="w-full border-collapse text-left text-xs" aria-label="Ma trận nghi ngờ giữa các Bot AI">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">
                  Bot quan sát \ Mục tiêu
                </th>
                {orderedSeats.map(target => (
                  <th
                    key={target.id}
                    scope="col"
                    className="px-2 py-2 text-center font-semibold whitespace-nowrap"
                  >
                    <div className="grid justify-items-center gap-0.5">
                      <span className="max-w-[96px] truncate text-foreground">{target.displayName}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        #{target.seatIndex + 1}
                        {target.secretRole ? ` · ${ROLE_LABEL[target.secretRole] ?? target.secretRole}` : ''}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {aiObservers.map(observer => {
                const rowMatrix = matrices?.[observer.id] ?? observer.suspicionMatrix ?? {};
                return (
                  <tr key={observer.id} data-testid={`heatmap-row-${observer.seatIndex}`}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">{observer.displayName}</span>
                        {observer.secretRole && (
                          <Badge
                            variant={observer.secretRole === 'werewolf' ? 'destructive' : 'secondary'}
                            className="text-[10px]"
                          >
                            {ROLE_LABEL[observer.secretRole] ?? observer.secretRole}
                          </Badge>
                        )}
                        {!observer.alive && (
                          <Badge variant="outline" className="text-[10px]" data-testid={`heatmap-dead-${observer.seatIndex}`}>
                            Đã ngã
                          </Badge>
                        )}
                      </div>
                    </th>
                    {orderedSeats.map(target => {
                      const isSelf = observer.id === target.id;
                      if (isSelf) {
                        return (
                          <td
                            key={target.id}
                            className="px-2 py-2 text-center font-mono text-[11px] bg-muted/40 text-muted-foreground"
                            aria-label={`${observer.displayName} tự đối chiếu: không áp dụng`}
                          >
                            —
                          </td>
                        );
                      }
                      const rawScore = rowMatrix[target.id];
                      const hasValue = typeof rawScore === 'number' && Number.isFinite(rawScore);
                      const score = hasValue ? clamp01(rawScore) : 0.5;
                      const pct = Math.round(score * 100);
                      return (
                        <td
                          key={target.id}
                          title={`${observer.displayName} → ${target.displayName}: ${pct}% nghi là Sói`}
                          aria-label={`${observer.displayName} nghi ngờ ${target.displayName}: ${pct}%`}
                          className={cn(
                            'px-2 py-2 text-center font-mono text-xs font-semibold tabular-nums border border-border/50',
                            cellToneClass(score),
                          )}
                        >
                          {pct}%
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
