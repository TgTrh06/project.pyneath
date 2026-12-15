import { useCallback, useId, useMemo, useState } from 'react';
import type { PomodoroTelemetry, TaskCategory } from '@pyneath/contracts';
import { CalendarHeatmap, type HeatmapDatum, type HeatmapLevel } from '../../shared/components/heatmap/CalendarHeatmap';
import { cn } from '../../shared/lib/cn';
import {
  Card,
  SortableTableHead,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
  type SortDirection,
} from '../../shared/components/ui';

const PRIOR_MU_0 = 1.15;
const PRIOR_TAU_0 = 3.0;
const INTERRUPTION_ALPHA = 0.08;
const MAX_INTERRUPTION_FACTOR = 1.5;
const ENERGY_KAPPA_0 = 2.0;

const CATEGORIES: TaskCategory[] = ['coding', 'reading', 'writing', 'deep_work', 'admin'];
const CATEGORY_LABEL: Record<TaskCategory, string> = {
  coding: 'Coding',
  reading: 'Đọc TL',
  writing: 'Viết',
  deep_work: 'Deep',
  admin: 'Admin',
};

const DEFAULT_ENERGY: Record<number, number> = {
  6: 0.2,
  7: 0.5,
  8: 0.85,
  9: 0.85,
  10: 0.85,
  11: 0.85,
  12: 0.5,
  13: 0.5,
  14: 0.78,
  15: 0.78,
  16: 0.78,
  17: 0.65,
  18: 0.65,
  19: 0.7,
  20: 0.7,
  21: 0.7,
  22: 0.5,
  23: 0.2,
};

export interface CategoryAnalyticsRow {
  category: TaskCategory;
  label: string;
  samples: number;
  estimatedAvg: number;
  calibratedAvg: number;
  actualAvg: number;
  multiplier: number;
}

export interface EnergyPoint {
  hour: number;
  energy: number;
  samples: number;
}

export interface CalibrationAnalyticsSummary {
  rawMape: number | null;
  bayesMape: number | null;
  avgMultiplier: number;
  completionRate: number | null;
  peakHour: number;
  peakEnergy: number;
  categories: CategoryAnalyticsRow[];
  energyCurve: EnergyPoint[];
}

