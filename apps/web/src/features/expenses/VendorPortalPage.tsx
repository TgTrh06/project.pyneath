import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { VendorPortalResponse } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileUp,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  Badge,
  Button,
  Card,
  DueDateIndicator,
  EmptyState,
  ErrorMessage,
  KpiCard,
  Skeleton,
  SlowLoadingNotice,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { formatCompactVnd, formatVnd } from '../../shared/lib/format';
import { getExpenseStatusMeta } from './expenseStatus';

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

export function VendorPortalPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<VendorPortalResponse>(cacheOwner, 'vendor-portal');
  const [portal, setPortal] = useState<VendorPortalResponse | null>(cached ?? null);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await expensesApi.getVendorPortal();
        setPortal(res);
        writeViewCache(cacheOwner, 'vendor-portal', res);
      } catch (err) {
        const msg = (err as Error).message || 'Không thể tải tổng quan đối tác.';
        setError(msg);
        onNotice(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheOwner, onNotice],
  );

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'vendor-portal')));
  }, [cacheOwner, load]);

  const kpis = portal?.kpis;
  const urgent = portal?.urgentExpenses ?? [];
  const recentHistory = (portal?.invoiceHistory ?? []).slice(0, 6);

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="building"
        title={bi('Tổng quan Đối tác', 'Partner Overview')}
        subtitle={
          portal?.vendor
            ? `${portal.vendor.name} · ${bi('MST', 'Tax ID')} ${portal.vendor.taxCode} · ${bi('Kết nối với', 'Connected to')} ${session.organizationName}`
            : `${bi('Cổng Nhà cung cấp kết nối với', 'Vendor Portal connected to')} ${session.organizationName}`
        }
        badge={
          portal?.vendor && (
            <Badge variant="outline">
              {bi('Mã NCC', 'Vendor Code')}: {portal.vendor.code}
            </Badge>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(Boolean(portal))} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            <Button size="sm" onClick={() => onNavigate('vendor-submit')}>
              <FileUp className="size-4" aria-hidden="true" />
              <span>{bi('Nộp nhanh & Kiểm tra NĐ123', 'Quick Submit & NĐ123')}</span>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* 4 Partner KPI Tiles */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="space-y-2.5 p-4">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-3 w-36" />
              </Card>
            ))
          ) : (
            <>
              <KpiCard
                tone="primary"
                style={wsStagger(0)}
                className="ws-stagger"
                label={bi('Đã phê duyệt thanh toán', 'Approved for Payment')}
                value={formatCompactVnd(kpis?.approvedTotalVnd ?? 0, locale)}
                subtext={`${kpis?.approvedCount ?? 0} / ${kpis?.totalAssigned ?? 0} ${bi('khoản đã duyệt', 'approved')}`}
                icon={<CheckCircle2 className="size-4" />}
                onClick={() => onNavigate('vendor-statements')}
              />

              <KpiCard
                tone="indigo"
                style={wsStagger(40)}
                className="ws-stagger"
                label={bi('Đang đối chiếu / duyệt', 'In Verification / Review')}
                value={kpis?.processingCount ?? 0}
                subtext={`${bi('Giá trị chờ:', 'Pending value:')} ${formatCompactVnd(kpis?.pendingTotalVnd ?? 0, locale)}`}
                icon={<Clock className="size-4" />}
                onClick={() => onNavigate('expenses')}
              />

              <KpiCard
                tone="amber"
                style={wsStagger(80)}
                className="ws-stagger"
                label={bi('Đạt chuẩn ngay lần đầu', 'First-Pass Clean Rate')}
                value={`${kpis?.firstPassRatePct ?? 100}%`}
                subtext={bi('Tỉ lệ bản v1 khớp 8 trường & không có lỗi', 'Share of v1 uploads matching all 8 fields cleanly')}
                icon={<ShieldCheck className="size-4" />}
              />

              <KpiCard
                tone="rose"
                style={wsStagger(120)}
                className="ws-stagger"
                label={bi('Cần nộp / nộp lại', 'Action Required')}
                value={kpis?.urgentActionCount ?? 0}
                subtext={bi('Khoản chi đang chờ bạn tải hóa đơn', 'Assigned expenses awaiting your invoice upload')}
                icon={<AlertTriangle className="size-4" />}
                onClick={() => onNavigate('vendor-submit')}
              />
            </>
          )}
        </div>

        {/* 2-Column Partner Action Desk */}
        <div className="grid gap-5 lg:grid-cols-[1.2fr_minmax(0,1fr)]">
          {/* Urgent Tasks Requiring Upload */}
          <Card style={wsStagger(140)} className="ws-stagger flex flex-col p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-[16px] font-semibold text-foreground">
                  {bi('Việc cần nộp ngay', 'Urgent Submissions')}
                </h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  {bi(
                    'Ưu tiên các hồ sơ bị từ chối cần nộp lại và các khoản sắp tới hạn',
                    'Prioritizes rejected records needing re-upload and upcoming due dates',
                  )}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('expenses')}>
                <span>{bi('Xem tất cả', 'View all')}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            {loading ? (
              <div className="space-y-3 py-2" aria-busy="true">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 py-1">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-36" />
                      <Skeleton className="h-4 w-56 max-w-full" />
                    </div>
                    <Skeleton className="h-8 w-20 rounded-lg" />
                  </div>
                ))}
              </div>
            ) : urgent.length === 0 ? (
              <EmptyState
                title={bi('Bạn đã nộp đủ toàn bộ hóa đơn được giao', 'All assigned invoices have been submitted')}
                description={bi(
                  'Khi doanh nghiệp giao khoản chi mới hoặc yêu cầu bổ sung, hệ thống sẽ đẩy thông báo Quan trọng ngay lập tức.',
                  'When the buyer assigns a new expense or requests a re-upload, an important alert will arrive immediately.',
                )}
                action={
                  <Button variant="outline" size="sm" onClick={() => onNavigate('vendor-statements')}>
                    <span>{bi('Xem lịch sử đối soát', 'View statement history')}</span>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {urgent.map(exp => {
                  const meta = getExpenseStatusMeta(exp.status, locale);
                  return (
                    <div
                      key={exp.id}
                      className="group flex items-center justify-between gap-3 py-3.5 transition-colors hover:bg-muted/40 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[12.5px] font-semibold text-foreground">
                            {exp.code}
                          </span>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </div>
                        <div className="truncate text-[14px] font-medium text-foreground">{exp.title}</div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-muted-foreground">
                          <span>
                            {bi('Dự kiến', 'Expected')}{' '}
                            <strong className="font-mono text-foreground">
                              {formatVnd(exp.expectedTotalVnd, locale)}
                            </strong>
                          </span>
                          {exp.dueDate && (
                            <span className="inline-flex items-center gap-1">
                              <span aria-hidden="true">·</span>
                              <span>{bi('Hạn nộp', 'Due')}</span>
                              <DueDateIndicator dueDate={exp.dueDate} completed={exp.status === 'approved'} />
                            </span>
                          )}
                        </div>
                        {exp.decisionReason && (
                          <div className="text-[12.5px] text-rose">
                            {bi('Lý do yêu cầu nộp lại:', 'Re-upload reason:')} {exp.decisionReason}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0 gap-1"
                        onClick={() => onNavigate(`expenses/${exp.id}`)}
                      >
                        <span>{bi('Nộp HĐ', 'Submit')}</span>
                        <ArrowRight
                          className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Recent Submissions Feed */}
          <Card style={wsStagger(180)} className="ws-stagger flex flex-col p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-[16px] font-semibold text-foreground">
                  {bi('Hóa đơn nộp gần đây', 'Recent Submissions')}
                </h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  {bi(
                    'Theo dõi kết quả đối chiếu từng phiên bản v1, v2',
                    'Track verification status across invoice versions v1, v2',
                  )}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('vendor-statements')}>
                <span>{bi('Đối soát', 'Statements')}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            {loading ? (
              <div className="space-y-3 py-2" aria-busy="true">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 py-1">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3.5 w-44 max-w-full" />
                    </div>
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                ))}
              </div>
            ) : recentHistory.length === 0 ? (
              <div className="my-auto flex flex-col items-center py-8 text-center text-[13.5px] text-muted-foreground">
                <Building2 className="mb-2 size-8 opacity-40" aria-hidden="true" />
                <span>{bi('Chưa có phiên bản hóa đơn nào được tải lên.', 'No invoice versions uploaded yet.')}</span>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentHistory.map(item => {
                  const meta = getExpenseStatusMeta(item.expenseStatus, locale);
                  return (
                    <button
                      key={item.invoiceId}
                      type="button"
                      onClick={() => onNavigate(`expenses/${item.expenseId}`)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
                          <span className="font-mono text-[12.5px]">{item.expenseCode}</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                            v{item.version}
                          </span>
                        </div>
                        <div className="truncate text-[13px] text-muted-foreground">{item.filename}</div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
                          {formatVnd(item.extractedTotalVnd ?? item.expectedTotalVnd, locale)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}
