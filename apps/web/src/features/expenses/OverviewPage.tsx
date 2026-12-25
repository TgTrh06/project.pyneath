import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { DashboardPipelineStage, DashboardSummary } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  GitBranch,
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
  KpiCard,
  Skeleton,
  SlowLoadingNotice,
  TableRowsSkeleton,
  useSlowLoading,
} from '../../shared/components/ui';
import { formatCompactVnd, formatDateVi, formatVnd } from '../../shared/lib/format';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { EXPENSE_STATUS_META } from './expenseStatus';

const STAGE_STYLE: Record<
  DashboardPipelineStage['key'],
  { dot: string; bar: string; badgeText: string }
> = {
  assigned: {
    dot: 'bg-slate-400 dark:bg-slate-500',
    bar: 'bg-slate-400/80 dark:bg-slate-500/80',
    badgeText: 'text-muted-foreground',
  },
  processing: {
    dot: 'bg-[#4361ee] dark:bg-[#8fa8ff]',
    bar: 'bg-[#4361ee] dark:bg-[#8fa8ff]',
    badgeText: 'text-[#3b54d4] dark:text-[#96afff]',
  },
  attention: {
    dot: 'bg-[#c82d3e] dark:bg-[#ff8590]',
    bar: 'bg-[#c82d3e] dark:bg-[#ff8590]',
    badgeText: 'text-[#c42436] dark:text-[#ff8a95]',
  },
  review: {
    dot: 'bg-[#c88418] dark:bg-[#f2be6b]',
    bar: 'bg-[#c88418] dark:bg-[#f2be6b]',
    badgeText: 'text-[#a86207] dark:text-[#f5c77a]',
  },
  approved: {
    dot: 'bg-emerald',
    bar: 'bg-emerald',
    badgeText: 'text-emerald',
  },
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
  const actionable = summary?.actionableExpenses ?? [];
  const totalExpenses = summary?.totalExpenses ?? 0;

  const pipelineStages: DashboardPipelineStage[] =
    summary?.pipelineStages && summary.pipelineStages.length > 0
      ? summary.pipelineStages
      : [
          {
            key: 'assigned',
            label: 'Chờ nhà cung cấp nộp',
            count: statusCounts.assigned ?? 0,
            totalVnd: 0,
            filterStatus: 'assigned',
          },
          {
            key: 'processing',
            label: 'Đang trích xuất OCR',
            count: statusCounts.processing ?? 0,
            totalVnd: 0,
            filterStatus: 'processing',
          },
          {
            key: 'attention',
            label: 'Lệch dữ liệu / Từ chối',
            count: (statusCounts.mismatch ?? 0) + (statusCounts.rejected ?? 0) + (statusCounts.failed ?? 0),
            totalVnd: 0,
            filterStatus: 'mismatch',
          },
          {
            key: 'review',
            label: 'Khớp & Chờ phê duyệt',
            count: (statusCounts.matched ?? 0) + (statusCounts.proposed ?? 0),
            totalVnd: 0,
            filterStatus: 'proposed',
          },
          {
            key: 'approved',
            label: 'Đã phê duyệt thanh toán',
            count: statusCounts.approved ?? 0,
            totalVnd: summary?.approvedTotalVnd ?? 0,
            filterStatus: 'approved',
          },
        ];

  const topVendors = summary?.topVendors ?? [];
  const maxVendorVnd = topVendors.reduce((acc, item) => Math.max(acc, item.totalVnd), 1);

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

      <div className="page-block-enter mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* 4-Color Non-Overlapping KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="overview-kpi-strip">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <Card key={idx} className="p-4">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="size-8 rounded-lg" />
                </div>
                <Skeleton className="mt-3 h-7 w-16" />
                <Skeleton className="mt-2 h-3 w-36" />
              </Card>
            ))
          ) : (
            <>
              <KpiCard
                tone="primary"
                style={wsStagger(0)}
                className="ws-stagger"
                label="Tổng khoản chi phí"
                value={summary?.totalExpenses ?? 0}
                subtext={`Tổng giá trị ${formatCompactVnd(summary?.totalExpectedVnd ?? 0)}`}
                icon={<ReceiptText className="size-4" />}
                onClick={() => onNavigate('expenses')}
              />

              <KpiCard
                tone="indigo"
                style={wsStagger(40)}
                className="ws-stagger"
                label="Chờ xử lý / Đề xuất"
                value={summary?.pendingReview ?? 0}
                subtext={`${proposedCount} chờ Quản trị viên phê duyệt`}
                icon={<Clock className="size-4" />}
                onClick={() => onNavigate('review-queue')}
              />

              <KpiCard
                tone="amber"
                style={wsStagger(80)}
                className="ws-stagger"
                label="Tỷ lệ khớp dữ liệu"
                value={`${summary?.matchedRatePct ?? 0}%`}
                subtext={`${summary?.approvedCount ?? 0} đã duyệt · ${mismatchCount} lệch / lỗi`}
                icon={<CheckCircle2 className="size-4" />}
                onClick={() => onNavigate('reports')}
              />

              <KpiCard
                tone="rose"
                style={wsStagger(120)}
                className="ws-stagger"
                label="Cảnh báo Fraud Shield"
                value={summary?.fraudAlertCount ?? 0}
                subtext={
                  summary && summary.fraudAlertCount > 0
                    ? 'Cần kiểm tra MST / chữ ký số'
                    : 'Không có bất thường nổi bật'
                }
                icon={<ShieldAlert className="size-4" />}
                onClick={() => onNavigate('fraud-center')}
              />
            </>
          )}
        </div>

        {/* Practical Operational Grid: 5-Stage Pipeline Breakdown + Top Vendors by Spend */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card style={wsStagger(140)} className="ws-stagger p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <GitBranch className="size-4 text-emerald" aria-hidden="true" />
                  <h2 className="m-0 text-[15.5px] font-semibold text-foreground">
                    Đường ống tiến độ &amp; Giá trị theo chặng
                  </h2>
                </div>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Phân bổ số lượng và giá trị VND qua 5 chặng đối chiếu · Chọn từng chặng để lọc nhanh.
                </p>
              </div>
              {!loading && (
                <div className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-right">
                  <p className="m-0 text-[11px] text-muted-foreground">Tổng dự kiến</p>
                  <p className="m-0 font-mono text-[13.5px] font-semibold tabular-nums text-foreground">
                    {formatVnd(summary?.totalExpectedVnd ?? 0)}
                  </p>
                </div>
              )}
            </div>

            {loading ? (
              <div className="space-y-3.5 py-1">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex justify-between">
                      <Skeleton className="h-3.5 w-44" />
                      <Skeleton className="h-3.5 w-28" />
                    </div>
                    <Skeleton className="h-2 w-full rounded-full" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {pipelineStages.map(stage => {
                  const pct = totalExpenses > 0 ? Math.round((stage.count / totalExpenses) * 100) : 0;
                  const tone = STAGE_STYLE[stage.key];
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      onClick={() => onNavigate(`expenses?status=${stage.filterStatus}`)}
                      className="group block w-full cursor-pointer rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-left transition-[background-color,border-color] duration-150 hover:border-foreground/20 hover:bg-muted/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
                        <span className="inline-flex items-center gap-2 font-medium text-foreground">
                          <span className={`size-2.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
                          <span>{stage.label}</span>
                        </span>
                        <div className="flex items-center gap-3 font-mono text-[12.5px] tabular-nums">
                          <span className={`font-semibold ${tone.badgeText}`}>
                            {stage.count} hồ sơ ({pct}%)
                          </span>
                          <span className="min-w-[96px] text-right font-semibold text-foreground">
                            {formatCompactVnd(stage.totalVnd)}
                          </span>
                          <ArrowRight
                            className="size-3.5 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${tone.bar}`}
                          style={{ width: `${stage.count > 0 ? Math.max(pct, 5) : 0}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card style={wsStagger(180)} className="ws-stagger flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="size-4 text-[#4361ee] dark:text-[#8fa8ff]" aria-hidden="true" />
                    <h2 className="m-0 text-[15.5px] font-semibold text-foreground">Top Nhà cung cấp</h2>
                  </div>
                  <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                    Theo tổng giá trị chi tiêu (VND).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('vendors')}
                  className="cursor-pointer text-[12.5px] font-medium text-emerald hover:underline"
                >
                  Danh mục →
                </button>
              </div>

              {loading ? (
                <div className="mt-4 space-y-3.5">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-1.5 w-full rounded-full" />
                    </div>
                  ))}
                </div>
              ) : topVendors.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-border px-4 py-6 text-center text-[13px] text-muted-foreground">
                  Chưa có phát sinh chi phí theo nhà cung cấp.
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {topVendors.map((vendor, index) => {
                    const barPct = Math.max(8, Math.round((vendor.totalVnd / maxVendorVnd) * 100));
                    return (
                      <div key={vendor.vendorId} className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="m-0 truncate text-[13px] font-medium text-foreground">
                              <span className="mr-1.5 font-mono text-[11.5px] text-muted-foreground">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              {vendor.vendorName}
                            </p>
                            <p className="m-0 mt-0.5 truncate text-[11.5px] text-muted-foreground">
                              {vendor.vendorTaxCode ? `MST ${vendor.vendorTaxCode} · ` : ''}
                              {vendor.approvedCount}/{vendor.expenseCount} đã duyệt
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-foreground">
                            {formatCompactVnd(vendor.totalVnd)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-[#102f28] dark:bg-[#89ddb4]"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-border pt-3.5 text-[12.5px]">
              <div className="rounded-lg bg-emerald/8 px-2.5 py-2">
                <p className="m-0 text-[11.5px] text-muted-foreground">Đã phê duyệt</p>
                {loading ? (
                  <Skeleton className="mt-1 h-4 w-16" />
                ) : (
                  <p className="m-0 mt-0.5 font-mono font-semibold tabular-nums text-emerald">
                    {formatCompactVnd(summary?.approvedTotalVnd ?? 0)}
                  </p>
                )}
              </div>
              <div className="rounded-lg bg-muted/55 px-2.5 py-2">
                <p className="m-0 text-[11.5px] text-muted-foreground">Đang chờ xử lý</p>
                {loading ? (
                  <Skeleton className="mt-1 h-4 w-16" />
                ) : (
                  <p className="m-0 mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                    {formatCompactVnd(summary?.pendingTotalVnd ?? 0)}
                  </p>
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
                <Button size="sm" variant="outline" onClick={() => onNavigate('expenses?new=1')}>
                  <span>Tạo khoản chi mới</span>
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
