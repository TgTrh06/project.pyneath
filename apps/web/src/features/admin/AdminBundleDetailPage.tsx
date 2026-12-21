import { useMemo, useState } from 'react';
import { Check, FileUp, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  OcrBoundingBox,
  ReconciliationBundleDetail,
  ReconciliationBundleSummary,
} from '@pyneath/contracts';
import { submitCheckerDecision } from '../../shared/api/clients/reconciliation';
import { BundleDetailHeader } from '../../shared/components/documents/BundleDetailHeader';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
import { BundleClarificationPanel } from '../../shared/components/reconciliation/BundleClarificationPanel';
import { OcrInlineEditorCard } from '../../shared/components/reconciliation/OcrInlineEditorCard';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  ErrorMessage,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import {
  BUNDLE_STATUS_META,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  FRAUD_CODE_LABELS,
  MATCH_STATUS_META,
  SEMANTIC_STATUS_LABELS,
} from '../../shared/lib/format';

type AdminDetailTab = 'match' | 'ocr' | 'clarify' | 'decision';

export function AdminBundleDetailPage({
  detail,
  loading,
  error,
  confidenceThreshold,
  onBack,
  onResubmit,
  onReloadDetail,
  onUpdated,
  onReloadList,
  onNotice,
}: {
  detail: ReconciliationBundleDetail | null;
  loading: boolean;
  error: string;
  confidenceThreshold: number;
  onBack: () => void;
  onResubmit: (bundle: ReconciliationBundleSummary) => void;
  onReloadDetail: () => void;
  onUpdated: (bundle: ReconciliationBundleDetail) => void;
  onReloadList: () => void;
  onNotice: (text: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminDetailTab>('match');
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [decisionModal, setDecisionModal] = useState<'reject' | 'override' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  const lowConfidenceKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const doc of detail?.documents ?? []) {
      for (const box of doc.boundingBoxes) {
        if (box.needsReview || box.confidence < confidenceThreshold) {
          keys.add(box.fieldKey);
        }
      }
    }
    return keys;
  }, [detail?.documents, confidenceThreshold]);

  const handleSelectOcrBox = (fieldKey: string, _box: OcrBoundingBox) => {
    setSelectedFieldKey(fieldKey);
    setActiveTab('ocr');
  };

  const executeDecision = async (decision: 'approve' | 'reject' | 'override', reason: string) => {
    if (!detail || deciding) return;
    if (decision !== 'approve' && reason.trim().length < 5) {
      setDecisionError('Bắt buộc nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setDeciding(true);
    setDecisionError('');
    try {
      const res = await submitCheckerDecision(detail.id, { decision, reason: reason.trim() });
      onUpdated(res.bundle);
      setDecisionModal(null);
      setDecisionReason('');
      onReloadList();
      onNotice(
        decision === 'approve'
          ? 'Admin đã phê duyệt bộ chứng từ.'
          : decision === 'reject'
            ? 'Admin đã từ chối bộ chứng từ.'
            : 'Admin đã ghi đè ngoại lệ (Override).',
      );
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Không thể ghi nhận quyết định.');
    } finally {
      setDeciding(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <p className="text-sm text-muted-foreground">Đang tải hồ sơ kiểm duyệt…</p>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto grid w-full max-w-4xl gap-4 px-4 py-8 sm:px-6">
        <ErrorMessage message={error || 'Không tìm thấy bộ chứng từ.'} />
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="w-fit">
          Quay lại danh sách
        </Button>
      </div>
    );
  }

  const isFinal = ['approved', 'rejected', 'overridden'].includes(detail.status);
  const canNormalApprove = !isFinal && detail.status !== 'fraud_flagged';

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <BundleDetailHeader
        bundleCode={detail.bundleCode}
        version={detail.version}
        status={detail.status}
        riskLevel={detail.riskLevel}
        subtitle={`NCC: ${detail.vendorName ?? detail.vendorTaxCode ?? '—'} · Tổng HĐ: ${formatVnd(detail.matchResult?.threeWaySummary.invoiceTotalVnd)}`}
        fieldCorrectionRate={detail.fieldCorrectionRate}
        ocrEditedFieldsCount={detail.ocrEditedFieldsCount}
        ocrTotalFieldsCount={detail.ocrTotalFieldsCount}
        backLabel="Hồ sơ & Phê duyệt"
        onBack={onBack}
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onResubmit(detail)}
              data-testid="admin-resubmit-btn"
              className="h-8 gap-1.5 text-xs"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Nộp lại v{detail.version + 1}</span>
              <span className="sm:hidden">v{detail.version + 1}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={deciding || !canNormalApprove}
              data-testid="checker-approve-btn"
              onClick={() => void executeDecision('approve', '')}
              className="h-8 gap-1.5 text-xs"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Phê duyệt</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deciding || isFinal}
              data-testid="checker-override-btn"
              onClick={() => {
                setDecisionError('');
                setDecisionReason('');
                setDecisionModal('override');
              }}
              className="h-8 text-xs"
            >
              Ghi đè ngoại lệ
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={deciding || isFinal}
              data-testid="checker-reject-btn"
              onClick={() => {
                setDecisionError('');
                setDecisionReason('');
                setDecisionModal('reject');
              }}
              className="h-8 text-xs"
            >
              Từ chối
            </Button>
          </>
        }
      />

      {decisionError && (
        <div className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6">
          <ErrorMessage message={decisionError} />
        </div>
      )}

      {/* Split-Pane 50/50 */}
      <div className="mx-auto grid w-full max-w-[1600px] items-start gap-5 px-4 py-5 sm:px-6 xl:grid-cols-2">
        {/* Left Sticky Document Viewer */}
        <div className="min-w-0 xl:sticky xl:top-[128px]">
          <Card className="rounded-xl">
            <CardContent className="p-4">
              <XmlPdfPreviewer
                documents={detail.documents}
                confidenceThreshold={confidenceThreshold}
                selectedFieldKey={selectedFieldKey}
                onSelectOcrField={handleSelectOcrBox}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Unified 4-Tab Inspector */}
        <div className="grid min-w-0 content-start gap-4">
          <div
            role="tablist"
            aria-label="Khu vực xử lý và kiểm duyệt hồ sơ"
            className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/60 p-1 sm:grid-cols-4"
          >
            <button
              type="button"
              role="tab"
              data-testid="admin-inspector-tab-match"
              aria-selected={activeTab === 'match'}
              onClick={() => setActiveTab('match')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'match'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="truncate">Đối chiếu</span>
              {(detail.matchResult?.fraudFindings.length ?? 0) > 0 && (
                <Badge variant="destructive" className="h-4 px-1.5 text-[10px]">
                  {detail.matchResult!.fraudFindings.length}
                </Badge>
              )}
            </button>
            <button
              type="button"
              role="tab"
              data-testid="admin-inspector-tab-ocr"
              aria-selected={activeTab === 'ocr'}
              onClick={() => setActiveTab('ocr')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'ocr'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="truncate">Hiệu chỉnh OCR</span>
              {lowConfidenceKeys.size > 0 && (
                <Badge variant="chestnut" className="h-4 px-1.5 text-[10px]">
                  {lowConfidenceKeys.size}
                </Badge>
              )}
            </button>
            <button
              type="button"
              role="tab"
              data-testid="admin-inspector-tab-clarify"
              aria-selected={activeTab === 'clarify'}
              onClick={() => setActiveTab('clarify')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'clarify'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="truncate">Giải trình &amp; AI</span>
              {detail.clarifications.length > 0 && (
                <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                  {detail.clarifications.length}
                </Badge>
              )}
            </button>
            <button
              type="button"
              role="tab"
              data-testid="admin-inspector-tab-decision"
              aria-selected={activeTab === 'decision'}
              onClick={() => setActiveTab('decision')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'decision'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="truncate">Quyết định</span>
            </button>
          </div>

          {activeTab === 'match' && (
            <div className="grid gap-4">
              {detail.matchResult && detail.matchResult.fraudFindings.length > 0 && (
                <Card className="rounded-xl border-rose-500/40" data-testid="fraud-shield-card">
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      <CardTitle className="text-sm text-rose-700 dark:text-rose-300">
                        Cảnh báo gian lận ({detail.matchResult.fraudFindings.length})
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-xs">
                    {detail.matchResult.fraudFindings.map((flag, i) => (
                      <div key={`${flag.code}-${i}`} className="rounded-lg border border-rose-500/35 bg-rose-500/8 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-rose-700 dark:text-rose-300">{flag.titleVi}</strong>
                          <Badge variant="destructive">{FRAUD_CODE_LABELS[flag.code] ?? flag.code}</Badge>
                        </div>
                        <p className="m-0 mt-1 text-foreground">{flag.detailVi}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              <Card className="rounded-xl" data-testid="three-way-match-card">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">Kết quả đối chiếu 3 chiều</CardTitle>
                    {detail.matchResult && (
                      <Badge variant={MATCH_STATUS_META[detail.matchResult.overallStatus].variant} dot>
                        {MATCH_STATUS_META[detail.matchResult.overallStatus].label}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="grid gap-3 text-xs">
                  {!detail.matchResult ? (
                    <p className="m-0 text-muted-foreground">Chưa có kết quả đối chiếu.</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="text-[11px] text-muted-foreground">Tổng PO</div>
                          <div className="mt-1 font-mono font-semibold tabular-nums">
                            {formatVnd(detail.matchResult.threeWaySummary.poTotalVnd)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="text-[11px] text-muted-foreground">Tổng Hóa đơn</div>
                          <div className="mt-1 font-mono font-semibold tabular-nums">
                            {formatVnd(detail.matchResult.threeWaySummary.invoiceTotalVnd)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="text-[11px] text-muted-foreground">Chênh lệch</div>
                          <div className="mt-1 font-mono font-semibold tabular-nums">
                            {formatVnd(detail.matchResult.threeWaySummary.totalDeltaVnd)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="text-[11px] text-muted-foreground">Dòng khớp</div>
                          <div className="mt-1 font-mono font-semibold text-primary tabular-nums">
                            {detail.matchResult.threeWaySummary.matchedLinesCount}/{detail.matchResult.threeWaySummary.totalLinesCount}
                          </div>
                        </div>
                      </div>

                      {detail.matchResult.discrepancies.length > 0 && (
                        <div className="grid gap-1.5">
                          <strong className="text-foreground">Sai lệch phát hiện:</strong>
                          {detail.matchResult.discrepancies.map((d, idx) => (
                            <div key={`${d.code}-${idx}`} className="rounded-lg border border-amber-500/35 bg-amber-500/8 px-3 py-2">
                              <div className="flex justify-between font-mono text-[11px]">
                                <span className="font-semibold text-amber-900 dark:text-amber-300">{d.field}</span>
                                <span className="text-muted-foreground">{d.withinTolerance ? 'Trong dung sai' : 'Vượt dung sai'}</span>
                              </div>
                              <p className="mt-0.5 mb-0 text-foreground">{d.messageVi}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {detail.matchResult.semanticMatches.length > 0 && (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Dòng HĐ</TableHead>
                              <TableHead>Điểm ngữ nghĩa</TableHead>
                              <TableHead>Trạng thái</TableHead>
                              <TableHead>Giải thích AI</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {detail.matchResult.semanticMatches.map(m => (
                              <TableRow key={m.invoiceLineNo}>
                                <TableCell className="font-mono text-xs tabular-nums">#{m.invoiceLineNo} → PO #{m.poLineNo ?? '—'}</TableCell>
                                <TableCell className="font-mono text-xs font-semibold tabular-nums">{formatPct(m.similarityScore)}</TableCell>
                                <TableCell>
                                  <Badge variant={m.status === 'matched' ? 'success' : m.status === 'partial' ? 'chestnut' : 'destructive'}>
                                    {SEMANTIC_STATUS_LABELS[m.status] ?? m.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">{m.explanationVi}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === 'ocr' && (
            <OcrInlineEditorCard
              detail={detail}
              confidenceThreshold={confidenceThreshold}
              selectedFieldKey={selectedFieldKey}
              onUpdated={onUpdated}
              onReloadList={onReloadList}
              onNotice={onNotice}
            />
          )}

          {activeTab === 'clarify' && (
            <BundleClarificationPanel
              detail={detail}
              onReloadDetail={onReloadDetail}
              onReloadList={onReloadList}
              onNotice={onNotice}
            />
          )}

          {activeTab === 'decision' && (
            <Card className="rounded-xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Trạng thái phê duyệt &amp; Tóm tắt kiểm toán</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-xs">
                <div className="grid gap-2 rounded-lg border border-border bg-muted/25 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">Trạng thái hiện tại</span>
                    <Badge variant={BUNDLE_STATUS_META[detail.status].variant} dot>
                      {BUNDLE_STATUS_META[detail.status].label}
                    </Badge>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Đề xuất bởi</span>
                    <span className="font-mono">{detail.proposedAt ? formatDateTimeVi(detail.proposedAt) : 'Chưa qua bước đề xuất'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Quyết định bởi (Admin)</span>
                    <span className="font-mono">{detail.decidedAt ? formatDateTimeVi(detail.decidedAt) : 'Chưa quyết định'}</span>
                  </div>
                  {detail.decidedBy && (detail.decidedBy === detail.proposedBy || detail.decidedBy === detail.submittedBy) && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-amber-900 dark:text-amber-300">
                      <span>Admin tự xử lý &amp; phê duyệt trực tiếp</span>
                      <Badge variant="chestnut">selfApprovedByAdmin</Badge>
                    </div>
                  )}
                  {detail.decisionReason && (
                    <div className="mt-1 rounded-md border border-border bg-card p-2.5 text-foreground">
                      <strong className="block text-[11px] text-muted-foreground">Lý do quyết định:</strong>
                      <p className="m-0 mt-0.5">{detail.decisionReason}</p>
                    </div>
                  )}
                </div>

                {detail.matchResult?.aiTriageSummary && (
                  <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tóm tắt phân tích AI (LangGraph)</span>
                    </div>
                    <p className="m-0 leading-relaxed text-foreground">{detail.matchResult.aiTriageSummary}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Mandatory Reason Modal for Reject / Override */}
      {decisionModal && (
        <Dialog
          title={decisionModal === 'reject' ? 'Từ chối bộ chứng từ' : 'Ghi đè ngoại lệ (Override)'}
          description={`Bộ chứng từ ${detail.bundleCode} (v${detail.version}). Bắt buộc ghi rõ lý do tối thiểu 5 ký tự để lưu vết kiểm toán SHA-256.`}
          onClose={() => {
            if (!deciding) setDecisionModal(null);
          }}
        >
          <form
            className="grid gap-3"
            onSubmit={e => {
              e.preventDefault();
              void executeDecision(decisionModal, decisionReason);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="checker-reason-input">Lý do quyết định</Label>
              <Textarea
                id="checker-reason-input"
                rows={3}
                required
                minLength={5}
                value={decisionReason}
                onChange={e => setDecisionReason(e.target.value)}
                placeholder="Nhập lý do chi tiết (tối thiểu 5 ký tự)…"
              />
            </div>
            <ErrorMessage message={decisionError} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setDecisionModal(null)} disabled={deciding}>
                Hủy
              </Button>
              <Button
                type="submit"
                size="sm"
                variant={decisionModal === 'reject' ? 'destructive' : 'default'}
                disabled={deciding || decisionReason.trim().length < 5}
                data-testid="confirm-decision-btn"
              >
                {deciding ? 'Đang lưu…' : 'Xác nhận quyết định'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
