import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { m } from 'motion/react';
import { cn } from '../../lib/cn';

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

function levelStyle(level: HeatmapLevel): CSSProperties {
  if (level === 0) {
    return { backgroundColor: 'var(--secondary)', borderColor: 'var(--border)' };
  }
  if (level === 1) {
    return {
      backgroundColor: 'color-mix(in srgb, var(--primary) 28%, var(--secondary))',
      borderColor: 'color-mix(in srgb, var(--primary) 38%, var(--border))',
    };
  }
  if (level === 2) {
    return {
      backgroundColor: 'color-mix(in srgb, var(--primary) 52%, var(--secondary))',
      borderColor: 'color-mix(in srgb, var(--primary) 60%, var(--border))',
    };
  }
  if (level === 3) {
    return {
      backgroundColor: 'color-mix(in srgb, var(--primary) 76%, var(--secondary))',
      borderColor: 'color-mix(in srgb, var(--primary) 82%, var(--border))',
    };
  }
  return { backgroundColor: 'var(--primary)', borderColor: 'var(--primary)' };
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
  const dowMon = (todayDate.getUTCDay() + 6) % 7;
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
    for (const item of grid.monthLabels) map.set(item.colIndex, item.label);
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
    <section
      className="min-w-0 grid gap-3.5 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs"
      aria-label={title}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-base font-bold leading-snug">{title}</h2>
          {subtitle && <p className="mt-0.5 mb-0 text-xs text-muted-foreground">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerExtra}
          <div
            className="relative inline-flex gap-1 rounded-xl border border-border bg-secondary p-1"
            role="group"
            aria-label="Khung thời gian bản đồ nhiệt"
          >
            {RANGE_OPTIONS.map(opt => {
              const selected = weeks === opt.weeks;
              return (
                <button
                  key={opt.weeks}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setWeeks(opt.weeks)}
                  className={cn(
                    'relative z-10 min-h-7 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                    selected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {selected && (
                    <m.span
                      layoutId={`heatmap-range-${rangeGroupId}`}
                      className="absolute inset-0 -z-10 rounded-lg border border-border bg-background shadow-xs"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="heatmap-range-label relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="w-full max-w-full overflow-x-auto pb-1">
        <div className="inline-grid min-w-max gap-1.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-5.5 shrink-0" />
            <div className="flex gap-1">
              {grid.columns.map((_, colIdx) => (
                <span key={colIdx} className="w-3.5 overflow-visible whitespace-nowrap text-[11px] leading-none text-muted-foreground">
                  {monthByCol.get(colIdx) ?? ''}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-1.5">
            <div className="grid w-5.5 shrink-0 grid-rows-7 gap-1" aria-hidden="true">
              {DAY_LABELS.map((lbl, idx) => (
                <span key={idx} className="pr-0.5 text-right text-[11px] leading-[14px] text-muted-foreground">
                  {lbl}
                </span>
              ))}
            </div>

            <div className="flex gap-1" onMouseLeave={() => setTooltipDate(null)}>
              {grid.columns.map((col, colIdx) => {
                const horizClass =
                  colIdx <= 2 ? 'left-0' : colIdx >= grid.columns.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2';
                return (
                  <div key={colIdx} className="grid grid-rows-7 gap-1">
                    {col.map((cell, rowIdx) =>
                      cell.isFuture ? (
                        <span key={cell.date} className="block h-3.5 w-3.5 rounded-[3px]" aria-hidden="true" />
                      ) : (
                        <span key={cell.date} className="heatmap-cell-anchor relative block h-3.5 w-3.5">
                          <button
                            type="button"
                            className={cn(
                              'heatmap-cell block h-3.5 w-3.5 rounded-[3px] border p-0 m-0 transition-transform duration-100 hover:scale-110 focus-visible:relative focus-visible:z-20 cursor-pointer',
                              cell.isToday && 'ring-1 ring-inset ring-foreground/60',
                              activeCell.date === cell.date && 'ring-2 ring-ring',
                            )}
                            style={levelStyle(cell.level)}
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
                              className={cn(
                                'heatmap-floating-tooltip pointer-events-none absolute z-30 grid w-max max-w-[220px] gap-0.5 rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] leading-snug text-background shadow-lg whitespace-normal',
                                rowIdx <= 2 ? 'top-[calc(100%+7px)]' : 'bottom-[calc(100%+7px)]',
                                horizClass,
                              )}
                            >
                              <strong className="font-bold">{formatDateVn(cell.date)}</strong>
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums" role="status" aria-live="polite">
          <strong className="font-semibold text-foreground">{formatDateVn(activeCell.date)}</strong>
          <span className="text-muted-foreground">· {activeCell.detail}</span>
        </div>

        <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" aria-label="Mức độ hoạt động">
          <span>Ít</span>
          {([0, 1, 2, 3, 4] as const).map(lvl => (
            <i
              key={lvl}
              className="inline-block h-2.5 w-2.5 rounded-[3px] border"
              style={levelStyle(lvl)}
              data-level={String(lvl)}
              aria-hidden="true"
            />
          ))}
          <span>Nhiều</span>
        </div>
      </div>
    </section>
  );
}
