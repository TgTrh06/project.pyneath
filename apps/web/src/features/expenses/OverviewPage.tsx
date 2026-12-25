import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { DashboardSummary, ExpenseRecord } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  Clock,
  Layers,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  Wallet,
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
  SlidingTabs,
  SlowLoadingNotice,
  TableRowsSkeleton,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { cn } from '../../shared/lib/cn';
import { formatCompactVnd, formatDateVi, formatVnd } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

type QueueTab = 'review' | 'awaiting';

interface ApBucket {
  key: 'approved' | 'review' | 'attention' | 'awaiting';
  label: string;
  helper: string;
  count: number;
  totalVnd: number;
  filterStatus: string;
  dot: string;
  bar: string;
  text: string;
}

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

function isPastDue(dueDate: string | null | undefined): boolean {
  if (!dueDate) return false;
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parsed.getTime() < today.getTime();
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
  const [queueTab, setQueueTab] = useState<QueueTab>(() => {
    if (
      cachedSummary &&
      cachedSummary.actionableExpenses.length === 0 &&
      (cachedSummary.awaitingInvoiceExpenses?.length ?? 0) > 0
    ) {
      return 'awaiting';
    }
    return 'review';
  });
  const [userPickedTab, setUserPickedTab] = useState(false);
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const data = await expensesApi.getDashboard();
      setSummary(data);
      writeViewCache(cacheOwner, 'overview', data);
      if (
        !userPickedTab &&
        data.actionableExpenses.length === 0 &&
        (data.awaitingInvoiceExpenses?.length ?? 0) > 0
      ) {
        setQueueTab('awaiting');
      }
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải dữ liệu tổng quan.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheOwner, onNotice, userPickedTab]);

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'overview')));
  }, [cacheOwner, load]);

  const statusCounts = summary?.statusCounts ?? {};
  const proposedCount = statusCounts.proposed ?? 0;
  const approvedCount = summary?.approvedCount ?? 0;
  const totalExpectedVnd = summary?.totalExpectedVnd ?? 0;
  const approvedTotalVnd = summary?.approvedTotalVnd ?? 0;
  const pendingTotalVnd = summary?.pendingTotalVnd ?? 0;
  const pendingReviewTotalVnd = summary?.pendingReviewTotalVnd ?? 0;
  const approvedVatVnd = summary?.approvedVatVnd ?? 0;
  const expectedVatTotalVnd = summary?.expectedVatTotalVnd ?? 0;
  const fraudAlertCount = summary?.fraudAlertCount ?? 0;
  const fraudBlockedTotalVnd = summary?.fraudBlockedTotalVnd ?? 0;
  const actionable = summary?.actionableExpenses ?? [];
  const awaitingInvoices = summary?.awaitingInvoiceExpenses ?? [];

  // Map 5 backend pipeline stages into 4 Buyer Accounts Payable buckets
  const stageByKey = new Map((summary?.pipelineStages ?? []).map(s => [s.key, s]));
  const approvedStage = stageByKey.get('approved');
  const reviewStage = stageByKey.get('review');
  const attentionStage = stageByKey.get('attention');
  const assignedStage = stageByKey.get('assigned');
  const processingStage = stageByKey.get('processing');

  const apBuckets: ApBucket[] = [
    {
      key: 'approved',
      label: 'Đã duyệt chi thanh toán',
      helper: 'Đã đối chiếu NĐ123 & chốt lệnh chi trả cho NCC',
      count: approvedStage?.count ?? approvedCount,
      totalVnd: approvedStage?.totalVnd ?? approvedTotalVnd,
      filterStatus: 'approved',
      dot: 'bg-emerald',
      bar: 'bg-emerald',
      text: 'text-emerald',
    },
    {
      key: 'review',
      label: 'Hợp lệ · Chờ duyệt chi',
      helper: 'Hóa đơn khớp 8 trường, chờ Kế toán đề xuất / QTV duyệt',
      count: reviewStage?.count ?? ((statusCounts.matched ?? 0) + proposedCount),
      totalVnd: reviewStage?.totalVnd ?? 0,
      filterStatus: 'proposed',
      dot: 'bg-[#c88418] dark:bg-[#f2be6b]',
      bar: 'bg-[#c88418] dark:bg-[#f2be6b]',
      text: 'text-[#a86207] dark:text-[#f5c77a]',
    },
    {
      key: 'attention',
      label: 'Tạm giữ · Lệch / Từ chối',
      helper: 'Phát hiện lệch số tiền, lỗi OCR hoặc đã từ chối thanh toán',
      count:
        attentionStage?.count ??
        ((statusCounts.mismatch ?? 0) + (statusCounts.rejected ?? 0) + (statusCounts.failed ?? 0)),
      totalVnd: attentionStage?.totalVnd ?? 0,
      filterStatus: 'mismatch',
      dot: 'bg-[#c82d3e] dark:bg-[#ff8590]',
      bar: 'bg-[#c82d3e] dark:bg-[#ff8590]',
      text: 'text-[#c42436] dark:text-[#ff8a95]',
    },
    {
      key: 'awaiting',
      label: 'Chờ NCC gửi hóa đơn / Đang OCR',
      helper: 'Đã giao khoản chi, đang đợi NCC xuất hóa đơn đầu vào',
      count:
        (assignedStage?.count ?? (statusCounts.assigned ?? 0)) +
        (processingStage?.count ?? (statusCounts.processing ?? 0)),
      totalVnd: (assignedStage?.totalVnd ?? 0) + (processingStage?.totalVnd ?? 0),
      filterStatus: 'assigned',
      dot: 'bg-[#4361ee] dark:bg-[#8fa8ff]',
      bar: 'bg-[#4361ee] dark:bg-[#8fa8ff]',
      text: 'text-[#3b54d4] dark:text-[#96afff]',
    },
  ];

  const totalBucketVnd = apBuckets.reduce((acc, item) => acc + item.totalVnd, 0);
  const vendorPayables = summary?.topVendors ?? [];
  const activeRows: ExpenseRecord[] = queueTab === 'review' ? actionable : awaitingInvoices;

  const vatSubtext =
    approvedVatVnd > 0
      ? `GTGT chốt khấu trừ: ${formatCompactVnd(approvedVatVnd)} · ${approvedCount} khoản`
      : `GTGT chốt: 0 ₫ · Dự kiến ${formatCompactVnd(expectedVatTotalVnd)}`;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="dashboard"
        title="Tổng quan chi trả & đối chiếu"
        subtitle={`${session.organizationName} · Quản lý công nợ phải trả NCC, hóa đơn đầu vào NĐ123 & Fraud Shield`}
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

        {/* 4-Color Non-Overlapping Buyer AP Cash-Outflow KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="overview-kpi-strip">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <Card key={idx} className="p-4">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="size-8 rounded-lg" />
                </div>
                <Skeleton className="mt-3 h-7 w-24" />
                <Skeleton className="mt-2 h-3 w-36" />
              </Card>
            ))
          ) : (
            <>
              <KpiCard
                tone="primary"
                style={wsStagger(0)}
                className="ws-stagger"
                label="Tổng phải trả / Dự chi"
                value={formatCompactVnd(totalExpectedVnd)}
                subtext={`${summary?.totalExpenses ?? 0} khoản chi đã lập · ${formatCompactVnd(pendingTotalVnd)} chờ quyết toán`}
                icon={<Wallet className="size-4" />}
                onClick={() => onNavigate('expenses')}
              />

              <KpiCard
                tone="indigo"
                style={wsStagger(40)}
                className="ws-stagger"
                label="Chờ duyệt chi & Rà soát"
                value={formatCompactVnd(pendingReviewTotalVnd)}
                subtext={`${summary?.pendingReview ?? 0} hồ sơ · ${proposedCount} chờ QTV duyệt chi`}
                icon={<Clock className="size-4" />}
                onClick={() => onNavigate('review-queue')}
              />

              <KpiCard
                tone="amber"
                style={wsStagger(80)}
                className="ws-stagger"
                label="Đã duyệt chi & GTGT khấu trừ"
                value={formatCompactVnd(approvedTotalVnd)}
                subtext={vatSubtext}
                icon={<ReceiptText className="size-4" />}
                onClick={() => onNavigate('reports')}
              />

              <KpiCard
                tone="rose"
                style={wsStagger(120)}
                className="ws-stagger"
                label="Tạm giữ rủi ro Fraud Shield"
                value={fraudAlertCount}
                subtext={
                  fraudAlertCount > 0
                    ? `Đang chặn chi ${formatCompactVnd(fraudBlockedTotalVnd)}`
                    : 'Chưa có khoản chi bị chặn'
                }
                icon={<ShieldAlert className="size-4" />}
                onClick={() => onNavigate('fraud-center')}
              />
            </>
          )}
        </div>

        {/* Buyer AP Operational Grid: Disbursement Progress + Payables by Vendor */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card style={wsStagger(140)} className="ws-stagger p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-emerald" aria-hidden="true" />
                  <h2 className="m-0 text-[15.5px] font-semibold text-foreground">
                    Tiến độ giải ngân &amp; Chứng từ đầu vào
                  </h2>
                </div>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Cơ cấu nghĩa vụ chi trả theo tình trạng hóa đơn đầu vào · Chọn từng nhóm để lọc danh sách.
                </p>
              </div>
              {!loading && (
                <div className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-right">
                  <p className="m-0 text-[11px] text-muted-foreground">Tổng nghĩa vụ chi</p>
                  <p className="m-0 font-mono text-[13.5px] font-semibold tabular-nums text-foreground">
                    {formatVnd(totalExpectedVnd)}
                  </p>
                </div>
              )}
            </div>

            {loading ? (
              <div className="space-y-4 py-1">
                <Skeleton className="h-3 w-full rounded-full" />
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-4 py-1">
                    <Skeleton className="h-4 w-52" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* Stacked Cash-Outflow Composition Bar */}
                <div className="mb-4">
                  <div
                    role="img"
                    aria-label="Thanh tỷ trọng giải ngân theo trạng thái chứng từ đầu vào"
                    className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
                  >
                    {apBuckets.map(bucket => {
                      const ratio = totalBucketVnd > 0 ? (bucket.totalVnd / totalBucketVnd) * 100 : 0;
                      if (ratio <= 0) return null;
                      return (
                        <div
                          key={bucket.key}
                          title={`${bucket.label}: ${formatVnd(bucket.totalVnd)} (${Math.round(ratio)}%)`}
                          className={cn('h-full transition-[width] duration-300 first:rounded-l-full last:rounded-r-full', bucket.bar)}
                          style={{ width: `${Math.max(ratio, 3)}%` }}
                        />
                      );
                    })}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
                    {apBuckets.map(bucket => {
                      const pct = totalBucketVnd > 0 ? Math.round((bucket.totalVnd / totalBucketVnd) * 100) : 0;
                      return (
                        <span key={bucket.key} className="inline-flex items-center gap-1.5">
                          <span className={cn('size-2 rounded-full', bucket.dot)} aria-hidden="true" />
                          <span>{bucket.label.split(' · ')[0]}:</span>
                          <strong className="font-mono font-semibold tabular-nums text-foreground">{pct}%</strong>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* 4 Clickable Document / Disbursement Status Rows */}
                <div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-muted/15">
                  {apBuckets.map(bucket => {
                    const pct = totalBucketVnd > 0 ? Math.round((bucket.totalVnd / totalBucketVnd) * 100) : 0;
                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        onClick={() => onNavigate(`expenses?status=${bucket.filterStatus}`)}
                        className="group flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-muted/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className={cn('size-2.5 shrink-0 rounded-full', bucket.dot)} aria-hidden="true" />
                            <span className="truncate text-[13.5px] font-semibold text-foreground">{bucket.label}</span>
                          </div>
                          <p className="m-0 mt-0.5 truncate pl-4.5 text-[12px] text-muted-foreground">
                            {bucket.helper}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-3 font-mono text-[12.5px] tabular-nums">
                          <span className={cn('hidden font-semibold sm:inline', bucket.text)}>
                            {bucket.count} hồ sơ ({pct}%)
                          </span>
                          <span className="min-w-[92px] text-right text-[13.5px] font-semibold text-foreground">
                            {formatCompactVnd(bucket.totalVnd)}
                          </span>
                          <ArrowRight
                            className="size-3.5 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </Card>

          <Card style={wsStagger(180)} className="ws-stagger flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="size-4 text-[#4361ee] dark:text-[#8fa8ff]" aria-hidden="true" />
                    <h2 className="m-0 text-[15.5px] font-semibold text-foreground">
                      Công nợ phải trả theo NCC
                    </h2>
                  </div>
                  <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                    Đã duyệt chi so với phần còn phải trả / chờ HĐ.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('vendors')}
                  className="shrink-0 cursor-pointer text-[12.5px] font-medium text-emerald hover:underline"
                >
                  Danh mục →
                </button>
              </div>

              {loading ? (
                <div className="mt-4 space-y-3.5">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <Skeleton className="h-3.5 w-44" />
                      <Skeleton className="h-1.5 w-full rounded-full" />
                    </div>
                  ))}
                </div>
              ) : vendorPayables.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-border px-4 py-6 text-center text-[13px] text-muted-foreground">
                  Chưa phát sinh nghĩa vụ chi trả với nhà cung cấp.
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {vendorPayables.map(vendor => {
                    const approvedVnd = vendor.approvedVnd ?? 0;
                    const outstandingVnd = vendor.outstandingVnd ?? Math.max(0, vendor.totalVnd - approvedVnd);
                    const settledPct =
                      vendor.totalVnd > 0 ? Math.min(100, Math.round((approvedVnd / vendor.totalVnd) * 100)) : 0;

                    return (
                      <div
                        key={vendor.vendorId}
                        className="rounded-xl border border-border/70 bg-muted/20 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="m-0 truncate text-[13px] font-semibold text-foreground" title={vendor.vendorName}>
                              {vendor.vendorName}
                            </p>
                            <p className="m-0 mt-0.5 truncate text-[11.5px] text-muted-foreground">
                              {vendor.vendorTaxCode ? `MST ${vendor.vendorTaxCode} · ` : ''}
                              {vendor.approvedCount}/{vendor.expenseCount} khoản đã duyệt chi
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="m-0 text-[10.5px] text-muted-foreground">
                              {outstandingVnd > 0 ? 'Còn phải trả' : 'Trạng thái'}
                            </p>
                            <p
                              className={cn(
                                'm-0 font-mono text-[13px] font-semibold tabular-nums',
                                outstandingVnd > 0 ? 'text-foreground' : 'text-emerald',
                              )}
                            >
                              {outstandingVnd > 0 ? formatCompactVnd(outstandingVnd) : 'Đã duyệt đủ'}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between text-[11.5px] text-muted-foreground">
                          <span>
                            Đã duyệt chi:{' '}
                            <strong className="font-mono font-medium text-emerald tabular-nums">
                              {formatCompactVnd(approvedVnd)}
                            </strong>
                          </span>
                          <span className="font-mono tabular-nums">Tổng: {formatCompactVnd(vendor.totalVnd)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber/20 dark:bg-amber/15">
                          <div
                            className="h-full rounded-full bg-emerald transition-[width] duration-300"
                            style={{ width: `${settledPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-border pt-3.5 text-[12.5px]">
              <div className="rounded-lg bg-emerald/10 px-2.5 py-2">
                <p className="m-0 text-[11.5px] text-muted-foreground">Đã duyệt chi</p>
                {loading ? (
                  <Skeleton className="mt-1 h-4 w-16" />
                ) : (
                  <p className="m-0 mt-0.5 font-mono font-semibold tabular-nums text-emerald">
                    {formatCompactVnd(approvedTotalVnd)}
                  </p>
                )}
              </div>
              <div className="rounded-lg bg-muted/60 px-2.5 py-2">
                <p className="m-0 text-[11.5px] text-muted-foreground">Còn phải trả / Chờ HĐ</p>
                {loading ? (
                  <Skeleton className="mt-1 h-4 w-16" />
                ) : (
                  <p className="m-0 mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                    {formatCompactVnd(pendingTotalVnd)}
                  </p>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Dual-Tab Buyer AP Action Queue: Review/Approve + Awaiting Vendor Invoices */}
        <Card style={wsStagger(220)} className="ws-stagger overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-amber" aria-hidden="true" />
                <h2 className="m-0 text-[15.5px] font-semibold text-foreground">
                  Theo dõi duyệt chi &amp; Hóa đơn đầu vào
                </h2>
              </div>
              <SlidingTabs<QueueTab>
                ariaLabel="Chuyển danh sách cần xử lý"
                value={queueTab}
                onChange={next => {
                  setUserPickedTab(true);
                  setQueueTab(next);
                }}
                items={[
                  { value: 'review', label: 'Cần duyệt chi & Rà soát', count: actionable.length },
                  { value: 'awaiting', label: 'Chờ NCC gửi hóa đơn đầu vào', count: awaitingInvoices.length },
                ]}
              />
            </div>

            <button
              type="button"
              onClick={() => onNavigate(queueTab === 'review' ? 'review-queue' : 'expenses?status=assigned')}
              className="group inline-flex cursor-pointer items-center gap-1 text-[13px] font-medium text-emerald transition-colors hover:underline"
            >
              <span>{queueTab === 'review' ? 'Mở hàng đợi rà soát' : 'Xem tất cả chờ hóa đơn'}</span>
              <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <TableRowsSkeleton rows={4} columns={7} />
          ) : activeRows.length === 0 ? (
            <EmptyState
              title={
                queueTab === 'review'
                  ? 'Chưa có hồ sơ chờ duyệt chi hoặc lệch dữ liệu'
                  : 'Không có khoản chi nào đang thiếu hóa đơn đầu vào'
              }
              description={
                queueTab === 'review'
                  ? awaitingInvoices.length > 0
                    ? `Hiện có ${awaitingInvoices.length} khoản chi đang chờ nhà cung cấp tải hóa đơn đầu vào. Chuyển sang tab bên cạnh để theo dõi.`
                    : 'Mọi hóa đơn đầu vào đã được đối chiếu gọn gàng. Bạn có thể tạo thêm khoản chi mới trong danh sách.'
                  : 'Toàn bộ khoản chi đã nhận được hóa đơn từ nhà cung cấp hoặc đã hoàn tất phê duyệt.'
              }
              action={
                queueTab === 'review' && awaitingInvoices.length > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setUserPickedTab(true);
                      setQueueTab('awaiting');
                    }}
                  >
                    <span>Xem {awaitingInvoices.length} khoản chờ NCC gửi HĐ</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => onNavigate('expenses?new=1')}>
                    <span>Tạo khoản chi mới</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )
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
                    <th className="px-4 py-3 font-medium">Hạn thanh toán</th>
                    <th className="px-4 py-3 text-right font-medium">Nghĩa vụ chi (VND)</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 text-right font-medium">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeRows.map(exp => {
                    const meta = EXPENSE_STATUS_META[exp.status];
                    const overdue = exp.status !== 'approved' && isPastDue(exp.dueDate);
                    return (
                      <tr
                        key={exp.id}
                        onClick={() => onNavigate(`expenses/${exp.id}`)}
                        className="group cursor-pointer transition-colors hover:bg-muted/50"
                      >
                        <td className="px-4 py-3 font-mono text-[13px] font-semibold text-foreground">{exp.code}</td>
                        <td className="px-4 py-3 font-medium text-foreground">{exp.title}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          <span className="block truncate">{exp.vendorName || exp.vendorId}</span>
                          {exp.vendorTaxCode && (
                            <span className="block font-mono text-[11.5px] text-muted-foreground/80">
                              MST {exp.vendorTaxCode}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[12.5px] tabular-nums">
                          {exp.dueDate ? (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                overdue ? 'font-semibold text-rose' : 'text-muted-foreground',
                              )}
                            >
                              <CalendarClock className="size-3.5" aria-hidden="true" />
                              <span>{formatDateVi(exp.dueDate)}</span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground/70">Chưa đặt hạn</span>
                          )}
                        </td>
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
