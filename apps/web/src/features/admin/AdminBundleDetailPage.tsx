import { useState } from 'react';
import { Check, ShieldAlert, Sparkles } from 'lucide-react';
import type { ReconciliationBundleDetail } from '@pyneath/contracts';
import { submitCheckerDecision } from '../../shared/api/clients/reconciliation';
import { BundleDetailHeader } from '../../shared/components/documents/BundleDetailHeader';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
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
  CLARIFICATION_STATUS_LABELS,
  formatDateTimeVi,
  formatPct,
  formatVnd,
  FRAUD_CODE_LABELS,
  MATCH_STATUS_META,
  ROLE_LABELS,
  SEMANTIC_STATUS_LABELS,
} from '../../shared/lib/format';

type CheckerTab = 'match' | 'decision' | 'clarifications';

export function AdminBundleDetailPage({
  detail,
  loading,
  error,
  onBack,
  onUpdated,
  onReloadList,
  onNotice,
}: {
  detail: ReconciliationBundleDetail | null;
  loading: boolean;
  error: string;
  onBack: () => void;
  onUpdated: (bundle: ReconciliationBundleDetail) => void;
  onReloadList: () => void;
  onNotice: (text: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<CheckerTab>('match');
  const [decisionModal, setDecisionModal] = useState<'reject' | 'override' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState('');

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
          ? 'Checker đã phê duyệt bộ chứng từ.'
          : decision === 'reject'
            ? 'Checker đã từ chối bộ chứng từ.'
            : 'Checker đã phê duyệt ngoại lệ (Override).',
      );
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Không thể ghi nhận quyết định Checker.');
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
        subtitle={`Tổng HĐ: ${formatVnd(detail.matchResult?.threeWaySummary.invoiceTotalVnd)} · PO: ${formatVnd(detail.matchResult?.threeWaySummary.poTotalVnd)}`}
        fieldCorrectionRate={detail.fieldCorrectionRate}
        ocrEditedFieldsCount={detail.ocrEditedFieldsCount}
        ocrTotalFieldsCount={detail.ocrTotalFieldsCount}
        backLabel="Hàng đợi phê duyệt"
        onBack={onBack}
        actions={
          <>
            <Button
              type="button"
              size="sm"
              disabled={deciding}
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
              disabled={deciding}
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
              disabled={deciding}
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
              <XmlPdfPreviewer documents={detail.documents} />
            </CardContent>
          </Card>
        </div>

        {/* Right 3-Tab Inspector */}
        <div className="grid min-w-0 content-start gap-4">
          <div
            role="tablist"
            aria-label="Khu vực kiểm duyệt hồ sơ"
            className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-1"
          >
            <button
              type="button"
              role="tab"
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
              aria-selected={activeTab === 'decision'}
              onClick={() => setActiveTab('decision')}
              className={cn(
                'h-8 cursor-pointer truncate rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'decision'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Quyết định &amp; Tóm tắt
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'clarifications'}
              onClick={() => setActiveTab('clarifications')}
              className={cn(
                'h-8 cursor-pointer truncate rounded-md px-2 text-xs font-semibold transition-colors',
                activeTab === 'clarifications'
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Giải trình NCC ({detail.clarifications.length})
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

          {activeTab === 'decision' && (
            <Card className="rounded-xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Trạng thái phê duyệt 4 mắt &amp; Tóm tắt AI</CardTitle>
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
                    <span className="text-muted-foreground">Đề xuất bởi (Maker)</span>
                    <span className="font-mono">{detail.proposedAt ? formatDateTimeVi(detail.proposedAt) : 'Chưa đề xuất'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Quyết định bởi (Checker)</span>
                    <span className="font-mono">{detail.decidedAt ? formatDateTimeVi(detail.decidedAt) : 'Chưa quyết định'}</span>
                  </div>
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

          {activeTab === 'clarifications' && (
            <div className="grid gap-3">
              {detail.clarifications.length === 0 ? (
                <Card className="rounded-xl">
                  <CardContent className="p-6 text-center text-xs text-muted-foreground">
                    Chưa có luồng trao đổi làm rõ nào cho hồ sơ này.
                  </CardContent>
                </Card>
              ) : (
                detail.clarifications.map(thread => (
                  <Card key={thread.id} className="rounded-xl">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardTitle className="text-sm">{thread.subject}</CardTitle>
                        <Badge variant={thread.status === 'resolved' ? 'success' : 'chestnut'}>
                          {CLARIFICATION_STATUS_LABELS[thread.status] ?? thread.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="grid gap-2 text-xs">
                      {thread.messages.map(msg => (
                        <div key={msg.id} className="rounded-md bg-muted/40 px-3 py-2">
                          <div className="flex justify-between gap-2 text-[10.5px] text-muted-foreground">
                            <strong className="text-foreground">{ROLE_LABELS[msg.authorRole] ?? msg.authorRole}</strong>
                            <span className="font-mono">{formatDateTimeVi(msg.createdAt)}</span>
                          </div>
                          <p className="mt-0.5 mb-0 whitespace-pre-wrap text-foreground">{msg.body}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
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
