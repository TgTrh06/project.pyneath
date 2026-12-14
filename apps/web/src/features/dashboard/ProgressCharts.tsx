import { useMemo, useState } from 'react';
import type { getStudyDashboard } from '../../shared/api/clients/focus';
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

type Progress = NonNullable<Awaited<ReturnType<typeof getStudyDashboard>>['progress']>;
type Day = Progress['days'][number];
type DaySortKey = 'date' | 'completed' | 'partial' | 'notStarted';

export function summarize(days: Day[]) {
  return days.reduce(
    (total, day) => ({
      completed: total.completed + day.completed,
      partial: total.partial + day.partial,
      notStarted: total.notStarted + day.notStarted,
      soloSessions: total.soloSessions + day.soloSessions,
    }),
    { completed: 0, partial: 0, notStarted: 0, soloSessions: 0 },
  );
}

const shortDate = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const difference = (current: number, previous: number) =>
  current === previous ? 'Bằng kỳ trước' : `${current > previous ? 'Tăng' : 'Giảm'} ${Math.abs(current - previous)} so với kỳ trước`;

export function ProgressCharts({ progress, timezone }: { progress: Progress; timezone: string }) {
  const [sortKey, setSortKey] = useState<DaySortKey>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const currentDays = progress.days.slice(-progress.periodDays);
  const previousDays = progress.days.slice(-progress.periodDays * 2, -progress.periodDays);
  const current = summarize(currentDays);
  const previous = summarize(previousDays);
  const recorded = current.completed + current.partial + current.notStarted;
  const sessions = current.soloSessions;
  const previousSessions = previous.soloSessions;
  const maxDay = Math.max(1, ...currentDays.map(day => day.completed + day.partial + day.notStarted));
  const period = `${shortDate(currentDays[0]?.date ?? progress.today)}–${shortDate(progress.today)}`;

  const toggleSort = (key: DaySortKey) => {
    if (sortKey === key) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sortedDays = useMemo(() => {
    const copy = [...currentDays];
    copy.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'date') return a.date.localeCompare(b.date) * mul;
      return (a[sortKey] - b[sortKey]) * mul;
    });
    return copy;
  }, [currentDays, sortDir, sortKey]);

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label={`Tổng quan ${progress.periodDays} ngày`}>
        <Card className="grid gap-1.5 p-4">
          <span className="text-xs font-semibold text-muted-foreground">Bước đã hoàn thành</span>
          <strong className="text-2xl font-bold tabular-nums">{current.completed}</strong>
          <small className="text-xs text-muted-foreground">{difference(current.completed, previous.completed)}</small>
        </Card>
        <Card className="grid gap-1.5 p-4">
          <span className="text-xs font-semibold text-muted-foreground">Bước đã ghi nhận</span>
          <strong className="text-2xl font-bold tabular-nums">{recorded}</strong>
          <small className="text-xs text-muted-foreground">
            {difference(recorded, previous.completed + previous.partial + previous.notStarted)}
          </small>
        </Card>
        <Card className="grid gap-1.5 p-4">
          <span className="text-xs font-semibold text-muted-foreground">Phiên Pomodoro đã khép</span>
          <strong className="text-2xl font-bold tabular-nums">{sessions}</strong>
          <small className="text-xs text-muted-foreground">{difference(sessions, previousSessions)}</small>
        </Card>
      </div>

      <p className="m-0 text-xs text-muted-foreground">
        {period} · So sánh với {progress.periodDays} ngày liền trước, theo múi giờ {timezone}.
      </p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <Card className="grid min-w-0 gap-3 bg-background p-5" aria-labelledby="daily-progress-title">
          <div>
            <h3 id="daily-progress-title" className="m-0 text-base font-bold">
              Các bước theo ngày
            </h3>
            <p className="mt-1 mb-0 text-xs text-muted-foreground">Mỗi cột là số bước bạn tự ghi nhận trong ngày.</p>
          </div>

          {recorded ? (
            <div className="w-full overflow-x-auto pb-1">
              <div
                className="grid h-36 items-end gap-1.5 pt-2"
                style={{ gridTemplateColumns: `repeat(${currentDays.length}, minmax(${progress.periodDays === 30 ? 18 : 24}px, 1fr))` }}
                aria-hidden="true"
              >
                {currentDays.map((day, index) => {
                  const total = day.completed + day.partial + day.notStarted;
                  return (
                    <div
                      key={day.date}
                      className="flex h-full flex-col items-center justify-end gap-1"
                      title={`${shortDate(day.date)}: ${day.completed} hoàn thành, ${day.partial} một phần, ${day.notStarted} chưa thực hiện`}
                    >
                      <div
                        className="flex w-full max-w-6 flex-col overflow-hidden rounded-t-md bg-secondary"
                        style={{ height: `${Math.max(4, (total / maxDay) * 100)}%` }}
                      >
                        {total > 0 && (
                          <>
                            <span style={{ flex: day.completed, backgroundColor: 'var(--chart-1)' }} />
                            <span style={{ flex: day.partial, backgroundColor: 'var(--chart-2)' }} />
                            <span style={{ flex: day.notStarted, backgroundColor: 'var(--input)' }} />
                          </>
                        )}
                      </div>
                      <small className="text-[10px] text-muted-foreground tabular-nums">
                        {index % (progress.periodDays === 30 ? 7 : 1) === 0 || index === currentDays.length - 1
                          ? shortDate(day.date)
                          : '\u00a0'}
                      </small>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">Chưa có bước nào được ghi nhận trong khoảng này.</p>
          )}

          {progress.periodDays === 30 && recorded > 0 && (
            <p className="m-0 text-xs text-muted-foreground">
              Kéo ngang biểu đồ để xem đủ 30 ngày; bảng bên dưới có toàn bộ số liệu.
            </p>
          )}

          <div className="flex flex-wrap gap-3 text-xs text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <i className="h-3 w-3 rounded-xs" style={{ backgroundColor: 'var(--chart-1)' }} />
              Hoàn thành
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-3 w-3 rounded-xs" style={{ backgroundColor: 'var(--chart-2)' }} />
              Một phần
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-3 w-3 rounded-xs" style={{ backgroundColor: 'var(--input)' }} />
              Chưa thực hiện
            </span>
          </div>

          <details className="rounded-xl border border-border bg-card p-3">
            <summary className="cursor-pointer text-xs font-semibold text-foreground">Xem số liệu từng ngày</summary>
            <div className="mt-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Ngày" active={sortKey === 'date'} direction={sortDir} onSort={() => toggleSort('date')} />
                    <SortableTableHead
                      label="Hoàn thành"
                      active={sortKey === 'completed'}
                      direction={sortDir}
                      onSort={() => toggleSort('completed')}
                      align="right"
                    />
                    <SortableTableHead
                      label="Một phần"
                      active={sortKey === 'partial'}
                      direction={sortDir}
                      onSort={() => toggleSort('partial')}
                      align="right"
                    />
                    <SortableTableHead
                      label="Chưa thực hiện"
                      active={sortKey === 'notStarted'}
                      direction={sortDir}
                      onSort={() => toggleSort('notStarted')}
                      align="right"
                    />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedDays.map(day => (
                    <TableRow key={day.date}>
                      <TableCell className="font-semibold tabular-nums">{shortDate(day.date)}</TableCell>
                      <TableCell className="text-right tabular-nums">{day.completed}</TableCell>
                      <TableCell className="text-right tabular-nums">{day.partial}</TableCell>
                      <TableCell className="text-right tabular-nums">{day.notStarted}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </details>
        </Card>

        <Card className="grid content-start gap-3 bg-background p-5" aria-labelledby="session-progress-title">
          <div>
            <h3 id="session-progress-title" className="m-0 text-base font-bold">
              Phiên đã khép lại
            </h3>
            <p className="mt-1 mb-0 text-xs text-muted-foreground">Tính theo ngày bắt đầu phiên tập trung cá nhân.</p>
          </div>
          <div className="grid gap-2 rounded-xl border border-border bg-card p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-muted-foreground">Phiên Pomodoro</span>
              <strong className="text-xl font-bold tabular-nums">{current.soloSessions}</strong>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${sessions ? 100 : 0}%` }} />
            </div>
          </div>
          <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-muted-foreground">Kết quả bước thực hiện</h4>
          <ul className="m-0 grid gap-2 list-none p-0 text-sm">
            <li className="flex justify-between border-b border-border pb-1.5">
              <span>Hoàn thành</span>
              <strong className="tabular-nums">{current.completed}</strong>
            </li>
            <li className="flex justify-between border-b border-border pb-1.5">
              <span>Một phần</span>
              <strong className="tabular-nums">{current.partial}</strong>
            </li>
            <li className="flex justify-between">
              <span>Chưa thực hiện</span>
              <strong className="tabular-nums">{current.notStarted}</strong>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
