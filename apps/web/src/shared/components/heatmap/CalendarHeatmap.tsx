import { useId, useMemo, useState, type ReactNode } from 'react';
import { m } from 'motion/react';
import './heatmap.css';

export type HeatmapRangeWeeks = 12 | 16 | 26;
export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapDatum {
  date: string;
  value: number;
  detail: string;
}

export interface HeatmapCell {
  date: string;
  value: number;
  level: HeatmapLevel;
  detail: string;
  isFuture: boolean;
  isToday: boolean;
}

export interface HeatmapGrid {
  columns: HeatmapCell[][];
  monthLabels: Array<{ colIndex: number; label: string }>;
}

const DAY_MS = 86_400_000;
const DAY_LABELS = ['T2', '', 'T4', '', 'T6', '', 'CN'];

const RANGE_OPTIONS: Array<{ weeks: HeatmapRangeWeeks; label: string }> = [
  { weeks: 12, label: '12 tuần' },
  { weeks: 16, label: '16 tuần' },
  { weeks: 26, label: '6 tháng' },
];

function parseDateUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

export function formatDateVn(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

export function defaultLevelForValue(value: number, maxLevelValue = 4): HeatmapLevel {
  if (value <= 0) return 0;
  const max = Math.max(1, maxLevelValue);
  const ratio = value / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function buildHeatmapGrid(
  todayKey: string,
  weeks: HeatmapRangeWeeks,
  dataByDate: Map<string, HeatmapDatum>,
  emptyDetailForDate: (date: string) => string,
  levelForValue?: (value: number) => HeatmapLevel,
  maxLevelValue = 4,
): HeatmapGrid {
  const todayMs = parseDateUtcMs(todayKey);
  const todayDate = new Date(todayMs);
  const dowMon = (todayDate.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const endWeekMondayMs = todayMs - dowMon * DAY_MS;
  const startMondayMs = endWeekMondayMs - (weeks - 1) * 7 * DAY_MS;

  const columns: HeatmapCell[][] = [];
  const monthLabels: Array<{ colIndex: number; label: string }> = [];
  let lastLabeledCol = -3;

  for (let w = 0; w < weeks; w++) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cellMs = startMondayMs + (w * 7 + d) * DAY_MS;
      const dt = new Date(cellMs);
      const dateStr = dt.toISOString().slice(0, 10);
      const isFuture = cellMs > todayMs;
      const datum = dataByDate.get(dateStr);
      const value = isFuture ? 0 : datum?.value ?? 0;
      const level = isFuture
        ? 0
        : levelForValue
          ? levelForValue(value)
          : defaultLevelForValue(value, maxLevelValue);

      col.push({
        date: dateStr,
        value,
        level,
        detail: isFuture ? '' : datum?.detail ?? emptyDetailForDate(dateStr),
        isFuture,
        isToday: dateStr === todayKey,
      });

      if (!isFuture && dt.getUTCDate() === 1 && w - lastLabeledCol >= 2) {
        monthLabels.push({ colIndex: w, label: `Th${dt.getUTCMonth() + 1}` });
        lastLabeledCol = w;
      }
    }

    if (w === 0 && monthLabels.length === 0) {
      const firstMonth = new Date(startMondayMs).getUTCMonth() + 1;
      monthLabels.push({ colIndex: 0, label: `Th${firstMonth}` });
      lastLabeledCol = 0;
    }

    columns.push(col);
  }

  return { columns, monthLabels };
}

export function CalendarHeatmap({
  title,
  subtitle,
  todayKey,
  data,
  defaultWeeks = 16,
  maxLevelValue = 4,
  levelForValue,
  emptyDetailForDate,
  interactive = false,
  busy = false,
  headerExtra,
  onToggleDate,
}: {
  title: string;
  subtitle?: string;
  todayKey: string;
  data: HeatmapDatum[];
  defaultWeeks?: HeatmapRangeWeeks;
  maxLevelValue?: number;
  levelForValue?: (value: number) => HeatmapLevel;
  emptyDetailForDate: (date: string) => string;
  interactive?: boolean;
  busy?: boolean;
  headerExtra?: ReactNode;
  onToggleDate?: (date: string) => void;
}) {
  const rangeGroupId = useId();
  const [weeks, setWeeks] = useState<HeatmapRangeWeeks>(defaultWeeks);
  const [activeDate, setActiveDate] = useState<string>(todayKey);
  const [tooltipDate, setTooltipDate] = useState<string | null>(null);

  const dataByDate = useMemo(() => {
    const map = new Map<string, HeatmapDatum>();
    for (const item of data) map.set(item.date, item);
    return map;
  }, [data]);

  const grid = useMemo(
    () => buildHeatmapGrid(todayKey, weeks, dataByDate, emptyDetailForDate, levelForValue, maxLevelValue),
    [todayKey, weeks, dataByDate, emptyDetailForDate, levelForValue, maxLevelValue],
  );

  const monthByCol = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of grid.monthLabels) map.set(m.colIndex, m.label);
    return map;
  }, [grid.monthLabels]);

  const activeCell = useMemo(() => {
    for (const col of grid.columns) {
      for (const cell of col) {
        if (cell.date === activeDate && !cell.isFuture) return cell;
      }
    }
    return {
      date: todayKey,
      value: dataByDate.get(todayKey)?.value ?? 0,
      level: 0 as HeatmapLevel,
      detail: dataByDate.get(todayKey)?.detail ?? emptyDetailForDate(todayKey),
      isFuture: false,
      isToday: true,
    };
  }, [grid.columns, activeDate, todayKey, dataByDate, emptyDetailForDate]);

  return (
    <section className="heatmap-card" aria-label={title}>
      <div className="heatmap-head">
        <div className="heatmap-head-copy">
          <h2>{title}</h2>
          {subtitle && <p className="field-hint" style={{ margin: '2px 0 0' }}>{subtitle}</p>}
        </div>

        <div className="heatmap-head-controls">
          {headerExtra}
          <div className="heatmap-range-tabs" role="group" aria-label="Khung thời gian bản đồ nhiệt">
            {RANGE_OPTIONS.map(opt => {
              const selected = weeks === opt.weeks;
              return (
                <button
                  key={opt.weeks}
                  type="button"
                  className="heatmap-range-btn"
                  aria-pressed={selected}
                  onClick={() => setWeeks(opt.weeks)}
                >
                  {selected && (
                    <m.span
                      layoutId={`heatmap-range-${rangeGroupId}`}
                      className="heatmap-range-pill"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="heatmap-range-label">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="heatmap-scroll">
        <div className="heatmap-canvas">
          <div className="heatmap-months-row" aria-hidden="true">
            <span className="heatmap-dow-spacer" />
            <div className="heatmap-months-grid">
              {grid.columns.map((_, colIdx) => (
                <span key={colIdx} className="heatmap-month-cell">
                  {monthByCol.get(colIdx) ?? ''}
                </span>
              ))}
            </div>
          </div>

          <div className="heatmap-body">
            <div className="heatmap-dow-col" aria-hidden="true">
              {DAY_LABELS.map((lbl, idx) => (
                <span key={idx} className="heatmap-dow-label">
                  {lbl}
                </span>
              ))}
            </div>

            <div className="heatmap-weeks-grid" onMouseLeave={() => setTooltipDate(null)}>
              {grid.columns.map((col, colIdx) => {
                const horizAlign =
                  colIdx <= 2 ? 'align-left' : colIdx >= grid.columns.length - 3 ? 'align-right' : 'align-center';
                return (
                  <div key={colIdx} className="heatmap-week-col">
                    {col.map((cell, rowIdx) =>
                      cell.isFuture ? (
                        <span key={cell.date} className="heatmap-cell-spacer" aria-hidden="true" />
                      ) : (
                        <span key={cell.date} className="heatmap-cell-anchor">
                          <button
                            type="button"
                            className={`heatmap-cell${cell.isToday ? ' is-today' : ''}${activeCell.date === cell.date ? ' is-selected' : ''}`}
                            data-level={String(cell.level)}
                            disabled={busy && interactive}
                            aria-label={`${formatDateVn(cell.date)}: ${cell.detail}`}
                            onMouseEnter={() => {
                              setActiveDate(cell.date);
                              setTooltipDate(cell.date);
                            }}
                            onFocus={() => {
                              setActiveDate(cell.date);
                              setTooltipDate(cell.date);
                            }}
                            onBlur={() => setTooltipDate(prev => (prev === cell.date ? null : prev))}
                            onClick={() => {
                              setActiveDate(cell.date);
                              setTooltipDate(cell.date);
                              if (interactive && onToggleDate) onToggleDate(cell.date);
                            }}
                          />
                          {tooltipDate === cell.date && (
                            <span
                              aria-hidden="true"
                              className={`heatmap-floating-tooltip ${rowIdx <= 2 ? 'pos-below' : 'pos-above'} ${horizAlign}`}
                            >
                              <strong>{formatDateVn(cell.date)}</strong>
                              <span>{cell.detail}</span>
                            </span>
                          )}
                        </span>
                      ),
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="heatmap-footer">
        <div className="heatmap-detail-bar" role="status" aria-live="polite">
          <strong>{formatDateVn(activeCell.date)}</strong>
          <span>· {activeCell.detail}</span>
        </div>

        <div className="heatmap-legend" aria-label="Mức độ hoạt động">
          <span>Ít</span>
          {([0, 1, 2, 3, 4] as const).map(lvl => (
            <i key={lvl} className="heatmap-legend-swatch" data-level={String(lvl)} aria-hidden="true" />
          ))}
          <span>Nhiều</span>
        </div>
      </div>
    </section>
  );
}
