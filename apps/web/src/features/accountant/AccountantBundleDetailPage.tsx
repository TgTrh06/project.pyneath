import { useEffect, useMemo, useRef, useState, type FormEventHandler } from 'react';
import { Check, FileCheck2, Send, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  OcrBoundingBox,
  OcrFieldEditInput,
  ReconciliationBundleDetail,
} from '@pyneath/contracts';
import {
  createClarificationThread,
  editOcrFields,
  postClarificationMessage,
  proposeApproval,
} from '../../shared/api/clients/reconciliation';
import { BundleDetailHeader } from '../../shared/components/documents/BundleDetailHeader';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Input,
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
  CLARIFICATION_STATUS_LABELS,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  FRAUD_CODE_LABELS,
  MATCH_STATUS_META,
  ROLE_LABELS,
  SEMANTIC_STATUS_LABELS,
} from '../../shared/lib/format';

interface EditableLineDraft {
  lineNo: number;
  description: string;
  quantity: string;
  unitPriceVnd: string;
  vatRate: string;
  lineTotalVnd: string;
}

interface OcrFormDraft {
  invoiceNumber: string;
  invoiceSeries: string;
  issueDate: string;
  vendorTaxCode: string;
  sellerBankAccount: string;
  subtotalVnd: string;
  vatAmountVnd: string;
  totalVnd: string;
  lineItems: EditableLineDraft[];
}

function buildOcrDraft(bundle: ReconciliationBundleDetail): OcrFormDraft {
  const xml = bundle.documents.find(d => d.xmlParsedFields)?.xmlParsedFields;
  const firstOcr = bundle.documents.find(d => d.ocrPayload)?.ocrPayload as Record<string, unknown> | undefined;
  const str = (val: unknown) => (typeof val === 'string' ? val : '');
  const numStr = (val: unknown) => (typeof val === 'number' && !Number.isNaN(val) ? String(val) : '');

  const subtotalFromLines = bundle.lineItems.reduce((acc, item) => acc + item.lineTotalVnd, 0);
  const vatFromLines = bundle.lineItems.reduce((acc, item) => acc + item.vatAmountVnd, 0);

  return {
    invoiceNumber: bundle.invoiceNumber ?? xml?.invoiceNumber ?? str(firstOcr?.invoiceNumber),
    invoiceSeries: bundle.invoiceSeries ?? xml?.invoiceSeries ?? str(firstOcr?.invoiceSeries),
    issueDate: xml?.issueDate ?? str(firstOcr?.issueDate),
    vendorTaxCode: bundle.vendorTaxCode ?? xml?.sellerTaxCode ?? str(firstOcr?.sellerTaxCode),
    sellerBankAccount: xml?.sellerBankAccount ?? str(firstOcr?.sellerBankAccount),
    subtotalVnd: numStr(xml?.subtotalVnd ?? bundle.matchResult?.threeWaySummary.invoiceSubtotalVnd ?? subtotalFromLines),
    vatAmountVnd: numStr(xml?.vatAmountVnd ?? bundle.matchResult?.threeWaySummary.invoiceVatVnd ?? vatFromLines),
    totalVnd: numStr(xml?.totalVnd ?? bundle.matchResult?.threeWaySummary.invoiceTotalVnd ?? (subtotalFromLines + vatFromLines)),
    lineItems: bundle.lineItems.map(line => ({
      lineNo: line.lineNo,
      description: line.description,
      quantity: String(line.quantity),
      unitPriceVnd: String(line.unitPriceVnd),
      vatRate: String(line.vatRate),
      lineTotalVnd: String(line.lineTotalVnd),
    })),
  };
}

type InspectorTab = 'match' | 'ocr' | 'clarify';

