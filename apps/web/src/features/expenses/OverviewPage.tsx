import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { DashboardSummary } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Skeleton,
  SlowLoadingNotice,
  TableRowsSkeleton,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { formatCompactVnd, formatDateVi, formatVnd } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

const HEAT_STYLES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--heat-0)]',
  1: 'bg-[var(--heat-1)]',
  2: 'bg-[var(--heat-2)]',
  3: 'bg-[var(--heat-3)]',
  4: 'bg-[var(--heat-4)]',
};

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

export function OverviewPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cachedSummary = readViewCache<DashboardSummary>(cacheOwner, 'overview');
  const [summary, setSummary] = useState<DashboardSummary | null>(cachedSummary ?? null);
  const [loading, setLoading] = useState(!cachedSummary);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const data = await expensesApi.getDashboard();
      setSummary(data);
      writeViewCache(cacheOwner, 'overview', data);
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải dữ liệu tổng quan.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheOwner, onNotice]);

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'overview')));
  }, [cacheOwner, load]);

  const statusCounts = summary?.statusCounts ?? {};
  const proposedCount = statusCounts.proposed ?? 0;
  const mismatchCount = (statusCounts.mismatch ?? 0) + (statusCounts.failed ?? 0);
  const activity = summary?.activityDays ?? [];
  const actionable = summary?.actionableExpenses ?? [];

  const weeks: Array<Array<{ date: string; count: number }>> = [];
  for (let i = 0; i < activity.length; i += 7) {
    weeks.push(activity.slice(i, i + 7));
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="dashboard"
        title="Tổng quan vận hành"
        subtitle={`${session.organizationName} · Kiểm soát hóa đơn, đối chiếu OCR & Fraud Shield`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(Boolean(summary))} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>Làm mới</span>
            </Button>
            <Button size="sm" onClick={() => onNavigate('expenses')}>
              <span>Danh sách chi phí</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* Mainline 4-tile KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="overview-kpi-strip">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <Card key={idx} className="p-4">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="size-4 rounded" />
                </div>
                <Skeleton className="mt-3 h-7 w-16" />
                <Skeleton className="mt-2 h-3 w-36" />
              </Card>
            ))
          ) : (
            <>
              <Card
                style={wsStagger(0)}
                onClick={() => onNavigate('expenses')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Tổng khoản chi phí</span>
                  <ReceiptText className="size-4 text-emerald" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
                  {summary?.totalExpenses ?? 0}
                </div>
                <div className="mt-1 font-mono text-[12.5px] text-muted-foreground tabular-nums">
                  Tổng giá trị {formatCompactVnd(summary?.totalExpectedVnd ?? 0)}
                </div>
              </Card>

              <Card
                style={wsStagger(40)}
                onClick={() => onNavigate('review-queue')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Chờ xử lý / Đề xuất</span>
                  <Clock className="size-4 text-pending" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
                  {summary?.pendingReview ?? 0}
                </div>
                <div className="mt-1 text-[12.5px] text-muted-foreground">
                  {proposedCount} chờ Quản trị viên phê duyệt
                </div>
              </Card>

              <Card
                style={wsStagger(80)}
                onClick={() => onNavigate('reports')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Tỷ lệ khớp dữ liệu</span>
                  <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
                  {summary?.matchedRatePct ?? 0}%
                </div>
                <div className="mt-1 text-[12.5px] text-muted-foreground">
                  {summary?.approvedCount ?? 0} đã duyệt · {mismatchCount} lệch / lỗi
                </div>
              </Card>

              <Card
                style={wsStagger(120)}
                onClick={() => onNavigate('fraud-center')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Cảnh báo Fraud Shield</span>
                  <ShieldAlert
                    className={
                      summary && summary.fraudAlertCount > 0 ? 'size-4 text-rose' : 'size-4 text-muted-foreground'
                    }
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
                  {summary?.fraudAlertCount ?? 0}
                </div>
                <div className="mt-1 text-[12.5px] text-muted-foreground">
                  {summary && summary.fraudAlertCount > 0
                    ? 'Cần kiểm tra MST / chữ ký số'
                    : 'Không có bất thường nổi bật'}
                </div>
              </Card>
            </>
          )}
        </div>

        {/* Mainline 12-week Activity Heatmap + Status Breakdown */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card style={wsStagger(140)} className="ws-stagger p-5 lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-[15.5px] font-semibold text-foreground">Hoạt động đối chiếu 12 tuần gần nhất</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Mật độ hồ sơ chi phí được tạo và cập nhật theo từng ngày.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                <span>Ít</span>
                {([0, 1, 2, 3, 4] as const).map(lvl => (
                  <span
                    key={lvl}
                    className={`inline-block size-2.5 rounded-[2px] border border-border/50 ${HEAT_STYLES[lvl]}`}
                  />
                ))}
                <span>Nhiều</span>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-12 gap-1.5 py-2" aria-hidden="true">
                {Array.from({ length: 12 }).map((_, cIdx) => (
                  <div key={cIdx} className="grid grid-rows-7 gap-1.5">
                    {Array.from({ length: 7 }).map((__, rIdx) => (
                      <Skeleton key={rIdx} className="size-3.5 rounded-[3px]" />
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto pb-1">
                <div className="inline-grid grid-flow-col gap-1.5" role="img" aria-label="Biểu đồ nhiệt hoạt động 84 ngày">
                  {weeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                      {week.map(day => {
                        const lvl = heatLevel(day.count);
                        return (
                          <span
                            key={day.date}
                            title={`${day.date}: ${day.count} hoạt động`}
                            className={`block size-3.5 rounded-[3px] border border-border/40 transition-transform hover:scale-110 ${HEAT_STYLES[lvl]}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card style={wsStagger(180)} className="ws-stagger flex flex-col justify-between p-5">
            <div>
              <h2 className="m-0 text-[15.5px] font-semibold text-foreground">Phân bổ trạng thái</h2>
              <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                Tóm tắt tiến độ toàn bộ khoản chi phí trong doanh nghiệp.
              </p>

              {loading ? (
                <div className="mt-4 space-y-3">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-3.5 w-8" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 space-y-3 text-[13.5px]">
                  {[
                    { label: 'Đã phê duyệt', count: summary?.approvedCount ?? 0, dot: 'bg-emerald' },
                    { label: 'Chờ phê duyệt', count: proposedCount, dot: 'bg-pending' },
                    { label: 'Lệch dữ liệu / Lỗi', count: mismatchCount, dot: 'bg-amber' },
                    {
                      label: 'Chờ nộp / đang OCR',
                      count: (statusCounts.assigned ?? 0) + (statusCounts.processing ?? 0) + (statusCounts.matched ?? 0),
                      dot: 'bg-muted-foreground',
                    },
                  ].map(item => (
                    <div key={item.label} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <span className={`size-2 rounded-full ${item.dot}`} aria-hidden="true" />
                        {item.label}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-foreground">{item.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5 border-t border-border pt-3.5 text-[13.5px]">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Tổng giá trị dự kiến</span>
                {loading ? (
                  <Skeleton className="h-4 w-24" />
                ) : (
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatVnd(summary?.totalExpectedVnd ?? 0)}
                  </span>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Actionable Queue */}
        <Card style={wsStagger(220)} className="ws-stagger overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber" aria-hidden="true" />
              <h2 className="m-0 text-[15.5px] font-semibold text-foreground">Cần chú ý &amp; Phê duyệt</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('review-queue')}
              className="group inline-flex cursor-pointer items-center gap-1 text-[13px] font-medium text-emerald transition-colors hover:underline"
            >
              <span>Mở hàng đợi rà soát</span>
              <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <TableRowsSkeleton rows={4} columns={6} />
          ) : actionable.length === 0 ? (
            <EmptyState
              title="Hàng chờ đang gọn gàng"
              description="Vero chưa phát hiện khoản chi nào bị lệch dữ liệu hoặc đang chờ phê duyệt. Bạn có thể tạo thêm khoản chi mới trong danh sách."
              action={
                <Button size="sm" variant="outline" onClick={() => onNavigate('expenses')}>
                  <span>Mở danh sách chi phí</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[12.5px] text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Mã</th>
                    <th className="px-4 py-3 font-medium">Khoản chi phí</th>
                    <th className="px-4 py-3 font-medium">Nhà cung cấp</th>
                    <th className="px-4 py-3 text-right font-medium">Giá trị dự kiến</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 text-right font-medium">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {actionable.map(exp => {
                    const meta = EXPENSE_STATUS_META[exp.status];
                    return (
                      <tr
                        key={exp.id}
                        onClick={() => onNavigate(`expenses/${exp.id}`)}
                        className="group cursor-pointer transition-colors hover:bg-muted/50"
                      >
                        <td className="px-4 py-3 font-mono text-[13px] font-semibold text-foreground">{exp.code}</td>
                        <td className="px-4 py-3 font-medium text-foreground">{exp.title}</td>
                        <td className="px-4 py-3 text-muted-foreground">{exp.vendorName || exp.vendorId}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-foreground">
                          {formatVnd(exp.expectedTotalVnd)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[13px] text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{formatDateVi(exp.updatedAt)}</span>
                            <ArrowRight
                              className="size-3.5 opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                              aria-hidden="true"
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
