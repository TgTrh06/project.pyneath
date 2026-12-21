import { useMemo, useState } from 'react';
import { FileCheck2, FileUp, ShieldAlert } from 'lucide-react';
import type {
  OcrBoundingBox,
  ReconciliationBundleDetail,
  ReconciliationBundleSummary,
} from '@pyneath/contracts';
import { proposeApproval } from '../../shared/api/clients/reconciliation';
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
  formatPct,
  formatVnd,
  FRAUD_CODE_LABELS,
  MATCH_STATUS_META,
  SEMANTIC_STATUS_LABELS,
} from '../../shared/lib/format';

type InspectorTab = 'match' | 'ocr' | 'clarify';

export function AccountantBundleDetailPage({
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
  const [activeTab, setActiveTab] = useState<InspectorTab>('match');
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [makerNote, setMakerNote] = useState('');
  const [proposing, setProposing] = useState(false);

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

  const handleProposeApproval = async () => {
    if (!detail || proposing) return;
    setProposing(true);
    try {
      const res = await proposeApproval(detail.id, { note: makerNote.trim() || undefined });
      onUpdated(res.bundle);
      onReloadList();
      setMakerNote('');
      onNotice('Đã đề xuất phê duyệt (Maker) — chờ Quản trị viên (Admin) quyết định.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Chưa thể đề xuất phê duyệt.');
    } finally {
      setProposing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <p className="text-sm text-muted-foreground">Đang tải dữ liệu đối chiếu…</p>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto grid w-full max-w-4xl gap-4 px-4 py-8 sm:px-6">
        <ErrorMessage message={error || 'Không tìm thấy bộ chứng từ.'} />
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="w-fit">
          Quay lại hàng đợi
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <BundleDetailHeader
        bundleCode={detail.bundleCode}
        version={detail.version}
        status={detail.status}
        riskLevel={detail.riskLevel}
        subtitle={`NCC: ${detail.vendorName ?? detail.vendorTaxCode ?? '—'} · Số HĐ: ${detail.invoiceNumber ?? 'Chưa trích xuất'}`}
        fieldCorrectionRate={detail.fieldCorrectionRate}
        ocrEditedFieldsCount={detail.ocrEditedFieldsCount}
        ocrTotalFieldsCount={detail.ocrTotalFieldsCount}
        backLabel="Hàng đợi đối chiếu"
        onBack={onBack}
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onResubmit(detail)}
              data-testid="accountant-resubmit-btn"
              className="h-8 gap-1.5 text-xs"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Nộp lại v{detail.version + 1}</span>
              <span className="sm:hidden">v{detail.version + 1}</span>
            </Button>
            <Input
              value={makerNote}
              onChange={e => setMakerNote(e.target.value)}
              placeholder="Ghi chú gửi Admin…"
              aria-label="Ghi chú đề xuất gửi Admin"
              className="h-8 w-44 text-xs sm:w-52"
            />
            <Button
              type="button"
              size="sm"
              disabled={proposing || detail.status === 'approved' || detail.status === 'proposed_approval'}
              onClick={() => void handleProposeApproval()}
              data-testid="maker-propose-btn"
              className="h-8 gap-1.5 text-xs"
            >
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{proposing ? 'Đang gửi…' : 'Đề xuất phê duyệt (Maker)'}</span>
            </Button>
          </>
        }
      />

      {/* Split-Pane 50/50 */}
      <div className="mx-auto grid w-full max-w-[1600px] items-start gap-5 px-4 py-5 sm:px-6 xl:grid-cols-2">
        {/* Left Sticky Document Viewer */}
        <div className="min-w-0 xl:sticky xl:top-[128px]">
          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Chứng từ gốc &amp; Định vị OCR</CardTitle>
            </CardHeader>
            <CardContent>
              <XmlPdfPreviewer
                documents={detail.documents}
                confidenceThreshold={confidenceThreshold}
                selectedFieldKey={selectedFieldKey}
                onSelectOcrField={handleSelectOcrBox}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right 3-Tab Inspector */}
        <div className="grid min-w-0 content-start gap-4">
          <div
            role="tablist"
            aria-label="Khu vực kiểm tra chứng từ"
            className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-1"
          >
            <button
              type="button"
              role="tab"
              data-testid="inspector-tab-match"
              aria-selected={activeTab === 'match'}
              onClick={() => setActiveTab('match')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'match'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="truncate">Đối chiếu &amp; Gian lận</span>
              {(detail.matchResult?.fraudFindings.length ?? 0) > 0 && (
                <Badge variant="destructive" className="h-4 px-1.5 text-[10px]">
                  {detail.matchResult!.fraudFindings.length}
                </Badge>
              )}
            </button>
            <button
              type="button"
              role="tab"
              data-testid="inspector-tab-ocr"
              aria-selected={activeTab === 'ocr'}
              onClick={() => setActiveTab('ocr')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors',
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
              data-testid="inspector-tab-clarify"
              aria-selected={activeTab === 'clarify'}
              onClick={() => setActiveTab('clarify')}
              className={cn(
                'flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors',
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
          </div>

          {activeTab === 'match' && (
            <div className="grid gap-4">
              {detail.matchResult && detail.matchResult.fraudFindings.length > 0 && (
                <Card className="rounded-xl border-rose-500/40" data-testid="fraud-shield-card">
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      <CardTitle className="text-sm text-rose-700 dark:text-rose-300">
                        Cảnh báo Lá chắn Gian lận ({detail.matchResult.fraudFindings.length})
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-xs">
                    {detail.matchResult.fraudFindings.map((flag, i) => (
                      <div
                        key={`${flag.code}-${i}`}
                        className="grid gap-1 rounded-lg border border-rose-500/35 bg-rose-500/8 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-rose-700 dark:text-rose-300">{flag.titleVi}</strong>
                          <Badge variant="destructive">{FRAUD_CODE_LABELS[flag.code] ?? flag.code}</Badge>
                        </div>
                        <p className="m-0 text-foreground">{flag.detailVi}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              <Card className="rounded-xl" data-testid="three-way-match-card">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">Đối chiếu 3 chiều: PO ↔ GRN ↔ Hóa đơn</CardTitle>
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
                          <div className="mt-1 font-mono font-semibold text-foreground tabular-nums">
                            {formatVnd(detail.matchResult.threeWaySummary.poTotalVnd)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="text-[11px] text-muted-foreground">Tổng Hóa đơn</div>
                          <div className="mt-1 font-mono font-semibold text-foreground tabular-nums">
                            {formatVnd(detail.matchResult.threeWaySummary.invoiceTotalVnd)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="text-[11px] text-muted-foreground">Chênh lệch</div>
                          <div className="mt-1 font-mono font-semibold text-foreground tabular-nums">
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
                          <strong className="text-foreground">Chi tiết sai lệch:</strong>
                          {detail.matchResult.discrepancies.map((d, idx) => (
                            <div
                              key={`${d.code}-${idx}`}
                              className="rounded-lg border border-amber-500/35 bg-amber-500/8 px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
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
                                <TableCell className="font-mono text-xs whitespace-nowrap tabular-nums">
                                  #{m.invoiceLineNo} → PO #{m.poLineNo ?? '—'}
                                </TableCell>
                                <TableCell className="font-mono text-xs font-semibold tabular-nums">
                                  {formatPct(m.similarityScore)}
                                </TableCell>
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
        </div>
      </div>
    </div>
  );
}