export function AccountantBundleDetailPage({
  detail,
  loading,
  error,
  confidenceThreshold,
  onBack,
  onUpdated,
  onReloadList,
  onNotice,
}: {
  detail: ReconciliationBundleDetail | null;
  loading: boolean;
  error: string;
  confidenceThreshold: number;
  onBack: () => void;
  onUpdated: (bundle: ReconciliationBundleDetail) => void;
  onReloadList: () => void;
  onNotice: (text: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('match');
  const [ocrDraft, setOcrDraft] = useState<OcrFormDraft | null>(null);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [savingOcr, setSavingOcr] = useState(false);
  const [ocrError, setOcrError] = useState('');

  const [clarSubject, setClarSubject] = useState('');
  const [clarBody, setClarBody] = useState('');
  const [clarLineId, setClarLineId] = useState('');
  const [sendingClar, setSendingClar] = useState(false);
  const [replyBodies, setReplyBodies] = useState<Record<string, string>>({});

  const [makerNote, setMakerNote] = useState('');
  const [proposing, setProposing] = useState(false);

  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!detail) {
      setOcrDraft(null);
      return;
    }
    setOcrDraft(buildOcrDraft(detail));
    setClarSubject(
      detail.invoiceNumber
        ? `Yêu cầu làm rõ hóa đơn ${detail.invoiceNumber}`
        : `Yêu cầu làm rõ bộ ${detail.bundleCode}`,
    );
    setClarBody(detail.matchResult?.aiDraftClarification ?? '');
    setOcrError('');
  }, [detail]);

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

  // Focus input after switching inspector to 'ocr' tab
  useEffect(() => {
    if (activeTab !== 'ocr' || !selectedFieldKey) return;
    const timer = window.setTimeout(() => {
      const inputEl = fieldRefs.current[selectedFieldKey];
      if (inputEl) {
        inputEl.focus();
        inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [activeTab, selectedFieldKey]);

  const handleSelectOcrBox = (fieldKey: string, _box: OcrBoundingBox) => {
    setSelectedFieldKey(fieldKey);
    setActiveTab('ocr');
    const inputEl = fieldRefs.current[fieldKey];
    if (inputEl && activeTab === 'ocr') {
      inputEl.focus();
      inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSaveOcr: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (!detail || !ocrDraft || savingOcr) return;

    setSavingOcr(true);
    setOcrError('');
    try {
      const toInt = (value: string) => {
        const parsed = Number.parseInt(value.replace(/[^\d-]/g, ''), 10);
        return Number.isNaN(parsed) ? undefined : Math.max(0, parsed);
      };

      const payload: OcrFieldEditInput = {
        documentId: detail.documents[0]?.id,
        invoiceNumber: ocrDraft.invoiceNumber.trim() || undefined,
        invoiceSeries: ocrDraft.invoiceSeries.trim() || undefined,
        issueDate: ocrDraft.issueDate.trim() || undefined,
        vendorTaxCode: ocrDraft.vendorTaxCode.trim() || undefined,
        sellerBankAccount: ocrDraft.sellerBankAccount.trim() || undefined,
        subtotalVnd: toInt(ocrDraft.subtotalVnd),
        vatAmountVnd: toInt(ocrDraft.vatAmountVnd),
        totalVnd: toInt(ocrDraft.totalVnd),
        lineItems: ocrDraft.lineItems.map(line => ({
          lineNo: line.lineNo,
          description: line.description.trim() || undefined,
          quantity: Number.isNaN(Number(line.quantity)) ? undefined : Math.max(0, Number(line.quantity)),
          unitPriceVnd: toInt(line.unitPriceVnd),
          vatRate: Number.isNaN(Number(line.vatRate)) ? undefined : Math.min(100, Math.max(0, Number(line.vatRate))),
          lineTotalVnd: toInt(line.lineTotalVnd),
        })),
      };

      const res = await editOcrFields(detail.id, payload);
      onUpdated(res.bundle);
      onReloadList();
      onNotice(
        `Đã lưu hiệu chỉnh OCR & chạy lại đối chiếu 3 chiều (Tỷ lệ sửa: ${formatPct(res.bundle.fieldCorrectionRate)}).`,
      );
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Không thể lưu chỉnh sửa OCR.');
    } finally {
      setSavingOcr(false);
    }
  };

  const handleSendClarification: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (!detail || sendingClar || !clarSubject.trim() || !clarBody.trim()) return;
    setSendingClar(true);
    try {
      await createClarificationThread(detail.id, {
        invoiceLineItemId: clarLineId || null,
        subject: clarSubject.trim(),
        body: clarBody.trim(),
        isAiDraft: Boolean(
          detail.matchResult?.aiDraftClarification &&
            clarBody.trim() === detail.matchResult.aiDraftClarification.trim(),
        ),
      });
      onReloadList();
      // Trigger parent refresh by calling notice & letting dispatcher reload via callback
      onNotice('Đã gửi yêu cầu làm rõ tới Nhà cung cấp.');
      onUpdated(detail);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể gửi yêu cầu làm rõ.');
    } finally {
      setSendingClar(false);
    }
  };

  const handleProposeApproval = async () => {
    if (!detail || proposing) return;
    setProposing(true);
    try {
      const res = await proposeApproval(detail.id, { note: makerNote.trim() || undefined });
      onUpdated(res.bundle);
      onReloadList();
      setMakerNote('');
      onNotice('Đã đề xuất phê duyệt (Maker) — chờ Quản trị viên (Checker) quyết định.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Chưa thể đề xuất phê duyệt.');
    } finally {
      setProposing(false);
    }
  };

  const fieldInputClass = (key: string) =>
    cn(
      lowConfidenceKeys.has(key) && 'border-amber-500 bg-amber-400/15',
      selectedFieldKey === key && 'ring-2 ring-primary',
    );

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <p className="text-sm text-muted-foreground">Đang tải dữ liệu đối chiếu…</p>
      </div>
    );
  }

  if (error || !detail || !ocrDraft) {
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
            <Input
              value={makerNote}
              onChange={e => setMakerNote(e.target.value)}
              placeholder="Ghi chú gửi Checker…"
              aria-label="Ghi chú đề xuất gửi Checker"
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
              <CardDescription>
                Khung màu vàng đánh dấu vùng dưới {Math.round(confidenceThreshold * 100)}%. Nhấp để phóng to và nhảy tới ô hiệu chỉnh.
              </CardDescription>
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

          {/* Tab 1: 3-Way Match & Fraud Shield */}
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

          {/* Tab 2: Inline OCR Review & Edit */}
          {activeTab === 'ocr' && (
            <Card className="rounded-xl">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">Rà soát &amp; Hiệu chỉnh OCR nội tuyến</CardTitle>
                    <CardDescription>
                      Chỉnh sửa các trường tô vàng và lưu để tính lại 3-Way Match ngay lập tức.
                    </CardDescription>
                  </div>
                  <Badge variant={lowConfidenceKeys.size > 0 ? 'chestnut' : 'success'}>
                    {lowConfidenceKeys.size > 0 ? `${lowConfidenceKeys.size} trường cần chú ý` : 'Độ tin cậy đạt ngưỡng'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveOcr} className="grid gap-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-invoiceNumber">Số hóa đơn</Label>
                      <Input
                        id="ocr-invoiceNumber"
                        ref={el => { fieldRefs.current.invoiceNumber = el; }}
                        value={ocrDraft.invoiceNumber}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, invoiceNumber: e.target.value } : prev)}
                        className={fieldInputClass('invoiceNumber')}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-invoiceSeries">Ký hiệu hóa đơn</Label>
                      <Input
                        id="ocr-invoiceSeries"
                        ref={el => { fieldRefs.current.invoiceSeries = el; }}
                        value={ocrDraft.invoiceSeries}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, invoiceSeries: e.target.value } : prev)}
                        className={fieldInputClass('invoiceSeries')}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-vendorTaxCode">MST Người bán</Label>
                      <Input
                        id="ocr-vendorTaxCode"
                        ref={el => { fieldRefs.current.vendorTaxCode = el; }}
                        value={ocrDraft.vendorTaxCode}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, vendorTaxCode: e.target.value } : prev)}
                        className={fieldInputClass('vendorTaxCode')}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-sellerBankAccount">Số tài khoản NCC</Label>
                      <Input
                        id="ocr-sellerBankAccount"
                        ref={el => { fieldRefs.current.sellerBankAccount = el; }}
                        value={ocrDraft.sellerBankAccount}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, sellerBankAccount: e.target.value } : prev)}
                        className={fieldInputClass('sellerBankAccount')}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-issueDate">Ngày lập</Label>
                      <Input
                        id="ocr-issueDate"
                        ref={el => { fieldRefs.current.issueDate = el; }}
                        value={ocrDraft.issueDate}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, issueDate: e.target.value } : prev)}
                        className={fieldInputClass('issueDate')}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-subtotalVnd">Tiền hàng (VND)</Label>
                      <Input
                        id="ocr-subtotalVnd"
                        ref={el => { fieldRefs.current.subtotalVnd = el; }}
                        value={ocrDraft.subtotalVnd}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, subtotalVnd: e.target.value } : prev)}
                        className={cn('font-mono tabular-nums', fieldInputClass('subtotalVnd'))}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-vatAmountVnd">Thuế GTGT (VND)</Label>
                      <Input
                        id="ocr-vatAmountVnd"
                        ref={el => { fieldRefs.current.vatAmountVnd = el; }}
                        value={ocrDraft.vatAmountVnd}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, vatAmountVnd: e.target.value } : prev)}
                        className={cn('font-mono tabular-nums', fieldInputClass('vatAmountVnd'))}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="ocr-totalVnd">Tổng thanh toán (VND)</Label>
                      <Input
                        id="ocr-totalVnd"
                        ref={el => { fieldRefs.current.totalVnd = el; }}
                        value={ocrDraft.totalVnd}
                        onChange={e => setOcrDraft(prev => prev ? { ...prev, totalVnd: e.target.value } : prev)}
                        className={cn('font-mono tabular-nums', fieldInputClass('totalVnd'))}
                      />
                    </div>
                  </div>

                  {ocrDraft.lineItems.length > 0 && (
                    <div className="grid gap-2">
                      <Label>Chi tiết dòng hàng hóa đơn</Label>
                      <div className="grid gap-2">
                        {ocrDraft.lineItems.map((line, idx) => (
                          <div
                            key={line.lineNo}
                            className="grid gap-2 rounded-lg border border-border bg-muted/25 p-2.5 sm:grid-cols-[minmax(0,2fr)_72px_100px_110px]"
                          >
                            <Input
                              aria-label={`Mô tả dòng ${line.lineNo}`}
                              value={line.description}
                              onChange={e =>
                                setOcrDraft(prev => {
                                  if (!prev) return prev;
                                  const next = [...prev.lineItems];
                                  next[idx] = { ...next[idx], description: e.target.value };
                                  return { ...prev, lineItems: next };
                                })
                              }
                              className={cn('h-8 text-xs', fieldInputClass(`line_${line.lineNo}_description`))}
                            />
                            <Input
                              aria-label={`Số lượng dòng ${line.lineNo}`}
                              value={line.quantity}
                              onChange={e =>
                                setOcrDraft(prev => {
                                  if (!prev) return prev;
                                  const next = [...prev.lineItems];
                                  next[idx] = { ...next[idx], quantity: e.target.value };
                                  return { ...prev, lineItems: next };
                                })
                              }
                              className={cn('h-8 font-mono text-xs tabular-nums', fieldInputClass(`line_${line.lineNo}_quantity`))}
                            />
                            <Input
                              aria-label={`Đơn giá dòng ${line.lineNo}`}
                              value={line.unitPriceVnd}
                              onChange={e =>
                                setOcrDraft(prev => {
                                  if (!prev) return prev;
                                  const next = [...prev.lineItems];
                                  next[idx] = { ...next[idx], unitPriceVnd: e.target.value };
                                  return { ...prev, lineItems: next };
                                })
                              }
                              className={cn('h-8 font-mono text-xs tabular-nums', fieldInputClass(`line_${line.lineNo}_unitPriceVnd`))}
                            />
                            <Input
                              aria-label={`Thành tiền dòng ${line.lineNo}`}
                              value={line.lineTotalVnd}
                              onChange={e =>
                                setOcrDraft(prev => {
                                  if (!prev) return prev;
                                  const next = [...prev.lineItems];
                                  next[idx] = { ...next[idx], lineTotalVnd: e.target.value };
                                  return { ...prev, lineItems: next };
                                })
                              }
                              className={cn('h-8 font-mono text-xs tabular-nums', fieldInputClass(`line_${line.lineNo}_lineTotalVnd`))}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <ErrorMessage message={ocrError} />

                  <Button type="submit" size="sm" disabled={savingOcr} data-testid="save-ocr-edits-btn" className="gap-1.5">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{savingOcr ? 'Đang lưu & đối chiếu lại…' : 'Lưu hiệu chỉnh OCR & Tính lại 3-Way Match'}</span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Tab 3: AI Triage & Vendor Clarification Threads */}
          {activeTab === 'clarify' && (
            <Card className="rounded-xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Phân loại AI &amp; Trao đổi làm rõ với NCC</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-xs">
                {detail.matchResult?.aiTriageSummary && (
                  <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tóm tắt phân tích AI (LangGraph)</span>
                    </div>
                    <p className="m-0 leading-relaxed text-foreground">{detail.matchResult.aiTriageSummary}</p>
                  </div>
                )}

                <form onSubmit={handleSendClarification} className="grid gap-2.5 rounded-lg border border-border bg-muted/20 p-3">
                  <strong className="text-foreground">Gửi yêu cầu làm rõ mới</strong>
                  {detail.lineItems.length > 0 && (
                    <AppSelect
                      ariaLabel="Chọn dòng hàng liên quan"
                      value={clarLineId}
                      onValueChange={setClarLineId}
                      options={[
                        { value: '', label: 'Áp dụng cho toàn bộ hóa đơn' },
                        ...detail.lineItems.map(line => ({
                          value: line.id,
                          label: `Dòng #${line.lineNo}: ${line.description}`,
                        })),
                      ]}
                    />
                  )}
                  <Input
                    value={clarSubject}
                    onChange={e => setClarSubject(e.target.value)}
                    placeholder="Tiêu đề yêu cầu làm rõ"
                    required
                  />
                  <Textarea
                    rows={3}
                    value={clarBody}
                    onChange={e => setClarBody(e.target.value)}
                    placeholder="Nội dung chi tiết gửi Nhà cung cấp…"
                    required
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={sendingClar} className="w-fit gap-1.5">
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{sendingClar ? 'Đang gửi…' : 'Gửi yêu cầu làm rõ'}</span>
                  </Button>
                </form>

                {detail.clarifications.map(thread => (
                  <div key={thread.id} className="grid gap-2 rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>{thread.subject}</strong>
                      <Badge variant={thread.status === 'resolved' ? 'success' : 'chestnut'}>
                        {CLARIFICATION_STATUS_LABELS[thread.status] ?? thread.status}
                      </Badge>
                    </div>
                    {thread.messages.map(msg => (
                      <div key={msg.id} className="rounded-md bg-muted/40 px-3 py-2">
                        <div className="flex justify-between gap-2 text-[10.5px] text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            {ROLE_LABELS[msg.authorRole] ?? msg.authorRole}
                          </span>
                          <span className="font-mono">{formatDateTimeVi(msg.createdAt)}</span>
                        </div>
                        <p className="mt-0.5 mb-0 whitespace-pre-wrap text-foreground">{msg.body}</p>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <Input
                        value={replyBodies[thread.id] ?? ''}
                        onChange={e => setReplyBodies(p => ({ ...p, [thread.id]: e.target.value }))}
                        placeholder="Phản hồi thêm hoặc xác nhận xong…"
                        className="h-8 text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const body = (replyBodies[thread.id] ?? '').trim();
                          if (!body) return;
                          void postClarificationMessage(thread.id, { body, resolve: true })
                            .then(() => {
                              setReplyBodies(p => ({ ...p, [thread.id]: '' }));
                              onNotice('Đã gửi phản hồi và đóng luồng làm rõ.');
                              onUpdated(detail);
                            })
                            .catch(err => {
                              onNotice(err instanceof Error ? err.message : 'Chưa thể gửi phản hồi làm rõ.');
                            });
                        }}
                      >
                        Đóng &amp; Gửi
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
