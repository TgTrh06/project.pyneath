import { useMemo, useState } from 'react';
import { ArrowRight, FilePlus2, RefreshCw, Search } from 'lucide-react';
import type { BundleStatus, ReconciliationBundleSummary } from '@pyneath/contracts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ErrorMessage,
  Input,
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
  formatPct,
  RISK_LEVEL_META,
} from '../../shared/lib/format';

const STATUS_FILTERS: Array<{ value: 'all' | BundleStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'proposed_approval', label: 'Chờ Checker duyệt' },
  { value: 'fraud_flagged', label: 'Cảnh báo gian lận' },
  { value: 'discrepancy', label: 'Lệch 3 chiều' },
  { value: 'approved', label: 'Đã duyệt' },
  { value: 'overridden', label: 'Đã duyệt ngoại lệ' },
  { value: 'rejected', label: 'Đã từ chối' },
];

export function AdminApprovalsPage({
  organizationName,
  bundles,
  loading,
  error,
  onReload,
  onSelectBundle,
  onGoUpload,
}: {
  organizationName: string;
  bundles: ReconciliationBundleSummary[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onSelectBundle: (id: string) => void;
  onGoUpload: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | BundleStatus>('all');
  const [query, setQuery] = useState('');

  const kpis = useMemo(() => {
    const pending = bundles.filter(b => b.status === 'proposed_approval').length;
    const fraud = bundles.filter(b => b.status === 'fraud_flagged').length;
    const approved = bundles.filter(b => b.status === 'approved' || b.status === 'overridden').length;
    return {
      pending,
      fraud,
      approved,
      total: bundles.length,
    };
  }, [bundles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bundles.filter(b => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.bundleCode.toLowerCase().includes(q) ||
        (b.invoiceNumber ?? '').toLowerCase().includes(q) ||
        (b.vendorName ?? '').toLowerCase().includes(q) ||
        (b.vendorTaxCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [bundles, statusFilter, query]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">
              Hồ sơ &amp; Phê duyệt (Admin)
            </h1>
            <Badge variant="secondary">{organizationName}</Badge>
          </div>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Toàn quyền doanh nghiệp: tạo giao dịch, rà soát OCR, trao đổi NCC và phê duyệt / ghi đè lưu vết SHA-256.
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

      {/* 4 KPI Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <p className="m-0 text-xs font-medium text-muted-foreground">Chờ Checker duyệt</p>
            <p className="mt-1 mb-0 font-mono text-2xl font-bold text-primary tabular-nums">{kpis.pending}</p>
          </CardContent>
        </Card>
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <p className="m-0 text-xs font-medium text-muted-foreground">Cảnh báo gian lận</p>
            <p className="mt-1 mb-0 font-mono text-2xl font-bold text-rose-700 dark:text-rose-300 tabular-nums">
              {kpis.fraud}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <p className="m-0 text-xs font-medium text-muted-foreground">Đã phê duyệt / Ngoại lệ</p>
            <p className="mt-1 mb-0 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {kpis.approved}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <p className="m-0 text-xs font-medium text-muted-foreground">Tổng hồ sơ</p>
            <p className="mt-1 mb-0 font-mono text-2xl font-bold text-foreground tabular-nums">{kpis.total}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc trạng thái kiểm duyệt">
          {STATUS_FILTERS.map(item => (
            <button
              key={item.value}
              type="button"
              onClick={() => setStatusFilter(item.value)}
              className={cn(
                'h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors',
                statusFilter === item.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Tìm mã hồ sơ, số HĐ, MST…"
            aria-label="Tìm kiếm hồ sơ kiểm duyệt"
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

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
        <Table>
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
                  onClick={() => onSelectBundle(bundle.id)}
                  className="cursor-pointer hover:bg-muted/50"
                >
                  <TableCell className="font-mono text-xs font-semibold text-primary whitespace-nowrap tabular-nums">
                    {bundle.bundleCode} · v{bundle.version}
                  </TableCell>
                  <TableCell className="max-w-52 truncate text-xs font-medium text-foreground">
                    {bundle.vendorName ?? bundle.vendorTaxCode ?? 'NCC'}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-foreground whitespace-nowrap">
                    {bundle.invoiceNumber ?? '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusMeta.variant} dot>{statusMeta.label}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={riskMeta.variant}>{riskMeta.label}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatPct(bundle.fieldCorrectionRate)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                    {formatDateTimeVi(bundle.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 px-2.5 text-[11px]"
                      onClick={e => {
                        e.stopPropagation();
                        onSelectBundle(bundle.id);
                      }}
                    >
                      <span>Kiểm duyệt</span>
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
