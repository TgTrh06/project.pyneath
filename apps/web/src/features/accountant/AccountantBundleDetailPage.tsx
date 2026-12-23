import {VersionComparison} from '../../shared/components/reconciliation/VersionComparison';
import { ContextualDecisionPanel } from '../../shared/components/reconciliation/ContextualDecisionPanel';
import { SubmissionEligibility } from '../../shared/components/reconciliation/SubmissionEligibility';
import { getApprovalBlockers } from '@pyneath/contracts';
import { ReconciliationResults } from '../../shared/components/reconciliation/ReconciliationResults';
import { HybridWorkspace } from '../../shared/components/reconciliation/HybridWorkspace';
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
  const [selectedDocId,setSelectedDocId] = useState<string | null>(null);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [makerNote, setMakerNote] = useState('');
  const [proposing, setProposing] = useState(false);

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

  const handleProposeApproval = async () => {
    if (!detail || proposing) return;
    setProposing(true);
    try {
      const res = await proposeApproval(detail.id, { note: makerNote.trim() || undefined, kind: detail.eligibility?.exceptionAllowed ? 'exception' : 'normal', expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: detail.smartReview?.policy.revision });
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

  const approvalBlockers = getApprovalBlockers(detail);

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
        subtitle={`NCC ${detail.vendorName ?? detail.vendorTaxCode ?? '—'} · ${formatVnd(detail.matchResult?.threeWaySummary.invoiceTotalVnd)} · HĐ ${detail.invoiceNumber ?? 'Chưa trích xuất'}`}
        fieldCorrectionRate={detail.correctionRate ?? null}
        ocrEditedFieldsCount={detail.smartReview?.changedCount}
        ocrTotalFieldsCount={detail.smartReview?.comparableCount}
        backLabel="Hàng đợi đối chiếu"
        onBack={onBack}
        actions={
          <>
            <span className="mr-auto text-xs text-muted-foreground">{approvalBlockers.length ? `${approvalBlockers.length} điều kiện cần kiểm tra` : "Kiểm tra bằng chứng trước khi quyết định"}</span>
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
              disabled={proposing || !!detail.proposedBy || approvalBlockers.length > 0}
              onClick={() => void handleProposeApproval()}
              data-testid="maker-propose-btn"
              className="h-8 gap-1.5 text-xs"
            >
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{proposing ? 'Đang gửi…' : detail.eligibility?.exceptionAllowed ? 'Trình ngoại lệ' : 'Trình phê duyệt'}</span>
            </Button>
          </>
        }
      />

      {/* Split-Pane 50/50 */}
      <HybridWorkspace selection={`${selectedDocId??""}:${selectedFieldKey??""}`}>
        {/* Left Sticky Document Viewer */}
        <div className="min-w-0 xl:sticky xl:top-[128px]">
          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Chứng từ gốc &amp; Định vị OCR</CardTitle>
            </CardHeader>
            <CardContent>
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

        {/* Right 3-Tab Inspector */}
        <div className="grid min-w-0 content-start gap-4">
          <VersionComparison bundleId={detail.id} parentId={detail.parentBundleId} />
          <ContextualDecisionPanel detail={detail} onUpdated={onUpdated} onReloadList={onReloadList} />
          {activeTab !== 'ocr' && <SubmissionEligibility detail={detail}  onUpdated={onUpdated} onReloadList={onReloadList} onSelectField={(documentId, fieldKey) => { setSelectedDocId(documentId); setSelectedFieldKey(fieldKey); setActiveTab('ocr'); }} />}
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
        </div>
      </HybridWorkspace>
    </div>
  );
}
