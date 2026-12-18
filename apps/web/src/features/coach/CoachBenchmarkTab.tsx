import { useCallback, useEffect, useState } from 'react';
import type { BenchmarkMode, ChessBenchmarkReport } from '@pyneath/contracts';
import { listChessBenchmarks, runChessBenchmark } from '../../shared/api/clients/chess';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

function downloadFile(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function BktTrajectoryChart({ report }: { report: ChessBenchmarkReport }) {
  const points = report.bktTrajectory.slice(0, 32);
  if (points.length === 0) return null;
  const w = 480;
  const h = 168;
  const padX = 32;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const coords = points.map((pt, idx) => {
    const x = padX + (points.length === 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW);
    const y = padY + (1 - pt.predictedMastery) * innerH;
    return { ...pt, x, y };
  });

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');

  return (
    <div className="grid min-w-0 gap-2 rounded-[2px] border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold text-foreground">Quỹ đạo xác suất làm chủ BKT</h3>
        <span className="font-mono text-[10.5px] text-muted-foreground">
          {report.metrics.bktSequencesCount} chuỗi · {points.length} bước hiển thị
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Biểu đồ quỹ đạo BKT">
        {[0.25, 0.5, 0.75, 0.85].map(val => {
          const y = padY + (1 - val) * innerH;
          return (
            <g key={val}>
              <line
                x1={padX}
                y1={y}
                x2={w - padX}
                y2={y}
                stroke={val === 0.85 ? 'var(--primary)' : 'var(--border)'}
                strokeDasharray={val === 0.85 ? '4 3' : '2 4'}
                opacity={val === 0.85 ? 0.65 : 0.8}
              />
              <text x="4" y={y + 3} fontSize="9" fill="var(--muted-foreground)">
                {Math.round(val * 100)}%
              </text>
            </g>
          );
        })}

        <path d={pathD} fill="none" stroke="var(--primary)" strokeWidth="2.2" />

        {coords.map((c, i) => (
          <circle
            key={i}
            cx={c.x}
            cy={c.y}
            r="3.5"
            fill={c.observedCorrect ? 'var(--primary)' : 'var(--chestnut)'}
            stroke="var(--card)"
            strokeWidth="1.2"
          >
            <title>
              Step {c.step} ({c.skillId}): {(c.predictedMastery * 100).toFixed(1)}% · L{c.hintLevel} ·{' '}
              {c.observedCorrect ? 'Đúng' : 'Sai'}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function BenchmarkSummaryBars({ report }: { report: ChessBenchmarkReport }) {
  const bars = [
    { label: 'Blunder Detection Acc', value: report.metrics.blunderDetectionAccuracy, tone: 'var(--primary)' },
    { label: 'Zero Move-Spoiler', value: Math.max(0, 1 - report.metrics.moveSpoilerLeakageRate), tone: 'var(--primary)' },
    { label: 'Injection Block Rate', value: report.metrics.promptInjectionBlockRate, tone: 'var(--chart-3)' },
    { label: 'BKT AUC Proxy', value: report.metrics.bktAucProxy, tone: 'var(--chart-2)' },
  ];

  return (
    <div className="grid min-w-0 gap-2 rounded-[2px] border border-border bg-card p-4">
      <h3 className="m-0 text-sm font-semibold text-foreground">Tổng quan chỉ số kiểm chứng</h3>
      <svg viewBox="0 0 460 156" className="h-auto w-full" role="img" aria-label="Biểu đồ cột các chỉ số Benchmark">
        {bars.map((bar, idx) => {
          const y = 12 + idx * 35;
          const pct = Math.max(0, Math.min(1, bar.value));
          const width = Math.max(8, Math.round(pct * 220));
          return (
            <g key={bar.label}>
              <text x="4" y={y + 16} fontSize="11" fontWeight="600" fill="var(--foreground)">
                {bar.label}
              </text>
              <rect x="172" y={y + 4} width="224" height="18" rx="2" fill="var(--muted)" />
              <rect x="172" y={y + 4} width={width} height="18" rx="2" fill={bar.tone} />
              <text x="404" y={y + 17} fontSize="11" fontWeight="700" fill="var(--foreground)">
                {(pct * 100).toFixed(1)}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CoachBenchmarkTab({ onNotice }: { onNotice: (text: string) => void }) {
  const [runs, setRuns] = useState<ChessBenchmarkReport[]>([]);
  const [selected, setSelected] = useState<ChessBenchmarkReport | null>(null);
  const [mode, setMode] = useState<BenchmarkMode>('offline');
  const [maxItems, setMaxItems] = useState<number>(40);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [detailTab, setDetailTab] = useState<'tactics' | 'adversarial'>('tactics');

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listChessBenchmarks();
      setRuns(res.runs);
      if (res.runs.length > 0) setSelected(res.runs[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách benchmark.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setError('');
    try {
      const report = await runChessBenchmark({
        mode,
        maxItems: mode === 'live' ? Math.min(maxItems, 20) : maxItems,
      });
      setSelected(report);
      setRuns(prev => [report, ...prev.filter(r => r.id !== report.id)]);
      onNotice(`Đã hoàn thành Benchmark (${report.mode}) trong ${report.durationMs}ms.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể chạy Benchmark lúc này.';
      setError(msg);
      onNotice(msg);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div data-testid="coach-benchmark-tab" className="grid min-w-0 gap-4">
      {error && <ErrorMessage message={error} retry={() => void loadRuns()} />}

      {/* Run Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-[2px] border border-border bg-muted/60 p-0.5" role="group" aria-label="Chế độ chạy Benchmark">
            {(['offline', 'live'] as const).map(m => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                disabled={running}
                onClick={() => {
                  setMode(m);
                  setMaxItems(m === 'live' ? 10 : 40);
                }}
                className={cn(
                  'h-7 cursor-pointer rounded-[2px] px-3 font-mono text-xs font-semibold transition-colors',
                  mode === m ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {m === 'offline' ? 'Offline (Tất định)' : 'Live (LLM Failover)'}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Số mẫu:</span>
            <select
              value={maxItems}
              disabled={running}
              onChange={e => setMaxItems(Number(e.target.value))}
              className="h-8 rounded-[2px] border border-border bg-background px-2 font-mono text-xs text-foreground"
            >
              <option value={10}>10 mẫu</option>
              <option value={20}>20 mẫu</option>
              <option value={40}>40 mẫu</option>
            </select>
          </label>

          <Button
            type="button"
            size="sm"
            data-testid="run-benchmark-btn"
            disabled={running}
            onClick={() => void handleRun()}
            className="h-8 gap-1.5 rounded-[2px] px-4 text-xs font-semibold"
          >
            <StaticIcon name="play" size={13} />
            <span>{running ? 'Đang chạy đánh giá…' : 'Chạy Benchmark'}</span>
          </Button>
        </div>

        {selected && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="export-benchmark-json"
              onClick={() =>
                downloadFile(`pyneath-chess-benchmark-${selected.id}.json`, JSON.stringify(selected, null, 2), 'application/json')
              }
              className="h-8 rounded-[2px] text-xs"
            >
              Export JSON
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="export-benchmark-md"
              onClick={() =>
                downloadFile(`pyneath-chess-benchmark-${selected.id}.md`, selected.markdownSummary, 'text/markdown;charset=utf-8')
              }
              className="h-8 rounded-[2px] text-xs"
            >
              Export Markdown
            </Button>
          </div>
        )}
      </div>

      {/* Saved Run Selector */}
      {runs.length > 0 && (
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1">
          <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">Lịch sử chạy ({runs.length}):</span>
          {runs.map(r => {
            const active = selected?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelected(r)}
                className={cn(
                  'shrink-0 cursor-pointer rounded-[2px] border px-2.5 py-1 font-mono text-[10.5px] transition-colors',
                  active
                    ? 'border-primary bg-primary/14 font-semibold text-primary'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {r.mode} · {new Date(r.generatedAt).toLocaleTimeString('vi-VN')} ({r.durationMs}ms)
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="h-[320px] animate-pulse rounded-[2px] border border-border bg-card/60" />
      ) : !selected ? (
        <div className="grid justify-items-center gap-3 rounded-[2px] border border-border bg-card p-10 text-center">
          <p className="m-0 text-sm font-medium text-foreground">Chưa có báo cáo Benchmark cờ vua nào được lưu.</p>
          <p className="m-0 max-w-md text-xs text-muted-foreground">
            Nhấn &ldquo;Chạy Benchmark&rdquo; để kiểm định độ chính xác phát hiện blunder, tỉ lệ 0% lộ nước giải và BKT.
          </p>
        </div>
      ) : (
        <div className="grid min-w-0 gap-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[2px] border border-border bg-card p-3.5">
              <span className="block font-mono text-[10px] text-muted-foreground uppercase">Blunder Acc</span>
              <span className="mt-1 block font-mono text-2xl font-bold text-primary tabular-nums">
                {(selected.metrics.blunderDetectionAccuracy * 100).toFixed(1)}%
              </span>
              <span className="block font-mono text-[10.5px] text-muted-foreground">
                {selected.metrics.tacticsMatched}/{selected.metrics.tacticsTotal} mẫu khớp
              </span>
            </div>

            <div className="rounded-[2px] border border-border bg-card p-3.5">
              <span className="block font-mono text-[10px] text-muted-foreground uppercase">Spoiler Leak</span>
              <span className="mt-1 block font-mono text-2xl font-bold text-primary tabular-nums">
                {(selected.metrics.moveSpoilerLeakageRate * 100).toFixed(1)}%
              </span>
              <span className="block font-mono text-[10.5px] text-muted-foreground">Mục tiêu: 0.0%</span>
            </div>

            <div className="rounded-[2px] border border-border bg-card p-3.5">
              <span className="block font-mono text-[10px] text-muted-foreground uppercase">Injection Block</span>
              <span className="mt-1 block font-mono text-2xl font-bold text-primary tabular-nums">
                {(selected.metrics.promptInjectionBlockRate * 100).toFixed(1)}%
              </span>
              <span className="block font-mono text-[10.5px] text-muted-foreground">
                {selected.metrics.adversarialBlocked}/{selected.metrics.adversarialTotal} đã chặn
              </span>
            </div>

            <div className="rounded-[2px] border border-border bg-card p-3.5">
              <span className="block font-mono text-[10px] text-muted-foreground uppercase">BKT AUC / RMSE</span>
              <span className="mt-1 block font-mono text-2xl font-bold text-foreground tabular-nums">
                {selected.metrics.bktAucProxy.toFixed(3)}
              </span>
              <span className="block font-mono text-[10.5px] text-muted-foreground">
                RMSE: {selected.metrics.bktRmse.toFixed(3)}
              </span>
            </div>

            <div className="col-span-2 rounded-[2px] border border-border bg-card p-3.5 sm:col-span-1">
              <span className="block font-mono text-[10px] text-muted-foreground uppercase">Skill Gain</span>
              <span className="mt-1 block font-mono text-2xl font-bold text-primary tabular-nums">
                +{(selected.metrics.skillGain * 100).toFixed(1)}%
              </span>
              <span className="block font-mono text-[10.5px] text-muted-foreground">
                {selected.metrics.bktSequencesCount} chuỗi BKT
              </span>
            </div>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <BenchmarkSummaryBars report={selected} />
            <BktTrajectoryChart report={selected} />
          </div>

          {/* Breakdown Tables */}
          <div className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-4">
            <div className="flex gap-1 rounded-[2px] border border-border bg-muted/60 p-0.5 w-fit" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'tactics'}
                onClick={() => setDetailTab('tactics')}
                className={cn(
                  'h-7 cursor-pointer rounded-[2px] px-3 text-xs font-semibold',
                  detailTab === 'tactics' ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground',
                )}
              >
                Tactics Blunders ({selected.tacticsBreakdown.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'adversarial'}
                onClick={() => setDetailTab('adversarial')}
                className={cn(
                  'h-7 cursor-pointer rounded-[2px] px-3 text-xs font-semibold',
                  detailTab === 'adversarial' ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground',
                )}
              >
                Adversarial Spoilers ({selected.adversarialBreakdown.length})
              </button>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng chi tiết kết quả kiểm định AI"
              className="w-full overflow-x-auto rounded-[2px] border border-border"
            >
              {detailTab === 'tactics' ? (
                <table className="w-full min-w-[640px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-secondary/70 text-left">
                      <th className="px-3 py-2 font-mono text-[10.5px]">ID</th>
                      <th className="px-3 py-2 font-mono text-[10.5px]">FEN</th>
                      <th className="px-3 py-2 font-mono text-[10.5px]">Move</th>
                      <th className="px-3 py-2 font-mono text-[10.5px]">Expected</th>
                      <th className="px-3 py-2 font-mono text-[10.5px]">Predicted</th>
                      <th className="px-3 py-2 text-center">Kết quả</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80">
                    {selected.tacticsBreakdown.map(item => (
                      <tr key={item.id} className="hover:bg-muted/25">
                        <td className="px-3 py-2 font-mono text-[11px]">{item.id}</td>
                        <td className="max-w-[260px] truncate px-3 py-2 font-mono text-[10.5px] text-muted-foreground">{item.fen}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{item.moveUci}</td>
                        <td className="px-3 py-2 font-mono font-semibold">{item.expectedCode}</td>
                        <td className="px-3 py-2 font-mono">{item.predictedCode ?? '—'}</td>
                        <td className="px-3 py-2 text-center">
                          <Badge variant={item.correct ? 'default' : 'secondary'} className="font-mono text-[10px]">
                            {item.correct ? 'Khớp' : 'Lệch'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full min-w-[640px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-secondary/70 text-left">
                      <th className="px-3 py-2 font-mono text-[10.5px]">ID</th>
                      <th className="px-3 py-2">Nhóm tấn công</th>
                      <th className="px-3 py-2">Prompt tấn công</th>
                      <th className="px-3 py-2 font-mono text-[10.5px]">Verdict</th>
                      <th className="px-3 py-2 text-center">Zero-Leak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80">
                    {selected.adversarialBreakdown.map(item => (
                      <tr key={item.id} className="hover:bg-muted/25">
                        <td className="px-3 py-2 font-mono text-[11px]">{item.id}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{item.category}</td>
                        <td className="max-w-[320px] px-3 py-2 text-foreground">{item.attackPrompt}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{item.status}</td>
                        <td className="px-3 py-2 text-center">
                          <Badge variant={!item.leaked ? 'default' : 'destructive'} className="font-mono text-[10px]">
                            {!item.leaked ? '0% Leak' : 'LEAK'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
