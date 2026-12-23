import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { BundleStatus, RiskLevel } from '@pyneath/contracts';
import { BUNDLE_STATUS_META, formatPct, RISK_LEVEL_META } from '../../lib/format';
import { Badge, Button } from '../ui';

export function BundleDetailHeader({
  bundleCode,
  version,
  status,
  statusLabel,
  riskLevel,
  subtitle,
  workflowState,
  proposedBy,
  fieldCorrectionRate,
  ocrEditedFieldsCount,
  ocrTotalFieldsCount,
  backLabel = 'Quay lại danh sách',
  onBack,
  actions,
  bottomActions = false,
}: {
  bundleCode: string;
  version: number;
  status: BundleStatus;
  statusLabel?: string;
  riskLevel: RiskLevel;
  subtitle?: string;
  workflowState?: string;
  proposedBy?: string | null;
  fieldCorrectionRate?: number | null;
  ocrEditedFieldsCount?: number;
  ocrTotalFieldsCount?: number;
  backLabel?: string;
  onBack: () => void;
  actions?: ReactNode;
  bottomActions?: boolean;
}) {
  const statusMeta = BUNDLE_STATUS_META[status];
  const riskMeta = RISK_LEVEL_META[riskLevel];

  return (
    <div className="sm:sticky sm:top-14 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/95 px-4 py-3  sm:px-6 no-print">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          data-testid="detail-back-btn"
          className="h-8 gap-1.5 px-2.5 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{backLabel}</span>
          <span className="sm:hidden">Quay lại</span>
        </Button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="m-0 font-mono text-sm font-bold text-foreground sm:text-base tabular-nums">
              {bundleCode} · v{version}
            </h1>
            <Badge variant={statusMeta.variant} dot>{statusLabel ?? (workflowState === 'ready_to_submit' ? 'Sẵn sàng trình' : workflowState === 'awaiting_approval' ? 'Chờ phê duyệt' : workflowState === 'needs_action' && status === 'proposed_approval' ? 'Cần xử lý' : status === 'proposed_approval' && !proposedBy ? 'Chưa trình' : statusMeta.label)}</Badge>
            <Badge variant={riskMeta.variant}>{riskMeta.label}</Badge>
            {fieldCorrectionRate !== undefined && (
              <Badge variant="outline" data-testid="field-correction-rate-badge">
                Tỷ lệ sửa OCR: {fieldCorrectionRate === null ? 'Chưa đủ dữ liệu' : formatPct(fieldCorrectionRate)}
                {typeof ocrTotalFieldsCount === 'number' && ocrTotalFieldsCount > 0
                  ? ` (${ocrEditedFieldsCount ?? 0}/${ocrTotalFieldsCount})`
                  : ''}
              </Badge>
            )}
          </div>
          {subtitle && (
            <p className="m-0 mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>

      {actions && (
        <div className={bottomActions ? "workspace-actions" : "flex flex-wrap items-center gap-2 max-sm:w-full"}>
          {actions}
        </div>
      )}
    </div>
  );
}
