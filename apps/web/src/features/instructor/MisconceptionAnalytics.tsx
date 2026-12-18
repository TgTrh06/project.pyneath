import type { MisconceptionStat } from '@pyneath/contracts';

export function MisconceptionAnalytics({ stats }: { stats: MisconceptionStat[] }) {
  const maxCount = Math.max(1, ...stats.map(s => s.count));

  if (stats.length === 0) {
    return (
      <div className="rounded-[2px] border border-border bg-card p-6 text-center text-xs text-muted-foreground">
        Chưa ghi nhận lỗi ngộ nhận Eedi nào trong lớp.
      </div>
    );
  }

  return (
    <div data-testid="misconception-analytics" className="grid min-w-0 gap-4 lg:grid-cols-2">
      {/* Lightweight SVG Bar Chart */}
      <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-4">
        <div>
          <h2 className="m-0 text-sm font-semibold text-foreground">Phân bố lỗi ngộ nhận Eedi</h2>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            Xếp hạng các lỗi tư duy toán học xuất hiện nhiều nhất trong các phiên Socratic.
          </p>
        </div>

        <svg
          viewBox={`0 0 420 ${Math.max(160, stats.slice(0, 8).length * 36 + 16)}`}
          className="w-full h-auto"
          role="img"
          aria-label="Biểu đồ cột ngang tần suất lỗi ngộ nhận Eedi"
        >
          {stats.slice(0, 8).map((item, idx) => {
            const y = 12 + idx * 36;
            const barW = Math.max(12, Math.round((item.count / maxCount) * 230));
            return (
              <g key={item.code}>
                <text x="4" y={y + 16} fontSize="11" fontWeight="700" fill="var(--foreground)">
                  {item.code}
                </text>
                <rect x="76" y={y + 4} width="234" height="18" rx="2" fill="var(--muted)" />
                <rect x="76" y={y + 4} width={barW} height="18" rx="2" fill="var(--primary)" opacity="0.88" />
                <text x="318" y={y + 17} fontSize="10.5" fontWeight="600" fill="var(--foreground)">
                  {item.count} ({Math.round(item.share * 100)}%)
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Breakdown Table */}
      <div className="grid min-w-0 content-start gap-3 rounded-[2px] border border-border bg-card p-4">
        <h2 className="m-0 text-sm font-semibold text-foreground">Bảng chi tiết chuẩn Eedi</h2>
        <div className="w-full overflow-x-auto rounded-[2px] border border-border">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/70 text-left">
                <th className="px-2.5 py-2 font-mono text-[10.5px] font-semibold">Mã</th>
                <th className="px-2.5 py-2 font-semibold">Mô tả ngộ nhận</th>
                <th className="px-2.5 py-2 text-right font-mono text-[10.5px] font-semibold">Lượt</th>
                <th className="px-2.5 py-2 text-right font-mono text-[10.5px] font-semibold">Tỉ lệ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/80">
              {stats.map(item => (
                <tr key={item.code} className="hover:bg-muted/30">
                  <td className="px-2.5 py-2 font-mono font-bold text-chestnut">{item.code}</td>
                  <td className="px-2.5 py-2">
                    <span className="block font-medium text-foreground">{item.titleVi}</span>
                    <span className="block text-[10.5px] text-muted-foreground">{item.domain}</span>
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums">{item.count}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{(item.share * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
