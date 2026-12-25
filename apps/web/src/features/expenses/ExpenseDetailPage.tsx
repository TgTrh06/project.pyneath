import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  ExpenseDetailResponse,
  ExpenseInvoiceRecord,
  InvoiceExtractedFields,
} from '@verune/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  History,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { getPreferences } from '../../shared/api/clients/preferences';
import { expensesApi, uploadExpenseInvoiceSmart } from '../../shared/api/expenses';
import { invalidateViewCache, readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  ActionMorphPill,
  Badge,
  Button,
  Card,
  CopyButton,
  Dialog,
  EmptyState,
  FieldError,
  FileDropzone,
  Input,
  Label,
  Skeleton,
  SlowLoadingNotice,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  getExtractionJobStatusLabel,
  getFraudCodeLabel,
  getFraudFlagMessage,
  useI18n,
} from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { formatDateTimeVi, formatVnd, getFraudSeverityMeta, getRoleLabel } from '../../shared/lib/format';
import { onNotificationArrived } from '../../shared/lib/notificationBus';
import { getExpenseStatusMeta } from './expenseStatus';
import { InvoiceDocumentViewer } from './InvoiceDocumentViewer';

const FIELD_DEFS: Array<{
  key: keyof InvoiceExtractedFields;
  labelVi: string;
  labelEn: string;
  isNumber?: boolean;
}> = [
  { key: 'invoiceNumber', labelVi: 'Số hóa đơn', labelEn: 'Invoice Number' },
  { key: 'invoiceSeries', labelVi: 'Ký hiệu hóa đơn', labelEn: 'Invoice Series' },
  { key: 'issueDate', labelVi: 'Ngày lập hóa đơn', labelEn: 'Issue Date' },
  { key: 'sellerTaxCode', labelVi: 'MST bên bán', labelEn: 'Seller Tax ID' },
  { key: 'buyerTaxCode', labelVi: 'MST bên mua', labelEn: 'Buyer Tax ID' },
  { key: 'subtotalVnd', labelVi: 'Tiền trước thuế (VND)', labelEn: 'Subtotal (VND)', isNumber: true },
  { key: 'vatAmountVnd', labelVi: 'Tiền thuế GTGT (VND)', labelEn: 'VAT Amount (VND)', isNumber: true },
  { key: 'totalVnd', labelVi: 'Tổng tiền thanh toán (VND)', labelEn: 'Grand Total (VND)', isNumber: true },
];

function buildDraft(invoice: ExpenseInvoiceRecord | null): InvoiceExtractedFields {
  const ext = invoice?.extractedFields;
  const edt = invoice?.editedFields;
  return {
    invoiceNumber: edt?.invoiceNumber ?? ext?.invoiceNumber ?? '',
    invoiceSeries: edt?.invoiceSeries ?? ext?.invoiceSeries ?? '',
    issueDate: edt?.issueDate ?? ext?.issueDate ?? '',
    sellerTaxCode: edt?.sellerTaxCode ?? ext?.sellerTaxCode ?? '',
    buyerTaxCode: edt?.buyerTaxCode ?? ext?.buyerTaxCode ?? '',
    subtotalVnd: edt?.subtotalVnd ?? ext?.subtotalVnd ?? 0,
    vatAmountVnd: edt?.vatAmountVnd ?? ext?.vatAmountVnd ?? 0,
    totalVnd: edt?.totalVnd ?? ext?.totalVnd ?? 0,
  };
}

