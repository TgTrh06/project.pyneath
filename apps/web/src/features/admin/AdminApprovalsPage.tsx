import { useQueueContext } from '../../shared/lib/queueContext';
import { AdaptiveFilterToolbar } from '../../shared/components/AdaptiveFilterToolbar';
import { matchesSearch, matchesWork, workGroup, workOptions } from '../../shared/lib/workFilters';
import { TruncatedText } from '../../shared/components/TruncatedText';
import { useMemo } from 'react';
import { ArrowRight, FilePlus2, RefreshCw } from 'lucide-react';
import type { ReconciliationBundleSummary } from '@pyneath/contracts';
import {
  Badge,
  Button,
  ErrorMessage,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import {
  BUNDLE_STATUS_META,
  formatDateTimeVi,
  formatVnd,
  RISK_LEVEL_META,
} from '../../shared/lib/format';


export function AdminApprovalsPage({
  organizationName,
  contextKey = "p03:queue",
  bundles,
  loading,
  error,
  onReload,
  onSelectBundle,
  onGoUpload,
}: {
  organizationName: string;
  contextKey?: string;
  bundles: ReconciliationBundleSummary[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onSelectBundle: (id: string) => void;
  onGoUpload: () => void;
}) {
  const context = useQueueContext(contextKey, bundles, 'admin', loading);
  const { query, setQuery } = context;
  const {work,setWork}=context;

  const kpis = { pending: bundles.filter(b => workGroup(b, 'admin') === 'awaiting_approval').length, fraud: bundles.filter(b => matchesWork(b, 'risk', 'admin')).length };
  const filtered = useMemo(() => bundles.filter(b => matchesWork(b, work, 'admin') && matchesSearch(b, query)), [bundles, work, query]);

  return (
    <div className="@container mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="m-0 text-2xl font-semibold tracking-tight text-foreground">
              Hồ sơ giao dịch
            </h1>
            <Badge variant="secondary">{organizationName}</Badge>
          </div>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Theo dõi, xử lý và phê duyệt chứng từ của doanh nghiệp.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Làm mới hàng đợi kiểm duyệt"
            title="Làm mới hàng đợi kiểm duyệt"
            onClick={onReload}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="sm"
            data-testid="admin-go-upload-btn"
            onClick={onGoUpload}
            className="gap-1.5"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tạo giao dịch mới</span>
          </Button>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['all', 'Tổng hồ sơ', bundles.length],
          ['needs_action', 'Cần xử lý', bundles.filter(b => workGroup(b, 'admin') === 'needs_action').length],
          ['awaiting_approval', 'Chờ duyệt', kpis.pending],
          ['risk', 'Rủi ro cao', kpis.fraud],
        ].map(([key, label, count], i) => (
          <button key={key} type="button" aria-pressed={work === key} onClick={() => { setWork(String(key)); }}
            className={cn('rounded-xl border p-4 text-left cursor-pointer', i === 0 ? 'border-sidebar-border bg-sidebar text-sidebar-foreground' : 'border-border bg-card text-foreground')}>
            <span className="block text-xs">{label}</span>
            <span className="mt-2 block font-mono text-2xl font-semibold">{loading ? '—' : count}</span>
          </button>
        ))}
      </div>
      {context.message && <p role="status" className="mb-2 text-xs text-muted-foreground">{context.message}</p>}
      <AdaptiveFilterToolbar bundles={bundles} role="admin" value={work} onChange={setWork} query={query} onQueryChange={setQuery} loading={loading} searchLabel="Tìm kiếm hồ sơ kiểm duyệt" />

      <ErrorMessage message={error} retry={onReload} />

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Đang tải hàng đợi phê duyệt…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Không có bộ chứng từ nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <Table className="queue-table" aria-label="Hồ sơ giao dịch">
          <TableHeader>
            <TableRow>
              <TableHead>Mã hồ sơ</TableHead>
              <TableHead>Nhà cung cấp</TableHead>
              <TableHead>Số hóa đơn</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Mức rủi ro</TableHead>
              <TableHead className="text-right">Sửa OCR</TableHead>
              <TableHead>Cập nhật</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(bundle => {
              const statusMeta = BUNDLE_STATUS_META[bundle.status];
              const riskMeta = RISK_LEVEL_META[bundle.riskLevel];
              return (
                <TableRow
                  key={bundle.id}
                  data-testid={`admin-bundle-${bundle.id}`}
                  onClick={() => (context.remember(bundle.id), onSelectBundle(bundle.id))}
                  className="cursor-pointer hover:bg-muted/50"
                >
                  <TableCell className="font-mono text-xs font-semibold text-primary tabular-nums">
                    {bundle.bundleCode} · v{bundle.version}
                  </TableCell>
                  <TableCell className="max-w-52 text-xs font-medium text-foreground">
                    <TruncatedText lines={2} text={bundle.vendorName ?? bundle.vendorTaxCode ?? 'NCC'} />
                  </TableCell>
                  <TableCell data-label="Số hóa đơn" className="font-mono text-xs">
                    <TruncatedText text={bundle.invoiceNumber ?? '—'} />
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusMeta.variant} dot>{bundle.workflowState === 'ready_to_submit' ? 'Sẵn sàng trình' : bundle.status === 'proposed_approval' && !bundle.proposedBy ? 'Chưa trình' : statusMeta.label}</Badge>
                  </TableCell>
                  <TableCell data-label="Rủi ro">
                    <Badge variant={riskMeta.variant}>{riskMeta.label}</Badge>
                  </TableCell>
                  <TableCell data-label="Sửa OCR" className="text-right font-mono text-xs tabular-nums">
                    {formatVnd(bundle.invoiceTotalVnd)}
                  </TableCell>
                  <TableCell data-label="Cập nhật" className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTimeVi(bundle.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1 px-2 text-xs"
                      onClick={e => {
                        e.stopPropagation();
                        (context.remember(bundle.id), onSelectBundle(bundle.id));
                      }}
                    >
                      <span>Mở</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
