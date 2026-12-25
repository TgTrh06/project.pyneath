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
  EmptyState,
  ErrorMessage,
  Skeleton,
  SlowLoadingNotice,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { formatCompactVnd, formatDateVi, formatVnd } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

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
        title="Tổng quan Đối tác"
        subtitle={
          portal?.vendor
            ? `${portal.vendor.name} · MST ${portal.vendor.taxCode} · Kết nối với ${session.organizationName}`
            : `Cổng Nhà cung cấp kết nối với ${session.organizationName}`
        }
        badge={
          portal?.vendor && (
            <Badge variant="outline">Mã NCC: {portal.vendor.code}</Badge>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(Boolean(portal))} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>Làm mới</span>
            </Button>
            <Button size="sm" onClick={() => onNavigate('vendor-submit')}>
              <FileUp className="size-4" aria-hidden="true" />
              <span>Nộp nhanh &amp; Kiểm tra NĐ123</span>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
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
              <Card
                style={wsStagger(0)}
                onClick={() => onNavigate('vendor-submit')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Cần nộp / nộp lại</span>
                  <AlertTriangle className="size-4 text-amber" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tabular-nums text-foreground">
                  {kpis?.urgentActionCount ?? 0}
                </div>
                <p className="m-0 mt-1 text-[12.5px] text-muted-foreground">
                  Khoản chi đang chờ bạn tải hóa đơn
                </p>
              </Card>

              <Card
                style={wsStagger(40)}
                onClick={() => onNavigate('expenses')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Đang đối chiếu / duyệt</span>
                  <Clock className="size-4 text-pending" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tabular-nums text-foreground">
                  {kpis?.processingCount ?? 0}
                </div>
                <p className="m-0 mt-1 text-[12.5px] text-muted-foreground tabular-nums">
                  Giá trị chờ: {formatCompactVnd(kpis?.pendingTotalVnd ?? 0)}
                </p>
              </Card>

              <Card
                style={wsStagger(80)}
                onClick={() => onNavigate('vendor-statements')}
                className="ws-stagger card-interactive cursor-pointer p-4"
              >
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Đã phê duyệt thanh toán</span>
                  <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tabular-nums text-foreground">
                  {formatCompactVnd(kpis?.approvedTotalVnd ?? 0)}
                </div>
                <p className="m-0 mt-1 text-[12.5px] text-muted-foreground">
                  {kpis?.approvedCount ?? 0} / {kpis?.totalAssigned ?? 0} khoản đã duyệt
                </p>
              </Card>

              <Card style={wsStagger(120)} className="ws-stagger p-4">
                <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
                  <span>Đạt chuẩn ngay lần đầu</span>
                  <ShieldCheck className="size-4 text-emerald" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-[26px] font-bold tabular-nums text-foreground">
                  {kpis?.firstPassRatePct ?? 100}%
                </div>
                <p className="m-0 mt-1 text-[12.5px] text-muted-foreground">
                  Tỉ lệ bản v1 khớp 8 trường &amp; không có lỗi
                </p>
              </Card>
            </>
          )}
        </div>

        {/* 2-Column Partner Action Desk */}
        <div className="grid gap-5 lg:grid-cols-[1.2fr_minmax(0,1fr)]">
          {/* Urgent Tasks Requiring Upload */}
          <Card style={wsStagger(140)} className="ws-stagger flex flex-col p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-[16px] font-semibold text-foreground">Việc cần nộp ngay</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Ưu tiên các hồ sơ bị từ chối cần nộp lại và các khoản sắp tới hạn
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('expenses')}>
                <span>Xem tất cả</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            {urgent.length === 0 ? (
              <EmptyState
                title="Bạn đã nộp đủ toàn bộ hóa đơn được giao"
                description="Khi doanh nghiệp giao khoản chi mới hoặc yêu cầu bổ sung, hệ thống sẽ đẩy thông báo Quan trọng ngay lập tức."
                action={
                  <Button variant="outline" size="sm" onClick={() => onNavigate('vendor-statements')}>
                    <span>Xem lịch sử đối soát</span>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {urgent.map(exp => {
                  const meta = EXPENSE_STATUS_META[exp.status];
                  return (
                    <div
                      key={exp.id}
                      onClick={() => onNavigate(`expenses/${exp.id}`)}
                      className="group flex cursor-pointer items-center justify-between gap-3 py-3.5 transition-colors hover:bg-muted/40 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[12.5px] font-semibold text-foreground">
                            {exp.code}
                          </span>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </div>
                        <div className="truncate text-[14px] font-medium text-foreground">{exp.title}</div>
                        <div className="text-[12.5px] text-muted-foreground">
                          Dự kiến <strong className="font-mono text-foreground">{formatVnd(exp.expectedTotalVnd)}</strong>
                          {exp.dueDate ? ` · Hạn nộp ${formatDateVi(exp.dueDate)}` : ''}
                        </div>
                        {exp.decisionReason && (
                          <div className="text-[12.5px] text-rose">Lý do yêu cầu nộp lại: {exp.decisionReason}</div>
                        )}
                      </div>
                      <Button variant="outline" size="sm" className="shrink-0 gap-1">
                        <span>Nộp HĐ</span>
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
                <h2 className="m-0 text-[16px] font-semibold text-foreground">Hóa đơn nộp gần đây</h2>
                <p className="m-0 mt-0.5 text-[13px] text-muted-foreground">
                  Theo dõi kết quả đối chiếu từng phiên bản v1, v2
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('vendor-statements')}>
                <span>Đối soát</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            {recentHistory.length === 0 ? (
              <div className="my-auto flex flex-col items-center py-8 text-center text-[13.5px] text-muted-foreground">
                <Building2 className="mb-2 size-8 opacity-40" aria-hidden="true" />
                <span>Chưa có phiên bản hóa đơn nào được tải lên.</span>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentHistory.map(item => {
                  const meta = EXPENSE_STATUS_META[item.expenseStatus];
                  return (
                    <div
                      key={item.invoiceId}
                      onClick={() => onNavigate(`expenses/${item.expenseId}`)}
                      className="flex cursor-pointer items-center justify-between gap-3 py-3 transition-colors hover:bg-muted/40 first:pt-0 last:pb-0"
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
                          {formatVnd(item.extractedTotalVnd ?? item.expectedTotalVnd)}
                        </span>
                      </div>
                    </div>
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
