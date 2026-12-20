import { useState } from 'react';
import { FileUp, RefreshCw } from 'lucide-react';
import type { BundleStatus, ReconciliationBundleSummary } from '@pyneath/contracts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ErrorMessage,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { BUNDLE_STATUS_META, formatDateTimeVi, RISK_LEVEL_META } from '../../shared/lib/format';

const STATUS_FILTERS: Array<{ value: 'all' | BundleStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'needs_review', label: 'Cần rà soát OCR' },
  { value: 'discrepancy', label: 'Lệch 3 chiều' },
  { value: 'fraud_flagged', label: 'Cảnh báo gian lận' },
  { value: 'proposed_approval', label: 'Chờ Checker duyệt' },
  { value: 'approved', label: 'Đã duyệt' },
];

export function VendorBundlesPage({
  bundles,
  loading,
  error,
  onReload,
  onSelectBundle,
  onGoUpload,
}: {
  bundles: ReconciliationBundleSummary[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onSelectBundle: (id: string) => void;
  onGoUpload: () => void;
}) {
  const [filter, setFilter] = useState<'all' | BundleStatus>('all');
  const filtered = filter === 'all' ? bundles : bundles.filter(b => b.status === filter);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Hồ sơ đã nộp</h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Theo dõi trạng thái trích xuất, đối chiếu 3 chiều và lịch sử phiên bản chứng từ của bạn.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Làm mới danh sách hồ sơ"
            title="Làm mới danh sách hồ sơ"
            onClick={onReload}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button type="button" size="sm" onClick={onGoUpload}>
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nộp chứng từ mới</span>
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {STATUS_FILTERS.map(item => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value)}
            className={cn(
              'h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors',
              filter === item.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <ErrorMessage message={error} retry={onReload} />

      <Card className="overflow-hidden rounded-xl">
        <CardContent className="p-0">
          {loading ? (
            <p className="m-0 p-8 text-center text-sm text-muted-foreground">Đang tải danh sách hồ sơ…</p>
          ) : filtered.length === 0 ? (
            <div className="grid justify-items-center gap-3 p-10 text-center">
              <p className="m-0 text-sm text-muted-foreground">Chưa có bộ chứng từ nào trong bộ lọc này.</p>
              <Button type="button" size="sm" onClick={onGoUpload}>Nộp chứng từ đầu tiên</Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã hồ sơ</TableHead>
                  <TableHead>Số hóa đơn</TableHead>
                  <TableHead>Phiên bản</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Mức rủi ro</TableHead>
                  <TableHead>Cập nhật</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(bundle => {
                  const statusMeta = BUNDLE_STATUS_META[bundle.status];
                  const riskMeta = RISK_LEVEL_META[bundle.riskLevel];
                  return (
                    <TableRow
                      key={bundle.id}
                      data-testid={`vendor-bundle-${bundle.id}`}
                      onClick={() => onSelectBundle(bundle.id)}
                      className="cursor-pointer hover:bg-muted/50"
                    >
                      <TableCell className="font-mono font-semibold text-primary whitespace-nowrap tabular-nums">
                        {bundle.bundleCode}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-foreground whitespace-nowrap">
                        {bundle.invoiceNumber ?? 'Đang trích xuất'}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">v{bundle.version}</TableCell>
                      <TableCell>
                        <Badge variant={statusMeta.variant} dot>{statusMeta.label}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={riskMeta.variant}>{riskMeta.label}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {formatDateTimeVi(bundle.updatedAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
