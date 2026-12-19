import { useEffect, useId, useMemo, useRef, useState, type FormEventHandler } from 'react';
import type {
  BundleStatus,
  OcrBoundingBox,
  OcrFieldEditInput,
  ReconciliationBundleDetail,
} from '@pyneath/contracts';
import { getPreferences } from '../../shared/api/clients/preferences';
import {
  createClarificationThread,
  editOcrFields,
  getBundle,
  listBundles,
  postClarificationMessage,
  proposeApproval,
} from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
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
  BUNDLE_STATUS_META,
  CLARIFICATION_STATUS_LABELS,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  FRAUD_CODE_LABELS,
  MATCH_STATUS_META,
  RISK_LEVEL_META,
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

export function AccountantWorkbenchView({
  session,
  initialBundleId,
  onNotice,
}: {
  session: AuthSession;
  initialBundleId?: string;
  onNotice: (text: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | BundleStatus>('all');
  const bundlesRes = useResource(() => listBundles(statusFilter), [statusFilter]);
  const prefsRes = useResource(() => getPreferences());

  const [selectedId, setSelectedId] = useState<string | null>(initialBundleId ?? null);
  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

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
  const filterId = useId();

  const confidenceThreshold = (prefsRes.data?.preferences.ocrConfidenceThreshold ?? 85) / 100;
  const bundles = bundlesRes.data?.bundles ?? [];

  useEffect(() => {
    if (!selectedId && bundles.length > 0) {
      setSelectedId(bundles[0].id);
    }
  }, [bundles, selectedId]);

  const applyBundleDetail = (bundle: ReconciliationBundleDetail) => {
    setDetail(bundle);
    setOcrDraft(buildOcrDraft(bundle));
    setClarSubject(
      bundle.invoiceNumber
        ? `Yêu cầu làm rõ hóa đơn ${bundle.invoiceNumber}`
        : `Yêu cầu làm rõ bộ ${bundle.bundleCode}`,
    );
    setClarBody(bundle.matchResult?.aiDraftClarification ?? '');
  };

  const loadBundle = async (bundleId: string) => {
    setDetailLoading(true);
    setDetailError('');
    setOcrError('');
    try {
      const res = await getBundle(bundleId);
      applyBundleDetail(res.bundle);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Không thể tải chi tiết bộ chứng từ.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setOcrDraft(null);
      return;
    }
    void loadBundle(selectedId);
  }, [selectedId]);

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
    const inputEl = fieldRefs.current[fieldKey];
    if (inputEl) {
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
      applyBundleDetail(res.bundle);
      bundlesRes.reload();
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
        isAiDraft: Boolean(detail.matchResult?.aiDraftClarification && clarBody.trim() === detail.matchResult.aiDraftClarification.trim()),
      });
      await loadBundle(detail.id);
      onNotice('Đã gửi yêu cầu làm rõ tới Nhà cung cấp.');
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
      applyBundleDetail(res.bundle);
      bundlesRes.reload();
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

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="accountant-heading">
      <WorkspaceHeader
        icon="gitCompare"
        title="Bàn đối chiếu Kế toán (Maker)"
        headingId="accountant-heading"
        badge={
          <Badge variant="secondary">
            {session.organizationName} · Ngưỡng OCR {Math.round(confidenceThreshold * 100)}%
          </Badge>
        }
        guide={{
          summary: 'Rà soát vùng OCR có độ tin cậy thấp, hiệu chỉnh nội tuyến để tính lại đối chiếu 3 chiều và đề xuất Checker phê duyệt.',
          steps: [
            'Chọn bộ chứng từ trong hàng đợi bên trái.',
            'Nhấp vào khung vàng (< 85%) trên chứng từ để phóng to và nhảy tới ô nhập tương ứng.',
            'Sửa thông tin & bấm Lưu để tính lại 3-Way Match và Field Correction Rate.',
            'Gửi yêu cầu làm rõ từ AI Draft cho Vendor hoặc bấm Đề xuất phê duyệt (Maker).',
          ],
        }}
      />

      <div className="mx-auto grid w-full max-w-[1440px] gap-4 px-3 py-4 sm:px-6 lg:grid-cols-[316px_minmax(0,1fr)]">
        {/* Queue Sidebar */}
        <aside className="grid content-start gap-3 min-w-0" aria-label="Hàng đợi đối chiếu">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="pb-2.5">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">Hàng đợi hồ sơ ({bundles.length})</CardTitle>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Làm mới hàng đợi hồ sơ"
                  title="Làm mới hàng đợi hồ sơ"
                  className="h-7 px-2"
                  onClick={bundlesRes.reload}
                >
                  <StaticIcon name="refresh" size={13} />
                </Button>
              </div>
              <div className="pt-1">
                <Label htmlFor={filterId} className="sr-only">Lọc trạng thái</Label>
                <AppSelect
                  id={filterId}
                  ariaLabel="Lọc trạng thái hồ sơ"
                  value={statusFilter}
                  onValueChange={val => setStatusFilter(val as 'all' | BundleStatus)}
                  options={[
                    { value: 'all', label: 'Tất cả trạng thái' },
                    { value: 'needs_review', label: 'Cần rà soát OCR' },
                    { value: 'discrepancy', label: 'Lệch đối chiếu 3 chiều' },
                    { value: 'fraud_flagged', label: 'Cảnh báo gian lận' },
                    { value: 'proposed_approval', label: 'Chờ Checker duyệt' },
                    { value: 'approved', label: 'Đã phê duyệt' },
                  ]}
                />
              </div>
            </CardHeader>
            <CardContent className="grid max-h-[680px] gap-2 overflow-y-auto">
              <ErrorMessage message={bundlesRes.error} retry={bundlesRes.reload} />
              {bundlesRes.loading ? (
                <p className="m-0 text-xs text-muted-foreground">Đang tải hàng đợi…</p>
              ) : bundles.length === 0 ? (
                <p className="m-0 text-xs text-muted-foreground">Không có bộ chứng từ nào trong bộ lọc.</p>
              ) : (
                bundles.map(bundle => {
                  const statusMeta = BUNDLE_STATUS_META[bundle.status];
                  const active = selectedId === bundle.id;
                  return (
                    <button
                      key={bundle.id}
                      type="button"
                      data-testid={`queue-bundle-${bundle.id}`}
                      onClick={() => setSelectedId(bundle.id)}
                      className={cn(
                        'grid w-full min-w-0 cursor-pointer gap-1.5 rounded-[2px] border p-2.5 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/10'
                          : 'border-border bg-background hover:bg-muted/40',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                        <span className="truncate font-mono text-xs font-semibold text-foreground">
                          {bundle.bundleCode} · v{bundle.version}
                        </span>
                        <Badge variant={statusMeta.variant} dot className="shrink-0">{statusMeta.label}</Badge>
                      </div>
                      <div className="flex items-center justify-between gap-2 min-w-0 text-[11px] text-muted-foreground">
                        <span className="truncate">{bundle.vendorName ?? bundle.vendorTaxCode ?? 'NCC'}</span>
                        <span className="shrink-0 whitespace-nowrap font-mono">Sửa: {formatPct(bundle.fieldCorrectionRate)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        </aside>

        {/* 2-Column Workbench */}
        <div className="grid content-start gap-4 min-w-0">
          <ErrorMessage message={detailError} />
          {detailLoading ? (
            <Card>
              <CardContent className="p-6 text-xs text-muted-foreground">Đang tải dữ liệu đối chiếu…</CardContent>
            </Card>
          ) : !detail || !ocrDraft ? (
            <Card>
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                Chọn một hồ sơ từ hàng đợi bên trái để mở Bàn đối chiếu 2 cột.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Top Status Bar & Maker Propose Action */}
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-foreground">
                      {detail.bundleCode} (v{detail.version})
                    </span>
                    <Badge variant={BUNDLE_STATUS_META[detail.status].variant} dot>
                      {BUNDLE_STATUS_META[detail.status].label}
                    </Badge>
                    <Badge variant={RISK_LEVEL_META[detail.riskLevel].variant}>
                      {RISK_LEVEL_META[detail.riskLevel].label}
                    </Badge>
                    <Badge variant="outline" data-testid="field-correction-rate-badge">
                      Tỷ lệ sửa OCR: {formatPct(detail.fieldCorrectionRate)} ({detail.ocrEditedFieldsCount}/{detail.ocrTotalFieldsCount})
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={makerNote}
                      onChange={e => setMakerNote(e.target.value)}
                      placeholder="Ghi chú đề xuất gửi Checker…"
                      className="h-8 w-56 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={proposing || detail.status === 'approved' || detail.status === 'proposed_approval'}
                      onClick={() => void handleProposeApproval()}
                      data-testid="maker-propose-btn"
                    >
                      <StaticIcon name="fileCheck" size={14} className="mr-1.5" />
                      <span>{proposing ? 'Đang gửi…' : 'Đề xuất phê duyệt (Maker)'}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Main 2-Column Split */}
              <div className="grid gap-4 xl:grid-cols-2">
                {/* Left Column: Document Viewer + 3-Way Match + Semantic Line Items */}
                <div className="grid content-start gap-4 min-w-0">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Chứng từ gốc &amp; Định vị OCR</CardTitle>
                      <CardDescription>
                        Khung màu vàng đánh dấu vùng có độ tin cậy dưới {Math.round(confidenceThreshold * 100)}%. Nhấp để phóng to và sửa.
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

                  {/* 3-Way Match Comparison */}
                  <Card data-testid="three-way-match-card">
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
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div className="rounded-[2px] border border-border bg-muted/20 p-2.5">
                              <div className="text-[11px] text-muted-foreground">Tổng PO</div>
                              <div className="mt-0.5 font-mono font-semibold text-foreground">
                                {formatVnd(detail.matchResult.threeWaySummary.poTotalVnd)}
                              </div>
                            </div>
                            <div className="rounded-[2px] border border-border bg-muted/20 p-2.5">
                              <div className="text-[11px] text-muted-foreground">Tổng Hóa đơn</div>
                              <div className="mt-0.5 font-mono font-semibold text-foreground">
                                {formatVnd(detail.matchResult.threeWaySummary.invoiceTotalVnd)}
                              </div>
                            </div>
                            <div className="rounded-[2px] border border-border bg-muted/20 p-2.5">
                              <div className="text-[11px] text-muted-foreground">Chênh lệch</div>
                              <div className="mt-0.5 font-mono font-semibold text-foreground">
                                {formatVnd(detail.matchResult.threeWaySummary.totalDeltaVnd)}
                              </div>
                            </div>
                            <div className="rounded-[2px] border border-border bg-muted/20 p-2.5">
                              <div className="text-[11px] text-muted-foreground">Dòng khớp</div>
                              <div className="mt-0.5 font-mono font-semibold text-primary">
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
                                  className="rounded-[2px] border border-chestnut/40 bg-chestnut/10 px-3 py-2"
                                >
                                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                                    <span className="font-semibold">{d.field}</span>
                                    <span>{d.withinTolerance ? 'Trong dung sai' : 'Vượt dung sai'}</span>
                                  </div>
                                  <p className="mt-0.5 mb-0 text-foreground">{d.messageVi}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {detail.matchResult.semanticMatches.length > 0 && (
                            <div
                              tabIndex={0}
                              className="overflow-x-auto rounded-[2px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                            >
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
                                      <TableCell className="font-mono text-xs">#{m.invoiceLineNo} → PO #{m.poLineNo ?? '—'}</TableCell>
                                      <TableCell className="font-mono text-xs font-semibold">{formatPct(m.similarityScore)}</TableCell>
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
                            </div>
                          )}
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Right Column: Interactive OCR Edit + Fraud Shield + AI Triage & Clarifications */}
                <div className="grid content-start gap-4 min-w-0">
                  {/* Fraud Shield */}
                  {detail.matchResult && detail.matchResult.fraudFindings.length > 0 && (
                    <Card className="border-destructive/50" data-testid="fraud-shield-card">
                      <CardHeader className="pb-2">
                        <div className="flex items-center gap-2 text-destructive">
                          <StaticIcon name="shieldAlert" size={16} />
                          <CardTitle className="text-sm text-destructive">
                            Cảnh báo Lá chắn Gian lận ({detail.matchResult.fraudFindings.length})
                          </CardTitle>
                        </div>
                      </CardHeader>
                      <CardContent className="grid gap-2 text-xs">
                        {detail.matchResult.fraudFindings.map((flag, i) => (
                          <div
                            key={`${flag.code}-${i}`}
                            className="grid gap-1 rounded-[2px] border border-destructive/40 bg-destructive/10 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <strong className="text-destructive">{flag.titleVi}</strong>
                              <Badge variant="destructive">{FRAUD_CODE_LABELS[flag.code] ?? flag.code}</Badge>
                            </div>
                            <p className="m-0 text-foreground">{flag.detailVi}</p>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  {/* Interactive OCR Review & Inline Edit */}
                  <Card>
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm">Rà soát &amp; Hiệu chỉnh OCR nội tuyến</CardTitle>
                          <CardDescription>
                            Chỉnh sửa các trường tô vàng và lưu để cập nhật 3-Way Match ngay lập tức.
                          </CardDescription>
                        </div>
                        <Badge variant="outline">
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
                              className={fieldInputClass('subtotalVnd')}
                            />
                          </div>
                          <div className="grid gap-1">
                            <Label htmlFor="ocr-vatAmountVnd">Thuế GTGT (VND)</Label>
                            <Input
                              id="ocr-vatAmountVnd"
                              ref={el => { fieldRefs.current.vatAmountVnd = el; }}
                              value={ocrDraft.vatAmountVnd}
                              onChange={e => setOcrDraft(prev => prev ? { ...prev, vatAmountVnd: e.target.value } : prev)}
                              className={fieldInputClass('vatAmountVnd')}
                            />
                          </div>
                          <div className="grid gap-1">
                            <Label htmlFor="ocr-totalVnd">Tổng thanh toán (VND)</Label>
                            <Input
                              id="ocr-totalVnd"
                              ref={el => { fieldRefs.current.totalVnd = el; }}
                              value={ocrDraft.totalVnd}
                              onChange={e => setOcrDraft(prev => prev ? { ...prev, totalVnd: e.target.value } : prev)}
                              className={fieldInputClass('totalVnd')}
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
                                  className="grid gap-2 rounded-[2px] border border-border bg-muted/20 p-2.5 sm:grid-cols-[minmax(0,2fr)_72px_100px_110px]"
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
                                    className={cn('h-8 font-mono text-xs', fieldInputClass(`line_${line.lineNo}_quantity`))}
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
                                    className={cn('h-8 font-mono text-xs', fieldInputClass(`line_${line.lineNo}_unitPriceVnd`))}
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
                                    className={cn('h-8 font-mono text-xs', fieldInputClass(`line_${line.lineNo}_lineTotalVnd`))}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <ErrorMessage message={ocrError} />

                        <Button type="submit" size="sm" disabled={savingOcr} data-testid="save-ocr-edits-btn">
                          <StaticIcon name="check" size={14} className="mr-1.5" />
                          <span>{savingOcr ? 'Đang lưu & đối chiếu lại…' : 'Lưu hiệu chỉnh OCR & Tính lại 3-Way Match'}</span>
                        </Button>
                      </form>
                    </CardContent>
                  </Card>

                  {/* AI Triage & Clarification Thread Sender */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Phân loại AI &amp; Trao đổi làm rõ với NCC</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-xs">
                      {detail.matchResult?.aiTriageSummary && (
                        <div className="rounded-[2px] border border-primary/30 bg-primary/[0.05] p-3">
                          <div className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
                            <StaticIcon name="assistant" size={14} />
                            <span>Tóm tắt phân tích AI (LangGraph)</span>
                          </div>
                          <p className="m-0 leading-relaxed text-foreground">{detail.matchResult.aiTriageSummary}</p>
                        </div>
                      )}

                      <form onSubmit={handleSendClarification} className="grid gap-2.5 rounded-[2px] border border-border p-3">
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
                        <Button type="submit" size="sm" variant="outline" disabled={sendingClar}>
                          <StaticIcon name="send" size={13} className="mr-1.5" />
                          <span>{sendingClar ? 'Đang gửi…' : 'Gửi yêu cầu làm rõ'}</span>
                        </Button>
                      </form>

                      {detail.clarifications.map(thread => (
                        <div key={thread.id} className="grid gap-2 rounded-[2px] border border-border p-2.5">
                          <div className="flex items-center justify-between">
                            <strong>{thread.subject}</strong>
                            <Badge variant={thread.status === 'resolved' ? 'success' : 'chestnut'}>
                              {CLARIFICATION_STATUS_LABELS[thread.status] ?? thread.status}
                            </Badge>
                          </div>
                          {thread.messages.map(msg => (
                            <div key={msg.id} className="rounded-[2px] bg-muted/30 px-2.5 py-1.5">
                              <div className="flex justify-between text-[10px] text-muted-foreground">
                                <span className="font-semibold">
                                  {ROLE_LABELS[msg.authorRole] ?? msg.authorRole}
                                </span>
                                <span>{formatDateTimeVi(msg.createdAt)}</span>
                              </div>
                              <p className="mt-0.5 mb-0 whitespace-pre-wrap">{msg.body}</p>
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
                                    void loadBundle(detail.id);
                                    onNotice('Đã gửi phản hồi và đóng luồng làm rõ.');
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
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
