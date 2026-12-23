import { vendorStatusLabel } from '../../shared/lib/format';
import type { ReconciliationBundleSummary } from '@pyneath/contracts';
import { Badge, Button, Card, CardContent } from '../../shared/components/ui';
import { BUNDLE_STATUS_META, formatDateTimeVi } from '../../shared/lib/format';

export function VendorClarificationsPage({
  bundles,
  onSelectBundle,
}: {
  bundles: ReconciliationBundleSummary[];
  onSelectBundle: (id: string) => void;
}) {
  const needsAction = bundles.filter(
    b => b.status === 'discrepancy' || b.status === 'needs_review' || b.status === 'fraud_flagged',
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6">
        <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Yêu cầu giải trình</h1>
        <p className="mt-1 mb-0 text-sm text-muted-foreground">
          Các bộ chứng từ đang cần phản hồi làm rõ hoặc nộp bổ sung phiên bản mới (v2).
        </p>
      </div>

      {needsAction.length === 0 ? (
        <Card className="rounded-xl">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Hiện không có hồ sơ nào cần giải trình khẩn.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {needsAction.map(bundle => {
            const meta = BUNDLE_STATUS_META[bundle.status];
            return (
              <Card key={bundle.id} className="rounded-xl">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="font-mono text-sm text-foreground">
                        {bundle.bundleCode} · v{bundle.version}
                      </strong>
                      <Badge variant={meta.variant} dot>{vendorStatusLabel(bundle.status)}</Badge>
                    </div>
                    <p className="m-0 mt-1 text-xs text-muted-foreground">
                      HĐ: {bundle.invoiceNumber ?? 'Chưa trích xuất'} · Cập nhật {formatDateTimeVi(bundle.updatedAt)}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => onSelectBundle(bundle.id)}>
                    Mở trao đổi &amp; xử lý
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
