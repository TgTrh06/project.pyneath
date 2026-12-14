import { useCallback, useId, useMemo, useState } from 'react';
import type { PomodoroTelemetry, TaskCategory } from '@pyneath/contracts';
import { CalendarHeatmap, type HeatmapDatum, type HeatmapLevel } from '../../shared/components/heatmap/CalendarHeatmap';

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
  const ratios: Record<TaskCategory, number[]> = {
    coding: [],
    reading: [],
    writing: [],
    deep_work: [],
    admin: [],
  };
  const plannedMins: Record<TaskCategory, number[]> = {
    coding: [],
    reading: [],
    writing: [],
    deep_work: [],
    admin: [],
  };
  const actualMins: Record<TaskCategory, number[]> = {
    coding: [],
    reading: [],
    writing: [],
    deep_work: [],
    admin: [],
  };
  const interruptions: Record<TaskCategory, number[]> = {
    coding: [],
    reading: [],
    writing: [],
    deep_work: [],
    admin: [],
  };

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

  // Compute raw vs calibrated MAPE across uncensored rows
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

export function CalibrationCharts({ telemetry }: { telemetry: PomodoroTelemetry[] }) {
  const hatchId = useId();
  const [hoveredEnergy, setHoveredEnergy] = useState<EnergyPoint | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<CategoryAnalyticsRow | null>(null);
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

  const maxBarMinutes = Math.max(
    60,
    ...summary.categories.flatMap(c => [c.estimatedAvg, c.calibratedAvg, c.actualAvg]),
  );

  // Energy chart SVG geometry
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

  const linePath = energyCoords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    energyCoords.length > 0
      ? `${linePath} L ${energyCoords[energyCoords.length - 1].x.toFixed(1)} ${(epadT + plotH).toFixed(1)} L ${energyCoords[0].x.toFixed(1)} ${(epadT + plotH).toFixed(1)} Z`
      : '';
  const thresholdY = epadT + (1 - 0.75) * plotH;

  return (
    <section className="calibration-panel" aria-labelledby="calibration-heading">
      <div className="dashboard-panel-heading">
        <div>
          <h2 id="calibration-heading">Ước lượng thực tế &amp; Nhịp tập trung theo giờ</h2>
          <p className="field-hint" title="Hiệu chỉnh tự động bằng mô hình co rút Empirical Bayes & đường cong năng lượng sinh học E(h)">
            Tổng hợp từ {telemetry.length} phiên tập trung (hiệu chỉnh Empirical Bayes &amp; chỉ số năng lượng E(h)).
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <article className="kpi-card">
          <span>Độ lệch ước lượng ban đầu</span>
          <strong>{summary.rawMape !== null ? `${summary.rawMape}%` : 'Chưa đủ mẫu'}</strong>
          <small>So với thời gian bạn tự dự kiến</small>
        </article>
        <article className="kpi-card">
          <span>Độ lệch sau hiệu chỉnh</span>
          <strong>{summary.bayesMape !== null ? `${summary.bayesMape}%` : `Mức nền ${PRIOR_MU_0}×`}</strong>
          <small title="Hệ số co rút Empirical Bayes trung bình">Hệ số điều chỉnh: {summary.avgMultiplier}×</small>
        </article>
        <article className="kpi-card">
          <span>Tỉ lệ hoàn thành phiên</span>
          <strong>{summary.completionRate !== null ? `${summary.completionRate}%` : '—'}</strong>
          <small>{telemetry.length} phiên đã ghi nhận</small>
        </article>
        <article className="kpi-card">
          <span>Khung giờ tập trung cao nhất</span>
          <strong>{String(summary.peakHour).padStart(2, '0')}:00</strong>
          <small title="Chỉ số năng lượng E(h)">Chỉ số E(h) = {summary.peakEnergy.toFixed(2)}</small>
        </article>
      </div>

      <CalendarHeatmap
        title="Cường độ tập trung theo ngày"
        subtitle="Tổng số phút tập trung ghi nhận qua các phiên Pomodoro"
        todayKey={todayKey}
        data={focusHeatmapData}
        defaultWeeks={16}
        levelForValue={focusLevelForMinutes}
        emptyDetailForDate={emptyFocusDetail}
      />

      <div className="calibration-charts-grid">
        {/* Chart 1: Grouped Bar Chart */}
        <article className="chart-card">
          <h3>Ước lượng thực tế theo nhóm việc (phút)</h3>
          <div className="chart-legend" aria-label="Chú giải biểu đồ cột">
            <span className="chart-legend-item">
              <i className="chart-swatch" style={{ background: 'var(--chart-3)' }} />
              <span>Tự ước lượng</span>
            </span>
            <span className="chart-legend-item" title="Mức gợi ý sau hiệu chỉnh Empirical Bayes">
              <i className="chart-swatch" style={{ background: 'var(--chart-1)' }} />
              <span>Gợi ý thực tế (sọc chéo)</span>
            </span>
            <span className="chart-legend-item">
              <i className="chart-swatch" style={{ background: 'var(--chart-2)' }} />
              <span>Thời gian thực tế</span>
            </span>
          </div>

          <div className="chart-svg-wrap">
            <svg
              width="100%"
              viewBox="0 0 460 210"
              role="group"
              aria-label="Biểu đồ cột so sánh thời lượng ước lượng, hiệu chỉnh Bayes và thực tế"
              onMouseLeave={() => setHoveredCategory(null)}
            >
              <defs>
                <pattern id={hatchId} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                  <rect width="6" height="6" fill="var(--chart-1)" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="var(--on-accent)" strokeOpacity="0.32" strokeWidth="2" />
                </pattern>
              </defs>
              <line x1="28" y1="175" x2="446" y2="175" stroke="var(--line)" strokeWidth="1" />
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
                        rx="8"
                        fill="var(--wash)"
                        fillOpacity="0.7"
                        stroke="var(--control-line)"
                        strokeWidth="1"
                      />
                    )}
                    <rect x={groupX} y={175 - h1} width={barW} height={h1} rx="3" fill="var(--chart-3)" />
                    <text x={groupX + barW / 2} y={170 - h1} textAnchor="middle" fontSize="9" fill="var(--muted)">
                      {cat.estimatedAvg}
                    </text>

                    <rect x={groupX + 21} y={175 - h2} width={barW} height={h2} rx="3" fill={`url(#${hatchId})`} stroke="var(--chart-1)" strokeWidth="1" />
                    <text x={groupX + 21 + barW / 2} y={170 - h2} textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--ink)">
                      {cat.calibratedAvg}
                    </text>

                    <rect x={groupX + 42} y={175 - h3} width={barW} height={h3} rx="3" fill="var(--chart-2)" />
                    <text x={groupX + 42 + barW / 2} y={170 - h3} textAnchor="middle" fontSize="9" fill="var(--ink)">
                      {cat.actualAvg}
                    </text>

                    <text x={groupX + 30} y="194" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)">
                      {cat.label}
                    </text>

                    <rect
                      x={groupX - 6}
                      y={20}
                      width={72}
                      height={180}
                      rx="8"
                      fill="transparent"
                      tabIndex={0}
                      role="button"
                      aria-label={`${cat.label}: tự ước lượng ${cat.estimatedAvg} phút, gợi ý Bayes ${cat.calibratedAvg} phút (${cat.multiplier} lần), thực tế ${cat.actualAvg} phút`}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredCategory(cat)}
                      onFocus={() => setHoveredCategory(cat)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="chart-tooltip-bar" role="status" aria-live="polite">
            {hoveredCategory
              ? `${hoveredCategory.label}: Tự ước lượng ${hoveredCategory.estimatedAvg}p · Bayes ${hoveredCategory.calibratedAvg}p (${hoveredCategory.multiplier}×) · Thực tế ${hoveredCategory.actualAvg}p`
              : 'Di chuột hoặc dùng phím Tab vào từng nhóm cột để so sánh chi tiết.'}
          </div>

          <details className="progress-data">
            <summary>Xem bảng số liệu theo nhóm việc</summary>
            <div className="progress-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Nhóm việc</th>
                    <th>Số mẫu</th>
                    <th>Hệ số Bayes</th>
                    <th>Ước lượng</th>
                    <th>Hiệu chỉnh</th>
                    <th>Thực tế</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.categories.map(cat => (
                    <tr key={cat.category}>
                      <td>{cat.label}</td>
                      <td>{cat.samples}</td>
                      <td>{cat.multiplier}×</td>
                      <td>{cat.estimatedAvg}p</td>
                      <td>{cat.calibratedAvg}p</td>
                      <td>{cat.actualAvg}p</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </article>

        {/* Chart 2: Circadian Energy Line + Area Chart */}
        <article className="chart-card">
          <h3>Nhịp tập trung theo giờ (06:00–23:00)</h3>
          <div className="chart-legend" aria-label="Chú giải đường nhịp tập trung">
            <span className="chart-legend-item" title="Đường cong năng lượng E(h)">
              <i className="chart-swatch" style={{ background: 'var(--chart-energy)' }} />
              <span>Mức độ tập trung (E(h))</span>
            </span>
            <span className="chart-legend-item">
              <i className="chart-swatch" style={{ background: 'transparent', borderStyle: 'dashed' }} />
              <span>Khung giờ vàng (&ge; 0.75)</span>
            </span>
          </div>

          <div className="chart-svg-wrap">
            <svg width="100%" viewBox={`0 0 ${ew} ${eh}`} role="group" aria-label="Biểu đồ đường năng lượng sinh học E(h) từ 6h đến 23h">
              <line x1={epadL} y1={thresholdY} x2={ew - epadR} y2={thresholdY} stroke="var(--chestnut)" strokeDasharray="4 4" strokeWidth="1.2" />
              <line x1={epadL} y1={epadT + plotH} x2={ew - epadR} y2={epadT + plotH} stroke="var(--line)" strokeWidth="1" />
              <text x="4" y={thresholdY + 3} fontSize="9" fill="var(--chestnut)">0.75</text>
              <text x="4" y={epadT + 8} fontSize="9" fill="var(--muted)">1.00</text>
              <text x="4" y={epadT + plotH} fontSize="9" fill="var(--muted)">0.00</text>

              {areaPath && <path d={areaPath} fill="var(--chart-energy)" fillOpacity="0.16" />}
              {linePath && <path d={linePath} fill="none" stroke="var(--chart-energy)" strokeWidth="2.4" strokeLinecap="round" />}

              {energyCoords.map(pt => (
                <g key={pt.hour}>
                  {pt.hour % 3 === 0 && (
                    <text x={pt.x} y={eh - 8} textAnchor="middle" fontSize="10" fill="var(--muted)">
                      {String(pt.hour).padStart(2, '0')}h
                    </text>
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredEnergy?.hour === pt.hour ? 6 : 4}
                    fill="var(--surface)"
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

          <div className="chart-tooltip-bar" role="status" aria-live="polite">
            {hoveredEnergy
              ? `Khung ${String(hoveredEnergy.hour).padStart(2, '0')}:00 · Năng lượng E = ${hoveredEnergy.energy.toFixed(2)} (${hoveredEnergy.samples} phiên)`
              : 'Di chuột hoặc dùng phím Tab vào các điểm để xem chi tiết E(h) từng giờ.'}
          </div>

          <details className="progress-data">
            <summary>Xem bảng hồ sơ năng lượng theo giờ</summary>
            <div className="progress-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Khung giờ</th>
                    <th>Chỉ số E(h)</th>
                    <th>Số phiên quan sát</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.energyCurve.map(pt => (
                    <tr key={pt.hour}>
                      <td>{String(pt.hour).padStart(2, '0')}:00</td>
                      <td>{pt.energy.toFixed(2)}</td>
                      <td>{pt.samples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </article>
      </div>
    </section>
  );
}
