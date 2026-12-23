import {VersionComparison} from '../../shared/components/reconciliation/VersionComparison';
import { ContextualDecisionPanel } from '../../shared/components/reconciliation/ContextualDecisionPanel';
import { SubmissionEligibility } from '../../shared/components/reconciliation/SubmissionEligibility';
import { ReconciliationResults } from '../../shared/components/reconciliation/ReconciliationResults';
import { HybridWorkspace } from '../../shared/components/reconciliation/HybridWorkspace';
import { useMemo, useState } from 'react';
import { Check, FileUp, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  OcrBoundingBox,
  ReconciliationBundleDetail,
  ReconciliationBundleSummary,
} from '@pyneath/contracts';
import { getApprovalBlockers, getApprovalMethod } from '@pyneath/contracts';
import { proposeApproval, submitCheckerDecision } from '../../shared/api/clients/reconciliation';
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
  currentUserId,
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
  currentUserId: string;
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
  const [selectedDocId,setSelectedDocId] = useState<string | null>(null);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [decisionModal, setDecisionModal] = useState<'approve' | 'reject' | 'override' | null>(null);
  const [publicReason, setPublicReason] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  const lowConfidenceKeys = useMemo(() => {
    if (detail && ['approved', 'rejected', 'overridden'].includes(detail.status)) return new Set<string>();
    if (detail?.smartReview) return new Set(detail.smartReview.fields.filter(f => f.required && !f.confirmed).map(f => f.id));
    const keys = new Set<string>();
    for (const doc of detail?.documents ?? []) {
      for (const box of doc.boundingBoxes) {
        if (box.needsReview || box.confidence < confidenceThreshold) {
          keys.add(box.fieldKey);
        }
      }
    }
    return keys;
  }, [detail?.documents, detail?.smartReview, detail?.status, confidenceThreshold]);

  const handleSelectOcrBox = (fieldKey: string, _box: OcrBoundingBox) => {
    setSelectedFieldKey(fieldKey);
    setActiveTab('ocr');
  };

  const executeDecision = async (decision: 'approve' | 'reject' | 'override', reason: string) => {
    if (!detail || deciding || (decision !== 'reject' && getApprovalBlockers(detail).length)) return;
    if (decision !== 'approve' && reason.trim().length < 5) {
      setDecisionError('Bắt buộc nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setDeciding(true);
    setDecisionError('');
    try {
      const res = await submitCheckerDecision(detail.id, { decision, reason: reason.trim(), publicReason: publicReason.trim(), expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: detail.smartReview?.policy.revision });
      onUpdated(res.bundle);
      setDecisionModal(null);
      setDecisionReason('');
      onReloadList();
      onNotice(
        decision === 'approve'
          ? 'Admin đã phê duyệt bộ chứng từ.'
          : decision === 'reject'
            ? 'Admin đã từ chối bộ chứng từ.'
            : 'Admin đã duyệt ngoại lệ.',
      );
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Không thể ghi nhận quyết định.');
    } finally {
      setDeciding(false);
    }
  };

  const handlePropose = async () => {
    if (!detail || deciding) return;
    setDeciding(true);
    setDecisionError('');
    try {
      const result = await proposeApproval(detail.id, { note: decisionReason.trim() || undefined, kind: detail.eligibility?.exceptionAllowed ? 'exception' : 'normal', expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: detail.smartReview?.policy.revision });
      onUpdated(result.bundle);
      onReloadList();
      onNotice('Đã trình hồ sơ vào hàng đợi chung của quản trị viên.');
    } catch (error) { setDecisionError(error instanceof Error ? error.message : 'Không thể trình duyệt.'); }
    finally { setDeciding(false); }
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

  const isFinal = !!detail.replacementId || ['approved', 'rejected', 'overridden'].includes(detail.status);
  const blockers = getApprovalBlockers(detail);
  const canNormalApprove = !isFinal && (detail.eligibility?.normalAllowed ?? blockers.length === 0);
  const method = getApprovalMethod(detail, currentUserId);
  const methodLabel = method === 'self' ? 'Tự phê duyệt' : method === 'direct' ? 'Phê duyệt trực tiếp' : 'Phê duyệt thông thường';

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <BundleDetailHeader
        bottomActions
        bundleCode={detail.bundleCode}
        version={detail.version}
        status={detail.status}
        proposedBy={detail.proposedBy}
        workflowState={detail.workflowState}
        riskLevel={detail.riskLevel}
        subtitle={`NCC: ${detail.vendorName ?? detail.vendorTaxCode ?? '—'} · Tổng HĐ: ${formatVnd(detail.matchResult?.threeWaySummary.invoiceTotalVnd)}`}
        fieldCorrectionRate={detail.correctionRate ?? null}
        ocrEditedFieldsCount={detail.smartReview?.changedCount}
        ocrTotalFieldsCount={detail.smartReview?.comparableCount}
        backLabel="Hồ sơ giao dịch"
        onBack={onBack}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 max-sm:[&>button]:min-h-11 sm:flex sm:flex-wrap">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onResubmit(detail)}
              data-testid="admin-resubmit-btn"
              className="h-8 gap-1.5 text-xs"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nộp lại v{detail.version + 1}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={deciding || !canNormalApprove}
              data-testid="checker-approve-btn"
              onClick={() => { setDecisionReason(''); setDecisionError(''); setPublicReason(''); setDecisionModal('approve'); }}
              className="h-8 gap-1.5 text-xs"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{detail.proposedBy ? 'Phê duyệt' : 'Phê duyệt ngay'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deciding || isFinal || !detail.eligibility?.exceptionAllowed}
              data-testid="checker-override-btn"
              onClick={() => {
                setDecisionError('');
                setDecisionReason('');
                setPublicReason(''); setDecisionModal('override');
              }}
              className="h-8 text-xs"
            >
              Duyệt ngoại lệ
            </Button>
            {!isFinal && !detail.proposedBy && <Button variant="outline" disabled={deciding || blockers.length > 0}
              data-testid="admin-propose-btn" onClick={() => void handlePropose()}>Trình duyệt</Button>}
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={deciding || isFinal}
              data-testid="checker-reject-btn"
              onClick={() => {
                setDecisionError('');
                setDecisionReason('');
                setPublicReason(''); setDecisionModal('reject');
              }}
              className="h-8 text-xs"
            >
              Từ chối
            </Button>
          </div>
        }
      />



      {decisionError && (
        <div className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6">
          <ErrorMessage message={decisionError} />
        </div>
      )}

      {/* Split-Pane 50/50 */}
      <HybridWorkspace selection={`${selectedDocId??""}:${selectedFieldKey??""}`}>
        {/* Left Sticky Document Viewer */}
        <div className="min-w-0 xl:sticky xl:top-[128px]">
          <Card className="rounded-xl">
            <CardContent className="p-4">
              <XmlPdfPreviewer
                selectedDocId={selectedDocId}
                onSelectDoc={setSelectedDocId}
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
          <VersionComparison bundleId={detail.id} parentId={detail.parentBundleId} />
          <ContextualDecisionPanel detail={detail} admin onUpdated={onUpdated} onReloadList={onReloadList} />
          {activeTab !== 'ocr' && <SubmissionEligibility detail={detail} admin onUpdated={onUpdated} onReloadList={onReloadList} onSelectField={(documentId, fieldKey) => { setSelectedDocId(documentId); setSelectedFieldKey(fieldKey); setActiveTab('ocr'); }} />}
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
              <span className="truncate">Rà soát OCR</span>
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

          {activeTab === 'match' && <ReconciliationResults detail={detail} onSource={(type,field)=>{
            const candidates=detail.documents.filter(d=>type==='invoice'?d.docType.startsWith('invoice_'):d.docType===type);
            if(candidates.length===1){setSelectedDocId(candidates[0].id);setSelectedFieldKey(field);}
            else if(candidates.length>1){onNotice('Có nhiều tài liệu nguồn. Chọn tệp cần kiểm tra trong vùng chứng từ.');}
            else onNotice('Chưa có tài liệu nguồn tương ứng trong hồ sơ.');
          }}/>}

          <div hidden={activeTab !== 'ocr'}>
            <OcrInlineEditorCard
              detail={detail}
              confidenceThreshold={confidenceThreshold}
              selectedFieldKey={selectedFieldKey}
              selectedDocId={selectedDocId}
              onSelectDoc={setSelectedDocId}
              onSelectField={(documentId, fieldKey) => { setSelectedDocId(documentId); setSelectedFieldKey(fieldKey); }}
              onUpdated={onUpdated}
              onReloadList={onReloadList}
              onNotice={onNotice}
            />
          </div>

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
                      {detail.workflowState === 'ready_to_submit' ? 'Sẵn sàng trình' : detail.workflowState === 'awaiting_approval' ? 'Chờ phê duyệt' : detail.workflowState === 'needs_action' && detail.status === 'proposed_approval' ? 'Cần xử lý' : BUNDLE_STATUS_META[detail.status].label}
                    </Badge>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Thời điểm trình</span>
                    <span className="font-mono">{detail.proposedAt ? formatDateTimeVi(detail.proposedAt) : detail.proposedBy ? 'Đã trình' : 'Chưa trình'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Thời điểm quyết định</span>
                    <span className="font-mono">{detail.decidedAt ? formatDateTimeVi(detail.decidedAt) : 'Chưa quyết định'}</span>
                  </div>
                  {detail.decidedBy && detail.decidedBy === detail.proposedBy && detail.status !== 'rejected' && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-amber-900 dark:text-amber-300">
                      <span>Tự phê duyệt</span>
                      <Badge variant="chestnut">Lịch sử</Badge>
                    </div>
                  )}
                  {detail.decidedBy && detail.status !== 'rejected' && <p>Hình thức {getApprovalMethod(detail, detail.decidedBy) === 'direct' ? 'Phê duyệt trực tiếp' : getApprovalMethod(detail, detail.decidedBy) === 'self' ? 'Tự phê duyệt' : 'Phê duyệt thông thường'}</p>}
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
      </HybridWorkspace>

      {/* Confirm the current evidence before deciding. */}
      {decisionModal && (
        <Dialog
          title={decisionModal === 'approve' ? methodLabel : decisionModal === 'reject' ? 'Từ chối bộ chứng từ' : 'Duyệt ngoại lệ'}
          description={`${detail.bundleCode} · v${detail.version} · ${detail.vendorName ?? 'Nhà cung cấp'} · ${formatVnd(detail.matchResult?.threeWaySummary.invoiceTotalVnd)}`}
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
            <p className="rounded-lg bg-muted p-3 text-sm">{methodLabel}. {method === 'self' ? 'Bạn là người đã trình hồ sơ này. ' : ''}Quyết định và danh tính người thực hiện được ghi vào nhật ký.</p>
            <div className="grid gap-1.5">
              <Label htmlFor="checker-reason-input">{decisionModal === 'approve' ? 'Ghi chú (không bắt buộc)' : 'Lý do quyết định nội bộ'}</Label>
              <Textarea
                id="checker-reason-input"
                rows={3}
                required={decisionModal !== 'approve'}
                minLength={decisionModal === 'approve' ? undefined : 5}
                value={decisionReason}
                onChange={e => setDecisionReason(e.target.value)}
                placeholder={decisionModal === 'approve' ? 'Ghi chú bổ sung…' : 'Nhập lý do (tối thiểu 5 ký tự)…'}
              />
            </div>
            <Label htmlFor="public-decision-reason">Thông tin gửi nhà cung cấp (tùy chọn)</Label>
            <Textarea id="public-decision-reason" value={publicReason} maxLength={2000} onChange={e => setPublicReason(e.target.value)} placeholder="Chỉ nội dung trong ô này được chia sẻ với nhà cung cấp." />
            <ErrorMessage message={decisionError} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setDecisionModal(null)} disabled={deciding}>
                Hủy
              </Button>
              <Button
                type="submit"
                size="sm"
                variant={decisionModal === 'reject' ? 'destructive' : 'default'}
                disabled={deciding || (decisionModal !== 'approve' && decisionReason.trim().length < 5)}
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
