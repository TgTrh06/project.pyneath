import { useState } from 'react';
import type { BundleStatus, ReconciliationBundleSummary } from '@pyneath/contracts';
import { Badge, Button, Card, CardContent } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { BUNDLE_STATUS_META, formatDateTimeVi } from '../../shared/lib/format';

const FILTERS: Array<{ value: 'all' | BundleStatus; label: string }> = [
  { value: 'all', label: 'Tất cả cần theo dõi' },
  { value: 'discrepancy', label: 'Lệch 3 chiều' },
  { value: 'needs_review', label: 'Cần rà soát OCR' },
  { value: 'fraud_flagged', label: 'Cảnh báo gian lận' },
  { value: 'proposed_approval', label: 'Chờ phê duyệt' },
];

export function AccountantClarificationsPage({
  bundles,
  onSelectBundle,
}: {
  bundles: ReconciliationBundleSummary[];
  onSelectBundle: (id: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | BundleStatus>('all');
  const relevant = bundles.filter(b =>
    filter === 'all'
      ? b.status === 'discrepancy' ||
        b.status === 'needs_review' ||
        b.status === 'fraud_flagged' ||
        b.status === 'proposed_approval'
      : filter === 'proposed_approval' ? b.workflowState ? b.workflowState === 'awaiting_approval' : b.status === filter && !!b.proposedBy
        : filter === 'needs_review' && b.reviewRequiredCount !== undefined ? b.reviewRequiredCount > 0 : b.status === filter,
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6">
        <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Yêu cầu làm rõ với NCC</h1>
        <p className="mt-1 mb-0 text-sm text-muted-foreground">
          Theo dõi nhanh các bộ chứng từ đang cần trao đổi giải trình hoặc chờ Nhà cung cấp phản hồi.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map(item => (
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

      {relevant.length === 0 ? (
        <Card className="rounded-xl">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Hiện không có hồ sơ nào trong bộ lọc này.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {relevant.map(bundle => {
            const meta = BUNDLE_STATUS_META[bundle.status];
            return (
              <Card key={bundle.id} className="rounded-xl">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="font-mono text-sm text-foreground tabular-nums">
                        {bundle.bundleCode} · v{bundle.version}
                      </strong>
                      <Badge variant={meta.variant} dot>{bundle.workflowState === 'ready_to_submit' ? 'Sẵn sàng trình' : bundle.status === 'proposed_approval' && !bundle.proposedBy ? 'Chưa trình' : meta.label}</Badge>
                    </div>
                    <p className="m-0 mt-1 text-xs text-muted-foreground">
                      {bundle.vendorName ?? bundle.vendorTaxCode ?? 'NCC'} · HĐ: {bundle.invoiceNumber ?? 'Chưa trích xuất'} · Cập nhật {formatDateTimeVi(bundle.updatedAt)}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => onSelectBundle(bundle.id)}>
                    Mở hồ sơ &amp; giải trình
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