export function ExpenseDetailPage({
  session,
  expenseId,
  onDetailLabel,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  expenseId: string;
  onDetailLabel?: (label: string) => void;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const isAdmin = session.role === 'admin';
  const isStaff = isAdmin || session.role === 'accountant';
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cacheKey = `expense:${expenseId}`;
  const initialCached = readViewCache<ExpenseDetailResponse>(cacheOwner, cacheKey) ?? null;

  const [detail, setDetail] = useState<ExpenseDetailResponse | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(
    initialCached?.activeInvoice?.id ?? null,
  );
  const [ocrThresholdPct, setOcrThresholdPct] = useState<number>(85);

  const [uploading, setUploading] = useState(false);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [savingFields, setSavingFields] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [showOverrideHistory, setShowOverrideHistory] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [proposing, setProposing] = useState(false);
  const [requestingReupload, setRequestingReupload] = useState(false);
  const [deciding, setDeciding] = useState<'approved' | 'rejected' | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionError, setDecisionError] = useState('');

  // Reopen / Cancel modals
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Clarification thread
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const draftDirtyRef = useRef(false);
  const [draft, setDraft] = useState<InvoiceExtractedFields>(() =>
    buildDraft(initialCached?.activeInvoice ?? null),
  );

  const slowLoad = useSlowLoading(loading, 4000);
  const processing = detail?.expense.status === 'processing';
  const slowOcr = useSlowLoading(Boolean(processing), 7500);

  // Wire real user OCR confidence threshold preference
  useEffect(() => {
    let active = true;
    void getPreferences()
      .then(res => {
        if (active && typeof res.preferences?.ocrConfidenceThreshold === 'number') {
          setOcrThresholdPct(res.preferences.ocrConfidenceThreshold);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Warn before closing tab with unsaved field edits
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const load = useCallback(
    async (forceResetDraft = false) => {
      try {
        const res = await expensesApi.getExpenseDetail(expenseId);
        setDetail(res);
        writeViewCache(cacheOwner, cacheKey, res);
        setSelectedInvoiceId(prev =>
          prev && res.invoices.some(i => i.id === prev) ? prev : (res.activeInvoice?.id ?? null),
        );
        if (forceResetDraft || !draftDirtyRef.current) {
          setDraft(buildDraft(res.activeInvoice));
          if (forceResetDraft) {
            draftDirtyRef.current = false;
            setIsDirty(false);
          }
        }
      } catch (err) {
        onNotice((err as Error).message || bi('Không thể tải chi tiết chi phí.', 'Failed to load expense details.'));
      } finally {
        setLoading(false);
      }
    },
    [bi, cacheKey, cacheOwner, expenseId, onNotice],
  );

  useEffect(() => {
    draftDirtyRef.current = false;
    setIsDirty(false);
    const cached = readViewCache<ExpenseDetailResponse>(cacheOwner, cacheKey) ?? null;
    if (cached) {
      setDetail(cached);
      setSelectedInvoiceId(cached.activeInvoice?.id ?? null);
      setDraft(buildDraft(cached.activeInvoice));
      setLoading(false);
    } else {
      setDetail(null);
      setLoading(true);
    }
    void load(true);
  }, [cacheKey, cacheOwner, load]);

  useEffect(() => {
    if (detail?.expense) {
      onDetailLabel?.(`${detail.expense.code} · ${detail.expense.title}`);
    }
  }, [detail?.expense, onDetailLabel]);

  // Instant SSE refresh when OCR completes/fails or invoice/comment/decision updates for this expense
  useEffect(() => {
    return onNotificationArrived(payload => {
      const targetId = typeof payload.metadata?.expenseId === 'string' ? payload.metadata.expenseId : null;
      if (targetId === expenseId) {
        void load(false);
      }
    });
  }, [expenseId, load]);

  // Visibility-aware fallback poll only while OCR is actively processing
  useEffect(() => {
    if (!detail || detail.expense.status !== 'processing') return;
    const poll = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void load(false);
    };
    const t = window.setInterval(poll, 4000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [detail, load]);

  const viewedInvoice = useMemo(() => {
    if (!detail) return null;
    if (selectedInvoiceId) {
      return detail.invoices.find(i => i.id === selectedInvoiceId) ?? detail.activeInvoice;
    }
    return detail.activeInvoice;
  }, [detail, selectedInvoiceId]);

  const previousInvoice = useMemo(() => {
    if (!detail || !viewedInvoice) return null;
    return detail.invoices.find(i => i.version === viewedInvoice.version - 1) ?? null;
  }, [detail, viewedInvoice]);

  const viewingHistorical = Boolean(
    viewedInvoice && detail?.activeInvoice && viewedInvoice.id !== detail.activeInvoice.id,
  );

  const safeNavigateBack = (hash: string) => {
    if (
      isDirty &&
      typeof window !== 'undefined' &&
      !window.confirm(
        bi(
          'Bạn có chỉnh sửa trường hóa đơn chưa lưu. Rời khỏi trang sẽ mất thay đổi?',
          'You have unsaved invoice field edits. Leave this page anyway?',
        ),
      )
    ) {
      return;
    }
    onNavigate(hash);
  };

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadExpenseInvoiceSmart(expenseId, file);
      invalidateViewCache(cacheOwner);
      setShowUploadPanel(false);
      onNotice(
        bi(
          `Đã tải hóa đơn v${res.invoice.version}. Hệ thống đang chạy OCR & Fraud Shield 5 luật.`,
          `Uploaded invoice v${res.invoice.version}. Running OCR & 5-rule Fraud Shield.`,
        ),
      );
      await load(true);
    } catch (err) {
      onNotice((err as Error).message || bi('Tải hóa đơn thất bại.', 'Invoice upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSaveFields = async () => {
    if (!detail?.activeInvoice) return;
    setSavingFields(true);
    try {
      const res = await expensesApi.editFields(expenseId, detail.activeInvoice.id, {
        ...draft,
        ...(overrideReason.trim() ? { overrideReason: overrideReason.trim() } : {}),
      });
      invalidateViewCache(cacheOwner);
      setOverrideReason('');
      draftDirtyRef.current = false;
      setIsDirty(false);
      onNotice(
        res.invoice.matchStatus === 'matched'
          ? bi('Đã lưu chỉnh sửa và đối chiếu lại: khớp toàn bộ 8 trường.', 'Saved edits & re-matched: all 8 fields match.')
          : bi('Đã lưu chỉnh sửa. Vẫn còn điểm lệch dữ liệu cần kiểm tra.', 'Saved edits. Discrepancies remain.'),
      );
      await load(true);
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể lưu chỉnh sửa.', 'Failed to save edits.'));
    } finally {
      setSavingFields(false);
    }
  };

  const handleRetry = async (jobId: string) => {
    setRetryingJobId(jobId);
    try {
      await expensesApi.retryJob(expenseId, jobId);
      invalidateViewCache(cacheOwner);
      onNotice(bi('Đã xếp hàng thử lại tác vụ trích xuất.', 'Extraction job re-queued.'));
      await load();
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể thử lại tác vụ.', 'Failed to retry job.'));
    } finally {
      setRetryingJobId(null);
    }
  };

  const handlePropose = async () => {
    setProposing(true);
    setDecisionError('');
    try {
      await expensesApi.propose(expenseId, decisionReason.trim() ? { note: decisionReason.trim() } : undefined);
      invalidateViewCache(cacheOwner);
      setDecisionReason('');
      onNotice(bi('Đã gửi đề xuất phê duyệt kèm ghi chú tới Quản trị viên.', 'Proposal submitted to Admin.'));
      await load();
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể đề xuất phê duyệt.', 'Failed to submit proposal.'));
    } finally {
      setProposing(false);
    }
  };

  const handleRequestReupload = async () => {
    if (decisionReason.trim().length < 3) {
      setDecisionError(
        bi(
          'Vui lòng nhập lý do yêu cầu nộp lại hóa đơn (tối thiểu 3 ký tự).',
          'Please enter a re-upload reason (at least 3 characters).',
        ),
      );
      return;
    }
    setDecisionError('');
    setRequestingReupload(true);
    try {
      await expensesApi.requestReupload(expenseId, { reason: decisionReason.trim() });
      invalidateViewCache(cacheOwner);
      setDecisionReason('');
      onNotice(bi('Đã gửi yêu cầu nộp lại hóa đơn tới Nhà cung cấp.', 'Re-upload request sent to Vendor.'));
      await load();
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể gửi yêu cầu nộp lại.', 'Failed to request re-upload.'));
    } finally {
      setRequestingReupload(false);
    }
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    const activeInv = detail?.activeInvoice;
    const needsApprovalReason =
      decision === 'approved' &&
      (detail?.expense.status === 'mismatch' ||
        activeInv?.matchStatus === 'mismatch' ||
        (activeInv?.fraudFindings.length ?? 0) > 0);
    if ((decision === 'rejected' || needsApprovalReason) && decisionReason.trim().length < 3) {
      setDecisionError(
        decision === 'rejected'
          ? bi(
              'Vui lòng nhập lý do từ chối (tối thiểu 3 ký tự) để thông báo cho nhà cung cấp.',
              'Enter a rejection reason (at least 3 characters) to notify the vendor.',
            )
          : bi(
              'Hồ sơ có sai lệch hoặc cảnh báo Fraud Shield — bắt buộc nhập lý do phê duyệt (tối thiểu 3 ký tự).',
              'This expense has mismatches or Fraud Shield alerts — an approval reason (3+ chars) is mandatory.',
            ),
      );
      return;
    }
    setDecisionError('');
    setDeciding(decision);
    try {
      await expensesApi.decide(expenseId, { decision, reason: decisionReason.trim() });
      invalidateViewCache(cacheOwner);
      setDecisionReason('');
      onNotice(
        decision === 'approved'
          ? bi('Đã phê duyệt khoản chi phí và thông báo cho nhà cung cấp.', 'Expense approved and vendor notified.')
          : bi('Đã từ chối khoản chi phí và yêu cầu nộp lại hóa đơn.', 'Expense rejected and re-upload requested.'),
      );
      await load();
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể ghi nhận quyết định.', 'Failed to record decision.'));
    } finally {
      setDeciding(null);
    }
  };

  const handleReopen = async (e: FormEvent) => {
    e.preventDefault();
    if (reopenReason.trim().length < 3) return;
    setReopening(true);
    try {
      await expensesApi.reopen(expenseId, { reason: reopenReason.trim() });
      invalidateViewCache(cacheOwner);
      setReopenModalOpen(false);
      setReopenReason('');
      onNotice(bi('Đã mở lại hồ sơ đã phê duyệt và ghi nhận vào sổ kiểm toán SHA-256.', 'Expense reopened & logged in SHA-256 audit chain.'));
      await load(true);
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể mở lại hồ sơ.', 'Failed to reopen expense.'));
    } finally {
      setReopening(false);
    }
  };

  const handleCancelExpense = async (e: FormEvent) => {
    e.preventDefault();
    if (cancelReason.trim().length < 3) return;
    setCancelling(true);
    try {
      await expensesApi.cancel(expenseId, { reason: cancelReason.trim() });
      invalidateViewCache(cacheOwner);
      setCancelModalOpen(false);
      setCancelReason('');
      onNotice(bi('Đã hủy khoản chi phí và thông báo tới nhà cung cấp.', 'Expense cancelled and vendor notified.'));
      await load(true);
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể hủy khoản chi phí.', 'Failed to cancel expense.'));
    } finally {
      setCancelling(false);
    }
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPostingComment(true);
    try {
      await expensesApi.addComment(expenseId, { body: commentBody.trim() });
      setCommentBody('');
      invalidateViewCache(cacheOwner);
      await load(false);
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể gửi trao đổi.', 'Failed to send comment.'));
    } finally {
      setPostingComment(false);
    }
  };

  if (loading) {
    return (
      <section className="flex min-w-0 flex-1 flex-col" aria-busy="true">
        <div className="flex min-h-[68px] shrink-0 items-center justify-between border-b border-border bg-background px-4 py-3 sm:px-6">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-60" />
            <Skeleton className="h-3 w-36" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        </div>
        <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
          <SlowLoadingNotice visible={slowLoad} onRetry={() => void load(true)} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="space-y-2 p-4">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-5 w-32" />
              </Card>
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="space-y-3 p-4">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-[360px] w-full rounded-lg" />
            </Card>
            <Card className="space-y-4 p-4">
              <Skeleton className="h-4 w-48" />
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </section>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <Card>
          <EmptyState
            title={bi('Không tìm thấy khoản chi phí', 'Expense not found')}
            description={bi(
              'Hồ sơ có thể đã bị xóa hoặc bạn không thuộc quyền truy cập của khoản chi phí này.',
              'This expense may have been removed or you do not have access to it.',
            )}
            action={
              <Button variant="outline" size="sm" onClick={() => onNavigate('expenses')}>
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>{bi('Quay lại danh sách', 'Back to list')}</span>
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const { expense, activeInvoice, invoices, jobs, comments = [] } = detail;
  const isApproved = expense.status === 'approved';
  const isCancelled = expense.status === 'cancelled';
  const locked = isApproved || isCancelled;
  const uploadBlocked = locked || expense.status === 'proposed';
  const statusMeta = getExpenseStatusMeta(expense.status, locale);
  const displayInvoice = viewedInvoice ?? activeInvoice;
  const displayFields = viewingHistorical ? buildDraft(displayInvoice) : draft;
  const mismatchFieldMap = new Map(
    (displayInvoice?.mismatchReasons ?? []).map(r => [r.field, r]),
  );
  const fileUrl = displayInvoice ? expensesApi.invoiceFileUrl(expense.id, displayInvoice.id) : null;

  return (
    <section className="flex min-w-0 flex-1 flex-col" data-dirty={isDirty ? 'true' : 'false'}>
      <WorkspaceHeader
        icon="receipt"
        title={`${expense.code} · ${expense.title}`}
        badge={
          <div className="flex items-center gap-1.5">
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            <CopyButton value={expense.code} label={bi('Sao chép mã chi phí', 'Copy expense code')} compact />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => safeNavigateBack('expenses')}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>{bi('Danh sách', 'List')}</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void load(true)}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            {isAdmin && isApproved && (
              <Button
                variant="outline"
                size="sm"
                data-testid="reopen-expense-btn"
                onClick={() => setReopenModalOpen(true)}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{bi('Mở lại hồ sơ', 'Reopen')}</span>
              </Button>
            )}
            {isAdmin && !locked && (
              <Button
                variant="ghost"
                size="sm"
                data-testid="cancel-expense-btn"
                onClick={() => setCancelModalOpen(true)}
                className="text-muted-foreground hover:text-rose"
              >
                <XCircle className="size-3.5" aria-hidden="true" />
                <span>{bi('Hủy khoản chi', 'Cancel')}</span>
              </Button>
            )}
            {!uploadBlocked && (
              <Button
                size="sm"
                onClick={() => setShowUploadPanel(v => !v)}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileUp className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {uploading
                    ? bi('Đang tải…', 'Uploading…')
                    : activeInvoice
                      ? `${bi('Tải bản mới', 'Upload new')} (v${invoices.length + 1})`
                      : bi('Tải hóa đơn', 'Upload invoice')}
                </span>
              </Button>
            )}
          </div>
        }
      />

      <div key={expense.id} className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* Collapsible Drag-and-Drop Upload Panel */}
        {showUploadPanel && !uploadBlocked && (
          <Card className="page-enter border-primary/30 p-4">
            <FileDropzone
              compact
              data-testid="detail-upload-dropzone"
              loading={uploading}
              onFileSelect={file => void handleUploadFile(file)}
              onError={msg => onNotice(msg)}
              title={bi(
                `Kéo thả hóa đơn phiên bản v${invoices.length + 1} vào đây hoặc nhấn để chọn tệp`,
                `Drop invoice version v${invoices.length + 1} here or click to select`,
              )}
              subtitle={bi(
                'Hỗ trợ XML NĐ123 (khuyến nghị), PDF, JPG, PNG · tối đa 25MB',
                'Supports Decree 123 XML (recommended), PDF, JPG, PNG · max 25MB',
              )}
            />
          </Card>
        )}

        {/* Live 3-Step Extraction Progress Stepper */}
        {(uploading || processing) && (
          <Card
            className="page-enter border-emerald/35 bg-emerald-soft/45 p-4"
            data-testid="ocr-extraction-stepper"
            role="status"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-foreground">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-4 animate-spin text-emerald" aria-hidden="true" />
                <span>
                  {uploading
                    ? bi('Đang tải tệp hóa đơn lên lưu trữ bảo mật…', 'Uploading invoice to secure storage…')
                    : bi(
                        'Hệ thống đang trích xuất 8 trường OCR & quét Fraud Shield 5 luật…',
                        'Extracting 8 OCR fields & running 5-rule Fraud Shield…',
                      )}
                </span>
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {bi('Cập nhật tự động qua SSE', 'Live SSE sync')}
              </span>
            </div>
            <ol className="mt-3 mb-0 grid list-none gap-2 p-0 text-xs sm:grid-cols-3">
              {[
                { label: bi('1. Tiếp nhận tệp', '1. Ingest document'), state: uploading ? 'active' : 'done' },
                { label: bi('2. Trích xuất 8 trường NĐ123', '2. Extract 8 Decree 123 fields'), state: uploading ? 'pending' : 'active' },
                { label: bi('3. Quét Fraud Shield 5 luật', '3. 5-Rule Fraud Shield'), state: 'pending' },
              ].map(step => (
                <li
                  key={step.label}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2',
                    step.state === 'done'
                      ? 'border-emerald/35 bg-card text-emerald'
                      : step.state === 'active'
                        ? 'border-emerald bg-card font-medium text-foreground'
                        : 'border-border/70 bg-background/70 text-muted-foreground',
                  )}
                >
                  {step.state === 'done' ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald" aria-hidden="true" />
                  ) : step.state === 'active' ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-emerald" aria-hidden="true" />
                  ) : (
                    <span className="size-2 shrink-0 rounded-full bg-muted-foreground/40" aria-hidden="true" />
                  )}
                  <span>{step.label}</span>
                </li>
              ))}
            </ol>
            {slowOcr && (
              <p className="m-0 mt-2.5 text-[11px] text-muted-foreground">
                {bi(
                  'Ảnh scan độ phân giải cao có thể mất thêm vài giây để OCR. Trang sẽ tự làm mới ngay khi xong.',
                  'High-resolution scanned documents may take a few extra seconds. This view refreshes automatically.',
                )}
              </p>
            )}
          </Card>
        )}

        {/* Reopened / Cancelled status callout */}
        {(expense.reopenedReason || expense.cancelledReason) && (
          <Card className="border-amber/35 bg-amber-soft/45 px-4 py-3 text-xs">
            {expense.cancelledReason ? (
              <div>
                <strong className="text-rose">{bi('Khoản chi đã hủy:', 'Expense cancelled:')}</strong>{' '}
                <span className="text-foreground">{expense.cancelledReason}</span>
              </div>
            ) : (
              <div>
                <strong className="text-amber">{bi('Hồ sơ đã được mở lại:', 'Reopened after approval:')}</strong>{' '}
                <span className="text-foreground">{expense.reopenedReason}</span>
              </div>
            )}
          </Card>
        )}

        {/* Expected amounts strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">{bi('Nhà cung cấp', 'Vendor')}</div>
            <div className="mt-1 font-semibold text-foreground">{expense.vendorName || expense.vendorId}</div>
            {expense.vendorTaxCode && (
              <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                <span>MST: {expense.vendorTaxCode}</span>
                <CopyButton value={expense.vendorTaxCode} label={bi('Sao chép MST', 'Copy Tax ID')} compact />
              </div>
            )}
          </Card>
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">{bi('Tiền trước thuế dự kiến', 'Expected Subtotal')}</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
              {formatVnd(expense.expectedSubtotalVnd, locale)}
            </div>
          </Card>
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">
              {bi('Thuế GTGT dự kiến', 'Expected VAT')}
              {typeof expense.vatRatePct === 'number' ? ` (${expense.vatRatePct}%)` : ''}
            </div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
              {formatVnd(expense.expectedVatVnd, locale)}
            </div>
          </Card>
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">{bi('Tổng thanh toán dự kiến', 'Expected Grand Total')}</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-primary">
              {formatVnd(expense.expectedTotalVnd, locale)}
            </div>
          </Card>
        </div>

        {/* Always-on Fraud Shield Banner */}
        {displayInvoice && displayInvoice.fraudFindings.length > 0 && (
          <div
            className="rounded-xl border border-rose/35 bg-rose-soft/75 p-4 text-xs"
            data-testid="fraud-shield-banner"
          >
            <div className="flex items-center gap-2 font-semibold text-rose">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {bi(
                  `Fraud Shield phát hiện ${displayInvoice.fraudFindings.length} cảnh báo rủi ro`,
                  `Fraud Shield flagged ${displayInvoice.fraudFindings.length} risk alerts`,
                )}
              </span>
            </div>
            <ul className="mt-2.5 mb-0 list-none space-y-1.5 pl-0">
              {displayInvoice.fraudFindings.map((f, idx) => {
                const sev = getFraudSeverityMeta(f.severity, locale);
                return (
                  <li key={`${f.code}-${idx}`} className="flex flex-wrap items-start gap-2 text-foreground">
                    <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] ${sev.className}`}>
                      {sev.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">
                        {locale === 'en' ? getFraudCodeLabel(f.code, locale) : f.titleVi}:
                      </span>{' '}
                      <span className="text-muted-foreground">{getFraudFlagMessage(f, locale)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Split Mainline Workbench: Original Document Viewer + 8-Field Verification */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Left: Rich Document Viewer + Clickable Version Selector */}
          <Card className="flex flex-col p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-primary" aria-hidden="true" />
                <h2 className="m-0 text-sm font-semibold text-foreground">
                  {bi('Chứng từ gốc', 'Source Document')}
                </h2>
                {viewingHistorical && (
                  <Badge variant="outline">{bi('Bản lịch sử (chỉ đọc)', 'Historical (read-only)')}</Badge>
                )}
              </div>
              {displayInvoice && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="max-w-[180px] truncate" title={displayInvoice.filename}>
                    {displayInvoice.filename}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                    v{displayInvoice.version}
                  </span>
                  {fileUrl && (
                    <a
                      href={fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-foreground hover:text-primary"
                      title={bi('Tải xuống chứng từ gốc', 'Download original document')}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {displayInvoice ? (
              <InvoiceDocumentViewer
                expenseId={expense.id}
                invoice={displayInvoice}
                vendorName={expense.vendorName}
                organizationName={session.organizationName}
              />
            ) : (
              <div className="my-auto py-2">
                {!uploadBlocked ? (
                  <FileDropzone
                    data-testid="empty-invoice-dropzone"
                    loading={uploading}
                    onFileSelect={file => void handleUploadFile(file)}
                    onError={msg => onNotice(msg)}
                    title={bi('Chưa có hóa đơn — Kéo thả hoặc nhấn chọn tệp', 'No invoice yet — Drop or click to upload')}
                    subtitle={bi(
                      'Tải lên XML NĐ123, PDF hoặc ảnh scan để Vero tự động trích xuất 8 trường & quét Fraud Shield',
                      'Upload Decree 123 XML, PDF, or scan image for automated 8-field OCR & Fraud Shield',
                    )}
                  />
                ) : (
                  <EmptyState
                    title={bi('Chưa có hóa đơn được tải lên', 'No invoice uploaded')}
                    description={bi('Hồ sơ đã khóa tải lên.', 'Uploads are locked for this status.')}
                  />
                )}
              </div>
            )}

            {/* Clickable Multi-Version Selector + Diff against previous version */}
            {invoices.length > 1 && (
              <div className="mt-3 space-y-2 border-t border-border pt-3 text-[11.5px]">
                <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                  <span>{bi('Phiên bản đã nộp:', 'Submitted versions:')}</span>
                  {invoices.map(inv => {
                    const selected = inv.id === displayInvoice?.id;
                    return (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => setSelectedInvoiceId(inv.id)}
                        className={cn(
                          'cursor-pointer rounded-md border px-2 py-0.5 font-mono transition-colors',
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-muted/50 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                        )}
                      >
                        v{inv.version}
                        {inv.isActive ? ` · ${bi('Hiện hành', 'Active')}` : ''}
                      </button>
                    );
                  })}
                </div>
                {previousInvoice && displayInvoice?.extractedFields && previousInvoice.extractedFields && (
                  <div className="rounded-lg border border-border/80 bg-muted/25 px-3 py-2 text-[11.5px] text-muted-foreground">
                    <strong className="text-foreground">
                      {bi(`So sánh v${displayInvoice.version} với v${previousInvoice.version}:`, `Diff v${displayInvoice.version} vs v${previousInvoice.version}:`)}
                    </strong>{' '}
                    {(() => {
                      const diffs: string[] = [];
                      for (const f of FIELD_DEFS) {
                        const prevVal = previousInvoice.extractedFields?.[f.key];
                        const currVal = displayInvoice.extractedFields?.[f.key];
                        if (prevVal !== currVal) {
                          diffs.push(`${locale === 'en' ? f.labelEn : f.labelVi}: ${prevVal || '—'} → ${currVal || '—'}`);
                        }
                      }
                      return diffs.length > 0
                        ? diffs.join(' · ')
                        : bi('Không có thay đổi giá trị 8 trường trích xuất.', 'No differences across the 8 extracted fields.');
                    })()}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Right: 8 Extracted Fields (with Confidence + Mismatch Highlights) + Workflow Actions */}
          <Card className="flex flex-col gap-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-sm font-semibold text-foreground">
                  {bi('8 trường trích xuất & Đối chiếu', '8-Field Extraction & Verification')}
                </h2>
                <p className="m-0 mt-0.5 text-[11.5px] text-muted-foreground">
                  {bi(
                    `Ngưỡng cảnh báo độ tin cậy OCR đang bật: ${ocrThresholdPct}%`,
                    `Active OCR low-confidence warning threshold: ${ocrThresholdPct}%`,
                  )}
                </p>
              </div>
              {displayInvoice && (
                <Badge
                  variant={
                    displayInvoice.matchStatus === 'matched'
                      ? 'success'
                      : displayInvoice.matchStatus === 'mismatch'
                        ? 'chestnut'
                        : 'secondary'
                  }
                >
                  {displayInvoice.matchStatus === 'matched' ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="size-3" aria-hidden="true" /> {bi('Khớp 8 trường', 'All 8 Matched')}
                    </span>
                  ) : displayInvoice.matchStatus === 'mismatch' ? (
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="size-3" aria-hidden="true" /> {bi('Lệch dữ liệu', 'Mismatch')}
                    </span>
                  ) : (
                    bi('Đang xử lý', 'Processing')
                  )}
                </Badge>
              )}
            </div>

            {displayInvoice && displayInvoice.mismatchReasons.length > 0 && (
              <div className="rounded-lg border border-amber/30 bg-amber-soft/75 p-3 text-xs">
                <div className="font-semibold text-amber">{bi('Lý do lệch dữ liệu:', 'Discrepancies found:')}</div>
                <ul className="mt-1 mb-0 list-disc space-y-1 pl-5 text-foreground">
                  {displayInvoice.mismatchReasons.map((r, i) => (
                    <li key={`${r.code}-${i}`}>{r.messageVi}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {FIELD_DEFS.map(field => {
                const value = displayFields[field.key];
                const mismatch = mismatchFieldMap.get(field.key);
                const rawConf = displayInvoice?.fieldConfidences?.[field.key];
                const confPct = typeof rawConf === 'number' ? Math.round(rawConf * 100) : null;
                const lowConfidence = confPct !== null && confPct < ocrThresholdPct;
                const ocrOriginal = displayInvoice?.extractedFields?.[field.key];
                const wasEdited =
                  displayInvoice?.editedFields &&
                  displayInvoice.editedFields[field.key] !== undefined &&
                  displayInvoice.editedFields[field.key] !== ocrOriginal;

                return (
                  <label key={field.key} className="grid gap-1 text-[13px]">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-medium text-muted-foreground">
                        {locale === 'en' ? field.labelEn : field.labelVi}
                      </span>
                      <div className="flex items-center gap-1">
                        {lowConfidence && (
                          <span
                            data-testid={`low-conf-${field.key}`}
                            className="rounded border border-amber/40 bg-amber-soft px-1.5 py-0.2 font-mono text-[10.5px] font-semibold text-amber"
                            title={bi('Độ tin cậy OCR thấp hơn ngưỡng cài đặt cá nhân', 'OCR confidence below your configured threshold')}
                          >
                            OCR {confPct}%
                          </span>
                        )}
                        {wasEdited && (
                          <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.2 text-[10.5px] font-medium text-primary">
                            {bi('Đã sửa', 'Edited')}
                          </span>
                        )}
                      </div>
                    </div>
                    <Input
                      type={field.isNumber ? 'number' : 'text'}
                      disabled={!isStaff || locked || processing || !activeInvoice || viewingHistorical}
                      value={String(value ?? '')}
                      className={cn(
                        field.isNumber && 'font-mono tabular-nums',
                        mismatch && 'border-amber/70 bg-amber-soft/20 focus-visible:border-amber',
                        lowConfidence && !mismatch && 'border-amber/50',
                      )}
                      onChange={e => {
                        draftDirtyRef.current = true;
                        setIsDirty(true);
                        setDraft(prev => ({
                          ...prev,
                          [field.key]: field.isNumber
                            ? Number.parseInt(e.target.value, 10) || 0
                            : e.target.value,
                        }));
                      }}
                    />
                    {mismatch && mismatch.expected !== undefined && mismatch.expected !== null && (
                      <span className="text-[11px] font-medium text-amber">
                        {bi('Dự kiến:', 'Expected:')}{' '}
                        <span className="font-mono">
                          {typeof mismatch.expected === 'number'
                            ? formatVnd(mismatch.expected, locale)
                            : String(mismatch.expected)}
                        </span>
                      </span>
                    )}
                    {wasEdited && ocrOriginal !== undefined && (
                      <span className="text-[11px] text-muted-foreground">
                        {bi('OCR gốc:', 'Original OCR:')}{' '}
                        <span className="font-mono">
                          {typeof ocrOriginal === 'number' ? formatVnd(ocrOriginal, locale) : String(ocrOriginal || '—')}
                        </span>
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            {isStaff && activeInvoice && !locked && !viewingHistorical && (
              <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3">
                {isDirty && (
                  <div className="space-y-1">
                    <Label htmlFor="override-reason" className="text-[11.5px] text-muted-foreground">
                      {bi('Lý do chỉnh sửa dữ liệu OCR (lưu vào Audit Chain)', 'Override reason (recorded in Audit Chain)')}
                    </Label>
                    <Input
                      id="override-reason"
                      value={overrideReason}
                      onChange={e => setOverrideReason(e.target.value)}
                      placeholder={bi('VD: Sửa số hóa đơn đọc nhầm từ ảnh scan mờ', 'e.g. Corrected blurred scan digit')}
                      className="h-9 text-xs"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={processing}
                    onClick={() => {
                      draftDirtyRef.current = true;
                      setIsDirty(true);
                      setDraft(prev => ({ ...prev, totalVnd: prev.subtotalVnd + prev.vatAmountVnd }));
                    }}
                  >
                    <Calculator className="size-3.5" aria-hidden="true" />
                    <span>{bi('Tự tính Tổng = Hàng + GTGT', 'Auto-sum Subtotal + VAT')}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={savingFields}
                    disabled={processing}
                    onClick={() => void handleSaveFields()}
                  >
                    {savingFields
                      ? bi('Đang đối chiếu lại…', 'Re-matching…')
                      : bi('Lưu chỉnh sửa & Đối chiếu lại', 'Save & Re-match')}
                  </Button>
                </div>
              </div>
            )}

            {/* Field Override Audit History */}
            {displayInvoice && (displayInvoice.overrideHistory?.length ?? 0) > 0 && (
              <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowOverrideHistory(v => !v)}
                  className="flex w-full cursor-pointer items-center justify-between text-left font-medium text-foreground"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <History className="size-3.5 text-primary" aria-hidden="true" />
                    <span>
                      {bi(
                        `Lịch sử chỉnh sửa thủ công (${displayInvoice.overrideHistory.length})`,
                        `Manual override history (${displayInvoice.overrideHistory.length})`,
                      )}
                    </span>
                  </span>
                  <span className="text-[11px] text-primary">
                    {showOverrideHistory ? bi('Thu gọn', 'Hide') : bi('Xem chi tiết', 'Inspect')}
                  </span>
                </button>
                {showOverrideHistory && (
                  <ul className="mt-2 mb-0 list-none space-y-2 border-t border-border pt-2 pl-0">
                    {displayInvoice.overrideHistory.map((rec, idx) => (
                      <li key={idx} className="space-y-0.5 text-[11.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-muted-foreground">
                          <span className="font-semibold text-foreground">{rec.actorRole}</span>
                          <span className="font-mono">{formatDateTimeVi(rec.at, locale)}</span>
                        </div>
                        {rec.reason && <div className="text-foreground">“{rec.reason}”</div>}
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {Object.entries(rec.changes)
                            .map(([k, diff]) => `${k}: ${String(diff.before)} → ${String(diff.after)}`)
                            .join(' · ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Approval / Proposal / Request Re-upload Panel */}
            {isStaff && !locked && (
              expense.status === 'assigned' && !activeInvoice ? (
                <div
                  data-testid="awaiting-invoice-callout"
                  className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/25 px-4 py-3.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-foreground">
                      {bi('Đang chờ hóa đơn đầu vào để đối chiếu', 'Awaiting incoming invoice for verification')}
                    </div>
                    <p className="m-0 text-muted-foreground">
                      {bi(
                        'Chức năng đề xuất & phê duyệt sẽ tự mở sau khi nhà cung cấp hoặc nhân sự tải hóa đơn XML/PDF/ảnh lên.',
                        'Proposal and approval actions unlock automatically once an XML/PDF/image invoice is uploaded.',
                      )}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setShowUploadPanel(true)}>
                    <FileUp className="size-3.5" aria-hidden="true" />
                    <span>{bi('Tải hóa đơn ngay', 'Upload invoice now')}</span>
                  </Button>
                </div>
              ) : (
                <div className="mt-auto space-y-2.5 border-t border-border pt-4">
                  <div>
                    <Input
                      placeholder={
                        isAdmin
                          ? bi(
                              'Ghi chú duyệt hoặc lý do từ chối (bắt buộc khi từ chối / duyệt ngoại lệ)',
                              'Approval note or rejection reason (mandatory on reject / flagged approval)',
                            )
                          : bi(
                              'Ghi chú đề xuất duyệt hoặc lý do yêu cầu NCC nộp lại hóa đơn',
                              'Proposal note for Admin, or reason to request Vendor re-upload',
                            )
                      }
                      value={decisionReason}
                      onChange={e => {
                        setDecisionReason(e.target.value);
                        if (decisionError) setDecisionError('');
                      }}
                      aria-invalid={Boolean(decisionError) || undefined}
                      aria-describedby={decisionError ? 'decision-reason-err' : undefined}
                    />
                    <FieldError id="decision-reason-err" message={decisionError} />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    {session.role === 'accountant' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={requestingReupload}
                          disabled={processing || proposing}
                          data-testid="request-reupload-btn"
                          onClick={() => void handleRequestReupload()}
                        >
                          {bi('Yêu cầu NCC nộp lại', 'Request Re-upload')}
                        </Button>
                        <ActionMorphPill
                          size="sm"
                          status={proposing ? 'loading' : 'idle'}
                          disabled={processing || requestingReupload}
                          idleLabel={bi('Đề xuất phê duyệt', 'Propose Approval')}
                          loadingLabel={bi('Đang gửi đề xuất…', 'Submitting…')}
                          onClick={() => void handlePropose()}
                        />
                      </>
                    )}
                    {isAdmin && (
                      <>
                        <Button
                          size="sm"
                          variant="destructive"
                          loading={deciding === 'rejected'}
                          disabled={processing || deciding !== null}
                          onClick={() => void handleDecision('rejected')}
                        >
                          {bi('Từ chối (yêu cầu nộp lại)', 'Reject & Request Re-upload')}
                        </Button>
                        <ActionMorphPill
                          size="sm"
                          status={deciding === 'approved' ? 'loading' : 'idle'}
                          disabled={processing || deciding !== null}
                          idleLabel={bi('Phê duyệt chi phí', 'Approve Expense')}
                          loadingLabel={bi('Đang phê duyệt…', 'Approving…')}
                          idleIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
                          onClick={() => void handleDecision('approved')}
                        />
                      </>
                    )}
                  </div>
                </div>
              )
            )}

            {expense.proposalNote && (
              <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-[13px]">
                <span className="font-semibold text-foreground">{bi('Ghi chú đề xuất của Kế toán:', 'Accountant proposal note:')}</span>{' '}
                <span className="text-muted-foreground">{expense.proposalNote}</span>
              </div>
            )}

            {expense.decisionReason && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-[13px]">
                <span className="font-semibold text-foreground">{bi('Ghi chú quyết định:', 'Decision note:')}</span>{' '}
                <span className="text-muted-foreground">{expense.decisionReason}</span>
              </div>
            )}
          </Card>
        </div>

        {/* Clarification Thread (Accountant <-> Vendor <-> Admin) */}
        <Card className="p-4 sm:p-5" data-testid="clarification-thread">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="size-4 text-primary" aria-hidden="true" />
              <h3 className="m-0 text-[15px] font-semibold text-foreground">
                {bi('Trao đổi & Giải trình hóa đơn', 'Clarification Thread')}
              </h3>
              <Badge variant="secondary">{comments.length}</Badge>
            </div>
            <span className="text-[12px] text-muted-foreground">
              {bi('Thông báo tức thì tới Kế toán / NCC / Quản trị viên', 'Real-time notifications across Staff & Vendor')}
            </span>
          </div>

          {comments.length === 0 ? (
            <p className="m-0 mb-3 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-4 text-center text-[13px] text-muted-foreground">
              {bi(
                'Chưa có trao đổi nào. Hãy nhắn trực tiếp tại đây để hỏi lại NCC về chênh lệch thuế, ký hiệu hóa đơn hoặc chứng từ bổ sung.',
                'No comments yet. Message the vendor or accounting team directly regarding variances or supporting evidence.',
              )}
            </p>
          ) : (
            <div className="mb-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {comments.map(c => {
                const isMine = c.authorId === session.subject;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      'rounded-xl border px-3.5 py-2.5 text-[13px]',
                      isMine ? 'border-primary/25 bg-primary/[0.06]' : 'border-border bg-muted/25',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                      <div className="flex items-center gap-1.5">
                        <strong className="text-foreground">{c.authorName}</strong>
                        <Badge variant="outline" className="text-[10.5px]">
                          {getRoleLabel(c.authorRole as 'admin' | 'accountant' | 'vendor', locale)}
                        </Badge>
                      </div>
                      <span className="font-mono text-muted-foreground">
                        {formatDateTimeVi(c.createdAt, locale)}
                      </span>
                    </div>
                    <p className="m-0 mt-1.5 whitespace-pre-wrap text-foreground">{c.body}</p>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handlePostComment} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Textarea
                rows={2}
                value={commentBody}
                onChange={e => setCommentBody(e.target.value)}
                onKeyDown={e => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && commentBody.trim()) {
                    e.preventDefault();
                    void handlePostComment(e);
                  }
                }}
                placeholder={bi(
                  'Nhập nội dung trao đổi giải trình… (Ctrl + Enter để gửi nhanh)',
                  'Write a clarification message… (Ctrl + Enter to send)',
                )}
                className="min-h-[60px] text-sm"
              />
            </div>
            <Button type="submit" size="sm" loading={postingComment} disabled={!commentBody.trim()}>
              <Send className="size-3.5" aria-hidden="true" />
              <span>{bi('Gửi trao đổi', 'Send')}</span>
            </Button>
          </form>
        </Card>

        {/* Extraction Jobs & Retry */}
        {jobs.length > 0 && (
          <Card className="overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <h3 className="m-0 text-[15px] font-semibold text-foreground">
                {bi('Lịch sử tác vụ trích xuất OCR', 'OCR Extraction Job History')}
              </h3>
            </div>
            <Table embedded>
              <TableHeader>
                <TableRow>
                  <TableHead>{bi('Mã Job', 'Job ID')}</TableHead>
                  <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                  <TableHead>{bi('Lần thử', 'Attempts')}</TableHead>
                  <TableHead>{bi('Cập nhật', 'Updated')}</TableHead>
                  <TableHead>{bi('Lỗi gần nhất', 'Last Error')}</TableHead>
                  <TableHead className="text-right">{bi('Thao tác', 'Action')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map(job => (
                  <TableRow key={job.id}>
                    <TableCell className="whitespace-nowrap font-mono text-foreground">
                      {job.id.slice(0, 8)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant={
                          job.status === 'failed'
                            ? 'destructive'
                            : job.status === 'completed'
                              ? 'success'
                              : 'secondary'
                        }
                      >
                        {getExtractionJobStatusLabel(job.status, locale)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono tabular-nums">
                      {job.attempts}/{job.maxAttempts}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-muted-foreground tabular-nums">
                      {formatDateTimeVi(job.updatedAt, locale)}
                    </TableCell>
                    <TableCell className="text-rose">
                      <div className="max-w-[280px] truncate" title={job.lastError || undefined}>
                        {job.lastError || '—'}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      {isStaff && job.status === 'failed' && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={retryingJobId === job.id}
                          onClick={() => void handleRetry(job.id)}
                        >
                          {bi('Thử lại', 'Retry')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>

      {/* Reopen Approved Expense Dialog */}
      {reopenModalOpen && (
        <Dialog
          title={bi('Mở lại hồ sơ đã phê duyệt', 'Reopen Approved Expense')}
          description={bi(
            'Thao tác này mở khóa hồ sơ để rà soát lại và được niêm phong đầy đủ vào Sổ kiểm toán SHA-256.',
            'This unlocks the expense for revision and seals the reason in the SHA-256 Audit Ledger.',
          )}
          onClose={() => setReopenModalOpen(false)}
        >
          <form onSubmit={handleReopen} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="reopen-reason" className="text-xs">
                {bi('Lý do mở lại (bắt buộc, tối thiểu 3 ký tự)', 'Reopen reason (required, min 3 chars)')}
              </Label>
              <Textarea
                id="reopen-reason"
                rows={3}
                value={reopenReason}
                onChange={e => setReopenReason(e.target.value)}
                placeholder={bi('VD: Phê duyệt nhầm kỳ kê khai thuế, cần nhà cung cấp điều chỉnh hóa đơn', 'e.g. Approved under wrong tax period')}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setReopenModalOpen(false)}>
                {bi('Đóng', 'Close')}
              </Button>
              <Button type="submit" size="sm" loading={reopening} disabled={reopenReason.trim().length < 3}>
                {bi('Xác nhận mở lại', 'Confirm Reopen')}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {/* Cancel Expense Dialog */}
      {cancelModalOpen && (
        <Dialog
          title={bi('Hủy khoản chi phí', 'Cancel Expense')}
          description={bi(
            'Hồ sơ sẽ chuyển sang trạng thái Đã hủy và không tính vào công nợ phải trả.',
            'This expense will move to Cancelled and be excluded from accounts payable.',
          )}
          onClose={() => setCancelModalOpen(false)}
        >
          <form onSubmit={handleCancelExpense} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cancel-reason" className="text-xs">
                {bi('Lý do hủy (bắt buộc, tối thiểu 3 ký tự)', 'Cancellation reason (required, min 3 chars)')}
              </Label>
              <Textarea
                id="cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={e => setCancelReason(e.target.value)}
                placeholder={bi('VD: Hủy đơn đặt hàng theo thỏa thuận hai bên', 'e.g. Order cancelled by mutual agreement')}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setCancelModalOpen(false)}>
                {bi('Đóng', 'Close')}
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="destructive"
                loading={cancelling}
                disabled={cancelReason.trim().length < 3}
              >
                {bi('Xác nhận hủy khoản chi', 'Confirm Cancel')}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