export function computeCalibrationSummary(telemetry: PomodoroTelemetry[]): CalibrationAnalyticsSummary {
  const ratios: Record<TaskCategory, number[]> = { coding: [], reading: [], writing: [], deep_work: [], admin: [] };
  const plannedMins: Record<TaskCategory, number[]> = { coding: [], reading: [], writing: [], deep_work: [], admin: [] };
  const actualMins: Record<TaskCategory, number[]> = { coding: [], reading: [], writing: [], deep_work: [], admin: [] };
  const interruptions: Record<TaskCategory, number[]> = { coding: [], reading: [], writing: [], deep_work: [], admin: [] };

  const hourlyScores: Record<number, number[]> = {};
  for (let h = 6; h <= 23; h++) hourlyScores[h] = [];

  let completedCount = 0;

  for (const row of telemetry) {
    if (row.completed) completedCount += 1;
    interruptions[row.category].push(row.interruptionCount);

    const hr = new Date(row.startedAt).getUTCHours();
    if (hourlyScores[hr]) {
      const score = row.completed ? Math.max(0.4, 1.0 - 0.15 * row.interruptionCount) : 0.2;
      hourlyScores[hr].push(score);
    }

    if (row.plannedMinutes >= 1 && (row.completed || row.actualFocusSeconds >= row.plannedMinutes * 60)) {
      const actualM = row.actualFocusSeconds / 60;
      const ratio = Math.min(3.5, Math.max(0.4, actualM / row.plannedMinutes));
      ratios[row.category].push(ratio);
      plannedMins[row.category].push(row.plannedMinutes);
      actualMins[row.category].push(actualM);
    }
  }

  const multByCat: Record<TaskCategory, number> = {
    coding: PRIOR_MU_0,
    reading: PRIOR_MU_0,
    writing: PRIOR_MU_0,
    deep_work: PRIOR_MU_0,
    admin: PRIOR_MU_0,
  };

  const categories: CategoryAnalyticsRow[] = CATEGORIES.map(cat => {
    const rList = ratios[cat];
    const nC = rList.length;
    const meanR = nC > 0 ? rList.reduce((s, v) => s + v, 0) / nC : PRIOR_MU_0;
    const muHat = (nC * meanR + PRIOR_TAU_0 * PRIOR_MU_0) / (nC + PRIOR_TAU_0);

    const ints = interruptions[cat];
    const meanInt = ints.length > 0 ? ints.reduce((s, v) => s + v, 0) / ints.length : 0;
    const phiInt = Math.min(MAX_INTERRUPTION_FACTOR, 1 + INTERRUPTION_ALPHA * meanInt);
    const effMult = Number((muHat * phiInt).toFixed(2));
    multByCat[cat] = effMult;

    const estAvg =
      plannedMins[cat].length > 0
        ? plannedMins[cat].reduce((s, v) => s + v, 0) / plannedMins[cat].length
        : 25;
    const actAvg =
      actualMins[cat].length > 0
        ? actualMins[cat].reduce((s, v) => s + v, 0) / actualMins[cat].length
        : Math.round(estAvg * effMult);

    return {
      category: cat,
      label: CATEGORY_LABEL[cat],
      samples: nC,
      estimatedAvg: Math.round(estAvg),
      calibratedAvg: Math.round(estAvg * effMult),
      actualAvg: Math.round(actAvg),
      multiplier: effMult,
    };
  });

  const rawErrors: number[] = [];
  const bayesErrors: number[] = [];
  for (const row of telemetry) {
    if (row.plannedMinutes >= 1 && (row.completed || row.actualFocusSeconds >= row.plannedMinutes * 60)) {
      const actualM = Math.max(1, row.actualFocusSeconds / 60);
      const predictedBayes = row.plannedMinutes * multByCat[row.category];
      rawErrors.push(Math.abs(actualM - row.plannedMinutes) / actualM);
      bayesErrors.push(Math.abs(actualM - predictedBayes) / actualM);
    }
  }

  const rawMape =
    rawErrors.length > 0 ? Number(((rawErrors.reduce((s, v) => s + v, 0) / rawErrors.length) * 100).toFixed(1)) : null;
  const bayesMape =
    bayesErrors.length > 0
      ? Number(((bayesErrors.reduce((s, v) => s + v, 0) / bayesErrors.length) * 100).toFixed(1))
      : null;

  const avgMultiplier = Number(
    (categories.reduce((s, c) => s + c.multiplier, 0) / categories.length).toFixed(2),
  );
  const completionRate =
    telemetry.length > 0 ? Math.round((completedCount / telemetry.length) * 100) : null;

  const energyCurve: EnergyPoint[] = [];
  let peakHour = 9;
  let peakEnergy = 0;

  for (let h = 6; h <= 23; h++) {
    const sc = hourlyScores[h];
    const mH = sc.length;
    const prior = DEFAULT_ENERGY[h] ?? 0.5;
    const meanS = mH > 0 ? sc.reduce((s, v) => s + v, 0) / mH : prior;
    const posterior = Number(
      Math.max(0.15, Math.min(1, (mH * meanS + ENERGY_KAPPA_0 * prior) / (mH + ENERGY_KAPPA_0))).toFixed(2),
    );
    energyCurve.push({ hour: h, energy: posterior, samples: mH });
    if (posterior > peakEnergy) {
      peakEnergy = posterior;
      peakHour = h;
    }
  }

  return {
    rawMape,
    bayesMape,
    avgMultiplier,
    completionRate,
    peakHour,
    peakEnergy,
    categories,
    energyCurve,
  };
}

