import { useState } from 'react';
import type { ChainVerifyResult } from '@pyneath/contracts';
import {
  downloadAuditExport,
  getPipelineMetrics,
  listAuditEvents,
  verifyAuditChain,
} from '../../shared/api/clients/admin';
import { useResource } from '../../shared/api/useResource';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import {
  BUNDLE_STATUS_META,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  MATCH_STATUS_META,
} from '../../shared/lib/format';

export function AdminAuditTrailTab({ onNotice }: { onNotice: (text: string) => void }) {
  const eventsRes = useResource(listAuditEvents);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ChainVerifyResult | null>(null);
  const [verifyError, setVerifyError] = useState('');

  const handleVerify = async () => {
    if (verifying) return;
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await verifyAuditChain();
      setVerifyResult(res.result);
      onNotice(
        res.result.valid
          ? `Chuỗi băm SHA-256 toàn vẹn (${res.result.checkedCount} sự kiện).`
          : `Phát hiện đứt gãy chuỗi băm tại seq=${res.result.brokenAtSeq}.`,
      );
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Không thể kiểm tra chuỗi băm.');
    } finally {
      setVerifying(false);
    }
  };

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const content = await downloadAuditExport(format);
      const blob = new Blob([content], {
        type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pyneath-audit-trail.${format}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotice(`Đã tải nhật ký kiểm toán (${format.toUpperCase()}).`);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể xuất tệp kiểm toán.');
    }
  };

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm">Nhật ký Kiểm toán Chuỗi băm SHA-256</CardTitle>
              <CardDescription>
                Mỗi hành động đều băm liên kết prev_hash → event_hash để chống sửa xóa dữ liệu lịch sử.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void handleVerify()}
                disabled={verifying}
                data-testid="verify-chain-btn"
              >
                <StaticIcon name="shield" size={14} className="mr-1.5" />
                <span>{verifying ? 'Đang kiểm chứng…' : 'Kiểm tra toàn vẹn chuỗi'}</span>
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => void handleExport('csv')} data-testid="export-csv-btn">
                <StaticIcon name="download" size={13} className="mr-1" />
                <span>CSV</span>
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => void handleExport('json')} data-testid="export-json-btn">
                <StaticIcon name="download" size={13} className="mr-1" />
                <span>JSON</span>
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
                <StaticIcon name="printer" size={13} className="mr-1" />
                <span>In báo cáo</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3">
          <ErrorMessage message={verifyError} />
          {verifyResult && (
            <div
              data-testid="chain-verify-result"
              className={`rounded-[2px] border px-3.5 py-2.5 text-xs ${
                verifyResult.valid
                  ? 'border-primary/40 bg-primary/10 text-foreground'
                  : 'border-destructive/40 bg-destructive/10 text-destructive'
              }`}
            >
              <strong>
                {verifyResult.valid ? 'CHUỖI TOÀN VẸN HỢP LỆ' : 'CẢNH BÁO ĐỨT GÃY CHUỖI'}
              </strong>{' '}
              · Đã kiểm chứng {verifyResult.checkedCount} bản ghi
              {verifyResult.headHash ? ` · Head Hash: ${verifyResult.headHash.slice(0, 16)}…` : ''}
              {verifyResult.brokenAtSeq !== null ? ` · Lỗi tại seq #${verifyResult.brokenAtSeq}` : ''}
            </div>
          )}

          <ErrorMessage message={eventsRes.error} retry={eventsRes.reload} />
          <div
            tabIndex={0}
            className="overflow-x-auto rounded-[2px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14">Seq</TableHead>
                  <TableHead>Hành động</TableHead>
                  <TableHead>Vai trò</TableHead>
                  <TableHead>Đối tượng</TableHead>
                  <TableHead>Event Hash (SHA-256)</TableHead>
                  <TableHead>Thời gian</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(eventsRes.data?.events ?? []).map(evt => (
                  <TableRow key={evt.id}>
                    <TableCell className="font-mono text-xs font-semibold">#{evt.seq}</TableCell>
                    <TableCell className="font-mono text-xs text-primary">{evt.action}</TableCell>
                    <TableCell><Badge variant="secondary">{evt.actorRole}</Badge></TableCell>
                    <TableCell className="font-mono text-xs">{evt.targetType}:{evt.targetId.slice(0, 8)}</TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground" title={evt.eventHash}>
                      {evt.eventHash.slice(0, 18)}…
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateTimeVi(evt.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminMetricsTab() {
  const metricsRes = useResource(getPipelineMetrics);
  const metrics = metricsRes.data?.metrics;

  return (
    <div className="grid gap-4">
      <ErrorMessage message={metricsRes.error} retry={metricsRes.reload} />
      {metricsRes.loading ? (
        <p className="text-xs text-muted-foreground">Đang tải chỉ số vận hành…</p>
      ) : metrics ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] text-muted-foreground">Tổng bộ chứng từ</div>
                <div className="mt-1 font-mono text-2xl font-bold text-foreground">{metrics.totalBundles}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] text-muted-foreground">Tỷ lệ Auto-Match</div>
                <div className="mt-1 font-mono text-2xl font-bold text-primary">{formatPct(metrics.autoMatchRate)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] text-muted-foreground">TB Sửa lỗi OCR</div>
                <div className="mt-1 font-mono text-2xl font-bold text-foreground">{formatPct(metrics.avgFieldCorrectionRate)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] text-muted-foreground">Cảnh báo gian lận</div>
                <div className="mt-1 font-mono text-2xl font-bold text-destructive">{metrics.fraudAlertsCount}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] text-muted-foreground">Tổng giá trị đã duyệt</div>
                <div className="mt-1 font-mono text-lg font-bold text-primary">{formatVnd(metrics.approvedTotalVnd)}</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Phân bổ hàng đợi theo trạng thái</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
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

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Structured Pipeline Logs</CardTitle>
              <CardDescription>Chi tiết từng bước trích xuất, đối chiếu ngữ nghĩa và lá chắn gian lận.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {metrics.pipelineLogs.length === 0 ? (
                <p className="m-0 text-xs text-muted-foreground">Chưa có log pipeline nào.</p>
              ) : (
                metrics.pipelineLogs.map(log => (
                  <div key={log.bundleId} className="grid gap-2 rounded-[2px] border border-border p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{log.bundleCode}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant={MATCH_STATUS_META[log.overallStatus].variant}>
                          {MATCH_STATUS_META[log.overallStatus].label}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">{formatDateTimeVi(log.computedAt)}</span>
                      </div>
                    </div>
                    <div className="grid gap-1 font-mono text-[11px]">
                      {log.steps.map((step, i) => (
                        <div key={`${step.step}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] bg-muted/25 px-2.5 py-1">
                          <span>
                            [{step.status.toUpperCase()}] {step.step} — {step.detail}
                          </span>
                          <span className="text-muted-foreground">{step.durationMs}ms</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
