import { RefreshCw } from 'lucide-react';
import { getPipelineMetrics } from '../../shared/api/clients/admin';
import { useResource } from '../../shared/api/useResource';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
} from '../../shared/components/ui';
import {
  BUNDLE_STATUS_META,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  MATCH_STATUS_META,
} from '../../shared/lib/format';

export function AdminMetricsPage() {
  const metricsRes = useResource(getPipelineMetrics);
  const metrics = metricsRes.data?.metrics;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Tổng quan vận hành</h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Theo dõi đối chiếu, hiệu chỉnh OCR và quyết định hiện hành. Giá trị đã thu hồi được loại khỏi tổng tiền phê duyệt.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Làm mới chỉ số pipeline"
          title="Làm mới chỉ số pipeline"
          onClick={metricsRes.reload}
          className="gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Làm mới</span>
        </Button>
      </div>

      <ErrorMessage message={metricsRes.error} retry={metricsRes.reload} />

      {metricsRes.loading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Đang tải chỉ số vận hành…
        </div>
      ) : metrics ? (
        <div className="grid gap-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="rounded-xl">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-muted-foreground">Tổng bộ chứng từ</div>
                <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">{metrics.totalBundles}</div>
              </CardContent>
            </Card>
            <Card className="rounded-xl">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-muted-foreground">Tỷ lệ Auto-Match</div>
                <div className="mt-1 font-mono text-2xl font-bold text-primary tabular-nums">{formatPct(metrics.autoMatchRate)}</div>
              </CardContent>
            </Card>
            <Card className="rounded-xl">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-muted-foreground">TB Sửa lỗi OCR</div>
                <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">{metrics.avgFieldCorrectionRate === null ? 'Chưa đủ dữ liệu' : formatPct(metrics.avgFieldCorrectionRate)}</div>
              </CardContent>
            </Card>
            <Card className="rounded-xl">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-muted-foreground">Cảnh báo gian lận</div>
                <div className="mt-1 font-mono text-2xl font-bold text-rose-700 dark:text-rose-300 tabular-nums">{metrics.fraudAlertsCount}</div>
              </CardContent>
            </Card>
            <Card className="rounded-xl">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-muted-foreground">Tổng giá trị đã duyệt</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {formatVnd(metrics.approvedTotalVnd)}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Phân bổ hàng đợi theo trạng thái</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {metrics.workflowCounts && <><Badge variant="outline">Sẵn sàng trình: {metrics.workflowCounts.readyToSubmit}</Badge><Badge variant="outline">Cần xử lý: {metrics.workflowCounts.needsAction}</Badge></>}
              {Object.entries(metrics.queueCounts).map(([status, count]) => {
                const meta = BUNDLE_STATUS_META[status as keyof typeof BUNDLE_STATUS_META];
                return (
                  <Badge key={status} variant={meta?.variant ?? 'secondary'}>
                    {meta?.label ?? status}: {count}
                  </Badge>
                );
              })}
            </CardContent>
          </Card>

          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Structured Pipeline Logs</CardTitle>
              <CardDescription>Chi tiết từng bước trích xuất, đối chiếu ngữ nghĩa và lá chắn gian lận.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {metrics.pipelineLogs.length === 0 ? (
                <p className="m-0 text-xs text-muted-foreground">Chưa có log pipeline nào.</p>
              ) : (
                metrics.pipelineLogs.map(log => (
                  <div key={log.bundleId} className="grid gap-2 rounded-lg border border-border bg-muted/15 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-foreground">{log.bundleCode}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant={MATCH_STATUS_META[log.overallStatus].variant}>
                          {MATCH_STATUS_META[log.overallStatus].label}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">{formatDateTimeVi(log.computedAt)}</span>
                      </div>
                    </div>
                    <div className="grid gap-1 font-mono text-[11px]">
                      {log.steps.map((step, i) => (
                        <div key={`${step.step}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
                          <span className="min-w-0 break-words">
                            [{step.status.toUpperCase()}] {step.step} — {step.detail}
                          </span>
                          <span className="shrink-0 text-muted-foreground tabular-nums">{step.durationMs}ms</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