type CatSortKey = 'label' | 'samples' | 'multiplier' | 'estimatedAvg' | 'calibratedAvg' | 'actualAvg';
type EnergySortKey = 'hour' | 'energy' | 'samples';

export function CalibrationCharts({ telemetry }: { telemetry: PomodoroTelemetry[] }) {
  const hatchId = useId();
  const [hoveredEnergy, setHoveredEnergy] = useState<EnergyPoint | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<CategoryAnalyticsRow | null>(null);

  const [catSortKey, setCatSortKey] = useState<CatSortKey>('samples');
  const [catSortDir, setCatSortDir] = useState<SortDirection>('desc');
  const [catViewMode, setCatViewMode] = useState<'chart' | 'table'>('chart');

  const [energySortKey, setEnergySortKey] = useState<EnergySortKey>('hour');
  const [energySortDir, setEnergySortDir] = useState<SortDirection>('asc');
  const [energyViewMode, setEnergyViewMode] = useState<'chart' | 'table'>('chart');

  const summary = useMemo(() => computeCalibrationSummary(telemetry), [telemetry]);
  const todayKey = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const focusHeatmapData = useMemo<HeatmapDatum[]>(() => {
    const byDate = new Map<string, { mins: number; sessions: number }>();
    for (const row of telemetry) {
      const date = row.startedAt.slice(0, 10);
      const prev = byDate.get(date) ?? { mins: 0, sessions: 0 };
      prev.mins += Math.round(row.actualFocusSeconds / 60);
      prev.sessions += 1;
      byDate.set(date, prev);
    }
    return Array.from(byDate.entries()).map(([date, stat]) => ({
      date,
      value: stat.mins,
      detail: `${stat.mins} phút tập trung · ${stat.sessions} phiên`,
    }));
  }, [telemetry]);

  const focusLevelForMinutes = useCallback((mins: number): HeatmapLevel => {
    if (mins <= 0) return 0;
    if (mins <= 25) return 1;
    if (mins <= 60) return 2;
    if (mins <= 110) return 3;
    return 4;
  }, []);

  const emptyFocusDetail = useCallback(() => 'Chưa có phiên tập trung', []);

  const toggleCatSort = (key: CatSortKey) => {
    if (catSortKey === key) setCatSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setCatSortKey(key);
      setCatSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const toggleEnergySort = (key: EnergySortKey) => {
    if (energySortKey === key) setEnergySortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setEnergySortKey(key);
      setEnergySortDir(key === 'hour' ? 'asc' : 'desc');
    }
  };

  const sortedCategories = useMemo(() => {
    const copy = [...summary.categories];
    copy.sort((a, b) => {
      const mul = catSortDir === 'asc' ? 1 : -1;
      if (catSortKey === 'label') return a.label.localeCompare(b.label) * mul;
      return (a[catSortKey] - b[catSortKey]) * mul;
    });
    return copy;
  }, [summary.categories, catSortDir, catSortKey]);

  const sortedEnergyCurve = useMemo(() => {
    const copy = [...summary.energyCurve];
    copy.sort((a, b) => (a[energySortKey] - b[energySortKey]) * (energySortDir === 'asc' ? 1 : -1));
    return copy;
  }, [summary.energyCurve, energySortDir, energySortKey]);

  const maxBarMinutes = Math.max(
    60,
    ...summary.categories.flatMap(c => [c.estimatedAvg, c.calibratedAvg, c.actualAvg]),
  );

  const ew = 460;
  const eh = 180;
  const epadL = 34;
  const epadR = 14;
  const epadT = 16;
  const epadB = 28;
  const plotW = ew - epadL - epadR;
  const plotH = eh - epadT - epadB;

  const energyCoords = summary.energyCurve.map((pt, idx) => {
    const x = epadL + (idx / Math.max(1, summary.energyCurve.length - 1)) * plotW;
    const y = epadT + (1 - pt.energy) * plotH;
    return { ...pt, x, y };
  });

  const linePath = energyCoords.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    energyCoords.length > 0
      ? `${linePath} L ${energyCoords[energyCoords.length - 1].x.toFixed(1)} ${(epadT + plotH).toFixed(1)} L ${energyCoords[0].x.toFixed(1)} ${(epadT + plotH).toFixed(1)} Z`
      : '';
  const thresholdY = epadT + (1 - 0.75) * plotH;

  return (
    <section className="grid gap-5" aria-labelledby="calibration-heading">
      <div>
        <h2 id="calibration-heading" className="m-0 text-sm font-semibold tracking-tight text-foreground">
          Ước lượng thực tế &amp; Nhịp tập trung theo giờ
        </h2>
        <p
          className="mt-0.5 mb-0 text-xs text-muted-foreground"
          title="Tự động điều chỉnh ước lượng dựa trên lịch sử tập trung và khung giờ tỉnh táo của bạn"
        >
          Tổng hợp từ {telemetry.length} phiên tập trung thực tế và khung giờ bạn tỉnh táo nhất.
        </p>
      </div>

      {/* Unified 4-Cell Vercel-Style KPI Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-border rounded-lg border border-border bg-background lg:grid-cols-4 lg:divide-y-0">
        <div className="grid gap-1 px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Độ lệch ước lượng ban đầu</span>
          <strong className="font-mono text-2xl font-semibold text-foreground tabular-nums">
            {summary.rawMape !== null ? `${summary.rawMape}%` : 'Chưa đủ mẫu'}
          </strong>
          <small className="text-[11px] text-muted-foreground">So với thời gian tự dự kiến</small>
        </div>
        <div className="grid gap-1 px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Độ lệch sau hiệu chỉnh</span>
          <strong className="font-mono text-2xl font-semibold text-primary tabular-nums">
            {summary.bayesMape !== null ? `${summary.bayesMape}%` : `Mức nền ${PRIOR_MU_0}×`}
          </strong>
          <small className="text-[11px] text-muted-foreground" title="Tỷ lệ chênh lệch trung bình giữa thời lượng dự kiến và thực tế">
            Hệ số điều chỉnh: {summary.avgMultiplier}×
          </small>
        </div>
        <div className="grid gap-1 px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Tỉ lệ hoàn thành phiên</span>
          <strong className="font-mono text-2xl font-semibold text-foreground tabular-nums">
            {summary.completionRate !== null ? `${summary.completionRate}%` : '—'}
          </strong>
          <small className="text-[11px] text-muted-foreground tabular-nums">{telemetry.length} phiên đã ghi nhận</small>
        </div>
        <div className="grid gap-1 px-4 py-3.5">
          <span className="text-xs font-medium text-muted-foreground">Khung giờ tập trung cao nhất</span>
          <strong className="font-mono text-2xl font-semibold text-foreground tabular-nums">
            {String(summary.peakHour).padStart(2, '0')}:00
          </strong>
          <small className="text-[11px] text-muted-foreground tabular-nums" title="Chỉ số năng lượng E(h)">
            Chỉ số E(h) = {summary.peakEnergy.toFixed(2)}
          </small>
        </div>
      </div>

      <Card className="p-4">
        <CalendarHeatmap
          title="Cường độ tập trung theo ngày"
          subtitle="Tổng số phút tập trung ghi nhận qua các phiên Pomodoro"
          todayKey={todayKey}
          data={focusHeatmapData}
          defaultWeeks={16}
          levelForValue={focusLevelForMinutes}
          emptyDetailForDate={emptyFocusDetail}
        />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="grid min-w-0 content-start gap-3 bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold text-foreground">Ước lượng thực tế theo nhóm việc (phút)</h3>
            <div className="inline-flex gap-0.5 rounded-md border border-border bg-muted/60 p-0.5">
              <button
                type="button"
                aria-pressed={catViewMode === 'chart'}
                onClick={() => setCatViewMode('chart')}
                className={cn(
                  'h-6 rounded-[4px] px-2 text-[11px] font-medium transition-colors cursor-pointer',
                  catViewMode === 'chart'
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Biểu đồ
              </button>
              <button
                type="button"
                aria-pressed={catViewMode === 'table'}
                onClick={() => setCatViewMode('table')}
                className={cn(
                  'h-6 rounded-[4px] px-2 text-[11px] font-medium transition-colors cursor-pointer',
                  catViewMode === 'table'
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Bảng số liệu<span className="sr-only"> — Xem bảng số liệu theo nhóm việc</span>
              </button>
            </div>
          </div>

          {catViewMode === 'chart' ? (
            <>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Chú giải biểu đồ cột">
                <span className="inline-flex items-center gap-1.5">
                  <i className="h-2.5 w-2.5 rounded-xs border border-input" style={{ background: 'var(--chart-3)' }} />
                  <span>Tự ước lượng</span>
                </span>
                <span className="inline-flex items-center gap-1.5" title="Mức gợi ý tự động thích ứng theo lịch sử của bạn">
                  <i className="h-2.5 w-2.5 rounded-xs border border-input" style={{ background: 'var(--chart-1)' }} />
                  <span>Gợi ý thích ứng</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="h-2.5 w-2.5 rounded-xs border border-input" style={{ background: 'var(--chart-2)' }} />
                  <span>Thực tế</span>
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  width="100%"
                  viewBox="0 0 460 210"
                  role="group"
                  aria-label="Biểu đồ cột so sánh thời lượng ước lượng, gợi ý thích ứng và thực tế"
                  onMouseLeave={() => setHoveredCategory(null)}
                >
                  <defs>
                    <pattern id={hatchId} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                      <rect width="6" height="6" fill="var(--chart-1)" />
                      <line x1="0" y1="0" x2="0" y2="6" stroke="var(--primary-foreground)" strokeOpacity="0.32" strokeWidth="2" />
                    </pattern>
                  </defs>
                  <line x1="28" y1="175" x2="446" y2="175" stroke="var(--border)" strokeWidth="1" />
                  {summary.categories.map((cat, idx) => {
                    const groupX = 40 + idx * 82;
                    const barW = 18;
                    const scale = 140 / maxBarMinutes;
                    const h1 = Math.max(4, cat.estimatedAvg * scale);
                    const h2 = Math.max(4, cat.calibratedAvg * scale);
                    const h3 = Math.max(4, cat.actualAvg * scale);
                    const isSelected = hoveredCategory?.category === cat.category;
                    return (
                      <g key={cat.category}>
                        {isSelected && (
                          <rect
                            x={groupX - 6}
                            y={20}
                            width={72}
                            height={180}
                            rx="6"
                            fill="var(--secondary)"
                            fillOpacity="0.7"
                            stroke="var(--input)"
                            strokeWidth="1"
                          />
                        )}
                        <rect x={groupX} y={175 - h1} width={barW} height={h1} rx="3" fill="var(--chart-3)" />
                        <text x={groupX + barW / 2} y={170 - h1} textAnchor="middle" fontSize="9" fill="var(--muted-foreground)">
                          {cat.estimatedAvg}
                        </text>

                        <rect x={groupX + 21} y={175 - h2} width={barW} height={h2} rx="3" fill={`url(#${hatchId})`} stroke="var(--chart-1)" strokeWidth="1" />
                        <text x={groupX + 21 + barW / 2} y={170 - h2} textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--foreground)">
                          {cat.calibratedAvg}
                        </text>

                        <rect x={groupX + 42} y={175 - h3} width={barW} height={h3} rx="3" fill="var(--chart-2)" />
                        <text x={groupX + 42 + barW / 2} y={170 - h3} textAnchor="middle" fontSize="9" fill="var(--foreground)">
                          {cat.actualAvg}
                        </text>

                        <text x={groupX + 30} y="194" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--foreground)">
                          {cat.label}
                        </text>

                        <rect
                          x={groupX - 6}
                          y={20}
                          width={72}
                          height={180}
                          rx="6"
                          fill="transparent"
                          tabIndex={0}
                          role="button"
                          aria-label={`${cat.label}: tự ước lượng ${cat.estimatedAvg} phút, gợi ý thích ứng ${cat.calibratedAvg} phút (${cat.multiplier} lần), thực tế ${cat.actualAvg} phút`}
                          style={{ cursor: 'pointer' }}
                          onMouseEnter={() => setHoveredCategory(cat)}
                          onFocus={() => setHoveredCategory(cat)}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div
                className="flex min-h-8 items-center rounded-md border border-border bg-muted/25 px-3 py-1.5 text-xs text-foreground tabular-nums"
                role="status"
                aria-live="polite"
              >
                {hoveredCategory
                  ? `${hoveredCategory.label}: Tự ước lượng ${hoveredCategory.estimatedAvg}p · Gợi ý ${hoveredCategory.calibratedAvg}p (${hoveredCategory.multiplier}×) · Thực tế ${hoveredCategory.actualAvg}p`
                  : 'Di chuột hoặc dùng phím Tab vào từng nhóm cột để so sánh chi tiết.'}
              </div>
            </>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead label="Nhóm việc" active={catSortKey === 'label'} direction={catSortDir} onSort={() => toggleCatSort('label')} />
                  <SortableTableHead label="Số mẫu" active={catSortKey === 'samples'} direction={catSortDir} onSort={() => toggleCatSort('samples')} align="right" />
                  <SortableTableHead label="Nhịp thực tế" active={catSortKey === 'multiplier'} direction={catSortDir} onSort={() => toggleCatSort('multiplier')} align="right" />
                  <SortableTableHead label="Ước lượng" active={catSortKey === 'estimatedAvg'} direction={catSortDir} onSort={() => toggleCatSort('estimatedAvg')} align="right" />
                  <SortableTableHead label="Hiệu chỉnh" active={catSortKey === 'calibratedAvg'} direction={catSortDir} onSort={() => toggleCatSort('calibratedAvg')} align="right" />
                  <SortableTableHead label="Thực tế" active={catSortKey === 'actualAvg'} direction={catSortDir} onSort={() => toggleCatSort('actualAvg')} align="right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedCategories.map(cat => (
                  <TableRow key={cat.category}>
                    <TableCell className="font-medium">{cat.label}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{cat.samples}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{cat.multiplier}×</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{cat.estimatedAvg}p</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-primary tabular-nums">{cat.calibratedAvg}p</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{cat.actualAvg}p</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        <Card className="grid min-w-0 content-start gap-3 bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold text-foreground">Nhịp tập trung theo giờ (06:00–23:00)</h3>
            <div className="inline-flex gap-0.5 rounded-md border border-border bg-muted/60 p-0.5">
              <button
                type="button"
                aria-pressed={energyViewMode === 'chart'}
                onClick={() => setEnergyViewMode('chart')}
                className={cn(
                  'h-6 rounded-[4px] px-2 text-[11px] font-medium transition-colors cursor-pointer',
                  energyViewMode === 'chart'
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Biểu đồ
              </button>
              <button
                type="button"
                aria-pressed={energyViewMode === 'table'}
                onClick={() => setEnergyViewMode('table')}
                className={cn(
                  'h-6 rounded-[4px] px-2 text-[11px] font-medium transition-colors cursor-pointer',
                  energyViewMode === 'table'
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Bảng số liệu<span className="sr-only"> — Xem bảng hồ sơ năng lượng theo giờ</span>
              </button>
            </div>
          </div>

          {energyViewMode === 'chart' ? (
            <>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Chú giải đường nhịp tập trung">
                <span className="inline-flex items-center gap-1.5" title="Đường cong năng lượng E(h)">
                  <i className="h-2.5 w-2.5 rounded-xs border border-input" style={{ background: 'var(--chart-energy)' }} />
                  <span>Mức độ tập trung (E(h))</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="h-2.5 w-2.5 rounded-xs border border-dashed border-chestnut" />
                  <span>Khung giờ vàng (&ge; 0.75)</span>
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <svg width="100%" viewBox={`0 0 ${ew} ${eh}`} role="group" aria-label="Biểu đồ đường năng lượng sinh học E(h) từ 6h đến 23h">
                  <line x1={epadL} y1={thresholdY} x2={ew - epadR} y2={thresholdY} stroke="var(--chestnut)" strokeDasharray="4 4" strokeWidth="1.2" />
                  <line x1={epadL} y1={epadT + plotH} x2={ew - epadR} y2={epadT + plotH} stroke="var(--border)" strokeWidth="1" />
                  <text x="4" y={thresholdY + 3} fontSize="9" fill="var(--chestnut)">0.75</text>
                  <text x="4" y={epadT + 8} fontSize="9" fill="var(--muted-foreground)">1.00</text>
                  <text x="4" y={epadT + plotH} fontSize="9" fill="var(--muted-foreground)">0.00</text>

                  {areaPath && <path d={areaPath} fill="var(--chart-energy)" fillOpacity="0.16" />}
                  {linePath && <path d={linePath} fill="none" stroke="var(--chart-energy)" strokeWidth="2.2" strokeLinecap="round" />}

                  {energyCoords.map(pt => (
                    <g key={pt.hour}>
                      {pt.hour % 3 === 0 && (
                        <text x={pt.x} y={eh - 8} textAnchor="middle" fontSize="10" fill="var(--muted-foreground)">
                          {String(pt.hour).padStart(2, '0')}h
                        </text>
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={hoveredEnergy?.hour === pt.hour ? 6 : 3.5}
                        fill="var(--background)"
                        stroke="var(--chart-energy)"
                        strokeWidth="2"
                        tabIndex={0}
                        role="button"
                        aria-label={`${String(pt.hour).padStart(2, '0')} giờ: năng lượng ${pt.energy.toFixed(2)}, ${pt.samples} phiên`}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredEnergy(pt)}
                        onFocus={() => setHoveredEnergy(pt)}
                      />
                    </g>
                  ))}
                </svg>
              </div>

              <div
                className="flex min-h-8 items-center rounded-md border border-border bg-muted/25 px-3 py-1.5 text-xs text-foreground tabular-nums"
                role="status"
                aria-live="polite"
              >
                {hoveredEnergy
                  ? `Khung ${String(hoveredEnergy.hour).padStart(2, '0')}:00 · Năng lượng E = ${hoveredEnergy.energy.toFixed(2)} (${hoveredEnergy.samples} phiên)`
                  : 'Di chuột hoặc dùng phím Tab vào các điểm để xem chi tiết E(h) từng giờ.'}
              </div>
            </>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead label="Khung giờ" active={energySortKey === 'hour'} direction={energySortDir} onSort={() => toggleEnergySort('hour')} />
                  <SortableTableHead label="Chỉ số E(h)" active={energySortKey === 'energy'} direction={energySortDir} onSort={() => toggleEnergySort('energy')} align="right" />
                  <SortableTableHead label="Số phiên quan sát" active={energySortKey === 'samples'} direction={energySortDir} onSort={() => toggleEnergySort('samples')} align="right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedEnergyCurve.map(pt => (
                  <TableRow key={pt.hour}>
                    <TableCell className="font-mono font-medium tabular-nums">{String(pt.hour).padStart(2, '0')}:00</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{pt.energy.toFixed(2)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{pt.samples}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </section>
  );
}
