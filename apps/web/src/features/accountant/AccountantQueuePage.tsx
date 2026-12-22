import { useQueueContext } from '../../shared/lib/queueContext';
import { AdaptiveFilterToolbar } from '../../shared/components/AdaptiveFilterToolbar';
import { matchesSearch, matchesWork, workGroup, workOptions } from '../../shared/lib/workFilters';
import { TruncatedText } from '../../shared/components/TruncatedText';
import { useMemo } from 'react';
import {
  ArrowRight, CircleCheck, CircleX, Clock3, Files, FileUp, Hourglass, Plus,
  RefreshCw, ScanText, ShieldAlert, ShieldCheck, TriangleAlert,
} from 'lucide-react';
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

const STATUS_ICONS = {
  uploaded: FileUp,
  processing: Hourglass,
  needs_review: ScanText,
  discrepancy: TriangleAlert,
  fraud_flagged: ShieldAlert,
  proposed_approval: Clock3,
  approved: CircleCheck,
  rejected: CircleX,
  overridden: ShieldCheck,
};


export function AccountantQueuePage({
  organizationName,
  contextKey = "p03:queue",
  confidenceThreshold,
  bundles,
  loading,
  error,
  onReload,
  onSelectBundle,
  onGoUpload,
}: {
  organizationName: string;
  contextKey?: string;
  confidenceThreshold: number;
  bundles: ReconciliationBundleSummary[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onSelectBundle: (id: string) => void;
  onGoUpload: () => void;
}) {
  const context = useQueueContext(contextKey, bundles, 'accountant', loading);
  const { query, setQuery } = context;
  const {work:statusFilter,setWork:setStatusFilter}=context;

  const kpis = useMemo(() => {
    const needsReview = bundles.filter(b => b.workReasons ? b.workReasons.includes('ocr_review') : b.status === 'needs_review').length;
    const issues = bundles.filter(b => b.workReasons ? b.workReasons.some(reason => reason === 'discrepancy' || reason === 'risk_verification') : b.status === 'discrepancy' || b.status === 'fraud_flagged').length;
    const pendingChecker = bundles.filter(b => workGroup(b, 'accountant') === 'awaiting_approval').length;
    return {
      total: bundles.length,
      needsReview,
      issues,
      pendingChecker,
    };
  }, [bundles]);

  const filtered = useMemo(() => bundles.filter(b => matchesWork(b, statusFilter, 'accountant') && matchesSearch(b, query)), [bundles, statusFilter, query]);

  const metrics = [
    { label: 'Tổng hồ sơ', count: kpis.total, Icon: Files, color: 'text-sidebar-foreground bg-sidebar' },
    { label: 'Cần xử lý', count: bundles.filter(b=>workGroup(b,'accountant')==='needs_action').length, Icon: ScanText, color: 'text-amber bg-amber-soft' },
    { label: 'Rủi ro cao', count: bundles.filter(b=>matchesWork(b,'risk','accountant')).length, Icon: TriangleAlert, color: 'text-rose bg-rose-soft' },
    { label: 'Chờ phê duyệt', count: kpis.pendingChecker, Icon: Clock3, color: 'text-pending bg-pending-soft' },
  ];

  return (
    <div className="@container mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 xl:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 aria-label="Hàng đợi đối chiếu (Maker)" className="m-0 text-2xl font-semibold tracking-tight text-foreground @2xl:text-[28px]">
            Hàng đợi đối chiếu
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
            <span className="[overflow-wrap:anywhere]">{organizationName}</span>
            <span aria-hidden="true" className="size-1 rounded-full bg-brass" />
            Ngưỡng OCR {Math.round(confidenceThreshold * 100)}%
          </p>
        </div>
        <div className="flex items-center gap-2 @max-lg:w-full">
          <Button
            variant="outline"
            size="icon"
            aria-label="Làm mới hàng đợi hồ sơ"
            title="Làm mới hàng đợi hồ sơ"
            onClick={onReload}
            loading={loading}
          >
            <RefreshCw className={cn('size-4', loading && 'motion-safe:animate-spin')} aria-hidden="true" />
          </Button>
          <Button data-testid="accountant-go-upload-btn" onClick={onGoUpload} className="gap-2 @max-lg:flex-1">
            <Plus className="size-[18px]" aria-hidden="true" />
            Tạo giao dịch mới
          </Button>
        </div>
      </div>

      <dl className="mb-6 grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        {metrics.map(({ label, count, Icon, color }, index) => (
          <div
            key={label}
            className={cn(
              'cursor-pointer focus-visible:ring-2 focus-visible:ring-ring relative isolate flex flex-col justify-between gap-2 overflow-hidden rounded-xl border p-3.5 shadow-panel @4xl:p-5',
              index === 0 ? 'border-sidebar-border bg-sidebar text-sidebar-foreground' : 'border-border bg-card',
            )}
          >
            {index === 0 && (
              <svg className="absolute inset-y-0 right-0 -z-10 h-full text-brass" viewBox="0 0 150 110" fill="none" aria-hidden="true">
                {Array.from({ length: 13 }, (_, i) => (
                  <path
                    key={i}
                    d="M0 130 Q24 78 56 88 T112 59 T180 2"
                    transform={`translate(${i * 4} ${i * 2 - 18})`}
                    stroke="currentColor"
                    strokeOpacity=".55"
                    strokeWidth=".9"
                  />
                ))}
              </svg>
            )}
            <dt className={cn('text-[13px] font-medium', index === 0 ? 'text-sidebar-muted' : 'text-muted-foreground')}>
              <button type="button" className="cursor-pointer after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring" onClick={()=>setStatusFilter(['all','needs_action','risk','awaiting_approval'][index])}>{label}</button>
            </dt>
            <dd className="flex items-center justify-between gap-1">
              <span className="text-[28px] leading-9 font-semibold tracking-tight tabular-nums">{loading ? '—' : count}</span>
              <span className={cn('grid size-9 place-items-center rounded-full', color)}>
                <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
              </span>
            </dd>
          </div>
        ))}
      </dl>

      {context.message && <p role="status" className="mb-2 text-xs text-muted-foreground">{context.message}</p>}
      <AdaptiveFilterToolbar bundles={bundles} role="accountant" value={statusFilter} onChange={setStatusFilter} query={query} onQueryChange={setQuery} loading={loading} searchLabel="Tìm kiếm hồ sơ đối chiếu" />

      <ErrorMessage message={error} retry={onReload} />
      {loading || filtered.length === 0 ? (
        <div role="status" className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {loading ? 'Đang tải hàng đợi đối chiếu…' : bundles.length===0?'Chưa có hồ sơ. Tạo giao dịch mới để bắt đầu.':'Không có hồ sơ khớp với bộ lọc hiện tại.'}
        </div>
      ) : (
        <Table aria-label="Hồ sơ đối chiếu" className="queue-table">
          <TableHeader>
            <TableRow>
              <TableHead>Mã hồ sơ</TableHead>
              <TableHead>Nhà cung cấp</TableHead>
              <TableHead>Số hóa đơn</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Rủi ro</TableHead>
              <TableHead className="text-right">Giá trị hóa đơn</TableHead>
              <TableHead>Cập nhật</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(bundle => {
              const status = BUNDLE_STATUS_META[bundle.status];
              const risk = RISK_LEVEL_META[bundle.riskLevel];
              const StatusIcon = STATUS_ICONS[bundle.status];
              return (
                <TableRow
                  key={bundle.id}
                  data-testid={`queue-bundle-${bundle.id}`}
                  onClick={() => (context.remember(bundle.id), onSelectBundle(bundle.id))}
                  className="cursor-pointer"
                >
                  <TableCell className="font-mono font-semibold text-primary">
                    {bundle.bundleCode} <span className="font-normal text-muted-foreground">v{bundle.version}</span>
                  </TableCell>
                  <TableCell className="font-medium"><TruncatedText lines={2} text={bundle.vendorName ?? bundle.vendorTaxCode ?? 'NCC'} /></TableCell>
                  <TableCell data-label="Số hóa đơn" className="font-mono">
                    <TruncatedText text={bundle.invoiceNumber ?? 'Đang trích xuất'} />
                  </TableCell>
                  <TableCell>
                    <Badge variant={bundle.status === 'discrepancy' ? 'destructive' : status.variant}>
                      {status.variant !== 'success' && status.variant !== 'pending' && (
                        <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {bundle.workflowState === 'ready_to_submit' ? 'Sẵn sàng trình' : bundle.status === 'proposed_approval' && !bundle.proposedBy ? 'Chưa trình' : status.label}
                    </Badge>
                    <div className="mt-1 max-w-44 truncate text-xs text-muted-foreground" title={(bundle.workReasons??[]).map(reason=>workOptions('accountant').find(o=>o.key===reason)?.label??reason).join(' · ')}>{(bundle.workReasons??[]).slice(0,2).map(reason=>workOptions('accountant').find(o=>o.key===reason)?.label??reason).join(' · ')}</div>
                  </TableCell>
                  <TableCell data-label="Rủi ro">
                    <span className={cn('text-xs font-medium',
                      risk.variant === 'destructive' ? 'text-rose' : risk.variant === 'chestnut' ? 'text-amber' : 'text-muted-foreground',
                    )}>{risk.label}</span>
                  </TableCell>
                  <TableCell data-label="Giá trị hóa đơn" className="text-right tabular-nums">
                    {formatVnd(bundle.invoiceTotalVnd)}
                  </TableCell>
                  <TableCell data-label="Cập nhật" className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTimeVi(bundle.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Mở đối chiếu ${bundle.bundleCode}`}
                      className="gap-1 px-2 text-primary hover:bg-accent"
                      onClick={e => {
                        e.stopPropagation();
                        (context.remember(bundle.id), onSelectBundle(bundle.id));
                      }}
                    >
                      Mở <ArrowRight className="size-3.5" aria-hidden="true" />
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
