import { useState } from 'react';
import { Download, Eye, Printer, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuditEvent, ChainVerifyResult } from '@pyneath/contracts';
import {
  downloadAuditExport,
  listAuditEvents,
  verifyAuditChain,
} from '../../shared/api/clients/admin';
import { useResource } from '../../shared/api/useResource';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  ErrorMessage,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import { formatDateTimeVi } from '../../shared/lib/format';

export function AdminAuditPage({ onNotice }: { onNotice: (text: string) => void }) {
  const eventsRes = useResource(listAuditEvents);
  const [query, setQuery] = useState('');
  const events = eventsRes.data?.events ?? [];
  const filtered = events.filter(e => `${e.action} ${e.actorId} ${e.actorRole} ${e.bundleId} ${JSON.stringify(e.payload)}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')));
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ChainVerifyResult | null>(null);
  const [verifyError, setVerifyError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);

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
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">
            Nhật ký kiểm toán
          </h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Tra cứu các lần trình, xác minh và quyết định theo người thực hiện và phiên bản hồ sơ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Làm mới nhật ký kiểm toán"
            title="Làm mới nhật ký kiểm toán"
            onClick={eventsRes.reload}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleVerify()}
            disabled={verifying}
            data-testid="verify-chain-btn"
            className="gap-1.5"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{verifying ? 'Đang kiểm chứng…' : 'Kiểm tra toàn vẹn chuỗi'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleExport('csv')}
            data-testid="export-csv-btn"
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleExport('json')}
            data-testid="export-json-btn"
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>JSON</span>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5">
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>In</span>
          </Button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-3"><Badge variant="secondary">{filtered.length} sự kiện</Badge><Input className="ml-auto max-w-sm" aria-label="Tìm sự kiện kiểm toán" placeholder="Tìm người, hồ sơ hoặc hành động…" value={query} onChange={e => setQuery(e.target.value)} /></div>
      <div className="grid gap-4">
        <ErrorMessage message={verifyError} />
        {verifyResult && (
          <Card
            data-testid="chain-verify-result"
            className={
              verifyResult.valid
                ? 'rounded-xl border-emerald-500/40 bg-emerald-500/8'
                : 'rounded-xl border-rose-500/40 bg-rose-500/8'
            }
          >
            <CardContent className="px-4 py-3 text-xs">
              <strong className={verifyResult.valid ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                {verifyResult.valid ? 'CHUỖI TOÀN VẸN HỢP LỆ' : 'CẢNH BÁO ĐỨT GÃY CHUỖI'}
              </strong>{' '}
              · Đã kiểm chứng <span className="font-mono font-semibold tabular-nums">{verifyResult.checkedCount}</span> bản ghi
              {verifyResult.headHash ? ` · Head Hash: ${verifyResult.headHash.slice(0, 16)}…` : ''}
              {verifyResult.brokenAtSeq !== null ? ` · Lỗi tại seq #${verifyResult.brokenAtSeq}` : ''}
            </CardContent>
          </Card>
        )}

        <ErrorMessage message={eventsRes.error} retry={eventsRes.reload} />

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Seq</TableHead>
              <TableHead>Hành động</TableHead>
              <TableHead>Vai trò</TableHead>
              <TableHead>Đối tượng</TableHead>
              <TableHead>Event Hash (SHA-256)</TableHead>
              <TableHead>Thời gian</TableHead>
              <TableHead className="text-right">Chi tiết</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(evt => (
              <TableRow key={evt.id}>
                <TableCell className="font-mono text-xs font-semibold tabular-nums">#{evt.seq}</TableCell>
                <TableCell className="font-mono text-xs text-primary">{evt.action}</TableCell>
                <TableCell><Badge variant="secondary">{evt.actorRole}</Badge></TableCell>
                <TableCell className="font-mono text-xs">{evt.targetType}:{evt.targetId.slice(0, 8)}</TableCell>
                <TableCell className="font-mono text-[11px] text-muted-foreground" title={evt.eventHash}>
                  {evt.eventHash.slice(0, 18)}…
                </TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                  {formatDateTimeVi(evt.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Xem chi tiết sự kiện ${evt.seq}`}
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => setSelectedEvent(evt)}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Payload</span>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {selectedEvent && (
        <Dialog
          title={`Sự kiện kiểm toán #${selectedEvent.seq}`}
          description={`${selectedEvent.action} · ${selectedEvent.actorRole} · ${formatDateTimeVi(selectedEvent.createdAt)}`}
          onClose={() => setSelectedEvent(null)}
        >
          <div className="grid gap-3 text-xs">
            <div className="grid gap-1 rounded-lg border border-border bg-muted/30 p-3 font-mono text-[11px] break-all">
              <div><strong className="text-foreground">prev_hash:</strong> {selectedEvent.prevHash}</div>
              <div><strong className="text-foreground">event_hash:</strong> {selectedEvent.eventHash}</div>
            </div>
            <div className="grid gap-1">
              <strong className="text-foreground">Căn cứ và nội dung sự kiện</strong>
              <pre
                tabIndex={0}
                className="m-0 max-h-72 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {JSON.stringify(selectedEvent.payload, null, 2)}
              </pre>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
