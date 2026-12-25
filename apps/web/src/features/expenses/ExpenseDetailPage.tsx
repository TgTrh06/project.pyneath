import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { ExpenseDetailResponse, InvoiceExtractedFields } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi, uploadExpenseInvoiceSmart } from '../../shared/api/expenses';
import { invalidateViewCache, readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  ActionMorphPill,
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  FieldError,
  Input,
  Skeleton,
  SlowLoadingNotice,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { formatDateTimeVi, formatVnd, FRAUD_SEVERITY_META } from '../../shared/lib/format';
import { onNotificationArrived } from '../../shared/lib/notificationBus';
import { getExpenseStatusMeta } from './expenseStatus';

const FIELD_LABELS: Array<{ key: keyof InvoiceExtractedFields; label: string; isNumber?: boolean }> = [
  { key: 'invoiceNumber', label: 'Số hóa đơn' },
  { key: 'invoiceSeries', label: 'Ký hiệu hóa đơn' },
  { key: 'issueDate', label: 'Ngày lập hóa đơn' },
  { key: 'sellerTaxCode', label: 'MST bên bán' },
  { key: 'buyerTaxCode', label: 'MST bên mua' },
  { key: 'subtotalVnd', label: 'Tiền trước thuế (VND)', isNumber: true },
  { key: 'vatAmountVnd', label: 'Tiền thuế GTGT (VND)', isNumber: true },
  { key: 'totalVnd', label: 'Tổng tiền thanh toán (VND)', isNumber: true },
];

function buildDraft(res: ExpenseDetailResponse | null): InvoiceExtractedFields {
  const ext = res?.activeInvoice?.extractedFields;
  const edt = res?.activeInvoice?.editedFields;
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
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  expenseId: string;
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
  const [uploading, setUploading] = useState(false);
  const [savingFields, setSavingFields] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [deciding, setDeciding] = useState<'approved' | 'rejected' | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const draftDirtyRef = useRef(false);
  const [draft, setDraft] = useState<InvoiceExtractedFields>(() => buildDraft(initialCached));

  const slowLoad = useSlowLoading(loading, 4000);
  const processing = detail?.expense.status === 'processing';
  const slowOcr = useSlowLoading(Boolean(processing), 7500);

  const load = useCallback(
    async (forceResetDraft = false) => {
      try {
        const res = await expensesApi.getExpenseDetail(expenseId);
        setDetail(res);
        writeViewCache(cacheOwner, cacheKey, res);
        if (forceResetDraft || !draftDirtyRef.current) {
          setDraft(buildDraft(res));
          if (forceResetDraft) draftDirtyRef.current = false;
        }
      } catch (err) {
        onNotice((err as Error).message || 'Không thể tải chi tiết chi phí.');
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, cacheOwner, expenseId, onNotice],
  );

  useEffect(() => {
    draftDirtyRef.current = false;
    const cached = readViewCache<ExpenseDetailResponse>(cacheOwner, cacheKey) ?? null;
    if (cached) {
      setDetail(cached);
      setDraft(buildDraft(cached));
      setLoading(false);
    } else {
      setDetail(null);
      setLoading(true);
    }
    void load(true);
  }, [cacheKey, cacheOwner, load]);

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

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadExpenseInvoiceSmart(expenseId, file);
      invalidateViewCache(cacheOwner);
      onNotice(`Đã tải hóa đơn v${res.invoice.version}. Hệ thống đang chạy OCR & Fraud Shield.`);
      await load(true);
    } catch (err) {
      onNotice((err as Error).message || 'Tải hóa đơn thất bại.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveFields = async () => {
    if (!detail?.activeInvoice) return;
    setSavingFields(true);
    try {
      const res = await expensesApi.editFields(expenseId, detail.activeInvoice.id, draft);
      invalidateViewCache(cacheOwner);
      onNotice(
        res.invoice.matchStatus === 'matched'
          ? 'Đã lưu chỉnh sửa và đối chiếu lại: khớp toàn bộ 8 trường.'
          : 'Đã lưu chỉnh sửa. Vẫn còn điểm lệch dữ liệu cần kiểm tra.',
      );
      await load(true);
    } catch (err) {
      onNotice((err as Error).message || 'Không thể lưu chỉnh sửa.');
    } finally {
      setSavingFields(false);
    }
  };

  const handleRetry = async (jobId: string) => {
    setRetryingJobId(jobId);
    try {
      await expensesApi.retryJob(expenseId, jobId);
      invalidateViewCache(cacheOwner);
      onNotice('Đã xếp hàng thử lại tác vụ trích xuất.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể thử lại tác vụ.');
    } finally {
      setRetryingJobId(null);
    }
  };

  const handlePropose = async () => {
    setProposing(true);
    try {
      await expensesApi.propose(expenseId);
      invalidateViewCache(cacheOwner);
      onNotice('Đã gửi đề xuất phê duyệt tới Quản trị viên.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đề xuất phê duyệt.');
    } finally {
      setProposing(false);
    }
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && decisionReason.trim().length < 3) {
      setDecisionError('Vui lòng nhập lý do từ chối (tối thiểu 3 ký tự) để thông báo cho nhà cung cấp.');
      return;
    }
    setDecisionError('');
    setDeciding(decision);
    try {
      await expensesApi.decide(expenseId, { decision, reason: decisionReason.trim() });
      invalidateViewCache(cacheOwner);
      onNotice(
        decision === 'approved'
          ? 'Đã phê duyệt khoản chi phí và thông báo cho nhà cung cấp.'
          : 'Đã từ chối khoản chi phí và yêu cầu nộp lại hóa đơn.',
      );
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể ghi nhận quyết định.');
    } finally {
      setDeciding(null);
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
            title="Không tìm thấy khoản chi phí"
            description="Hồ sơ có thể đã bị xóa hoặc bạn không thuộc quyền truy cập của khoản chi phí này."
            action={
              <Button variant="outline" size="sm" onClick={() => onNavigate('expenses')}>
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>Quay lại danh sách</span>
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const { expense, activeInvoice, invoices, jobs } = detail;
  const locked = expense.status === 'approved';
  const statusMeta = getExpenseStatusMeta(expense.status, locale);
  const fileUrl = activeInvoice ? expensesApi.invoiceFileUrl(expense.id, activeInvoice.id) : null;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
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
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onNavigate('expenses')}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>{bi('Danh sách', 'List')}</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void load(true)}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            {!locked && (
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover">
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
                <input
                  type="file"
                  accept=".xml,.pdf,.jpg,.jpeg,.png"
                  className="sr-only"
                  onChange={e => void handleUpload(e)}
                  disabled={uploading}
                />
              </label>
            )}
          </div>
        }
      />

      <div key={expense.id} className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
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
                    ? 'Đang tải tệp hóa đơn lên lưu trữ bảo mật…'
                    : 'Hệ thống đang trích xuất 8 trường OCR & quét Fraud Shield…'}
                </span>
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">Tự động cập nhật</span>
            </div>
            <ol className="mt-3 mb-0 grid list-none gap-2 p-0 text-xs sm:grid-cols-3">
              {[
                { label: '1. Tiếp nhận tệp', state: uploading ? 'active' : 'done' },
                { label: '2. Trích xuất 8 trường NĐ123', state: uploading ? 'pending' : 'active' },
                { label: '3. Quét Fraud Shield & Đối chiếu', state: 'pending' },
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
                Ảnh scan độ phân giải cao có thể mất thêm vài giây để OCR. Trang sẽ tự làm mới ngay khi xong.
              </p>
            )}
          </Card>
        )}

        {/* Expected amounts strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">Nhà cung cấp</div>
            <div className="mt-1 font-semibold text-foreground">{expense.vendorName || expense.vendorId}</div>
            {expense.vendorTaxCode && (
              <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                <span>MST: {expense.vendorTaxCode}</span>
                <CopyButton value={expense.vendorTaxCode} label="Sao chép MST" compact />
              </div>
            )}
          </Card>
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">Tiền trước thuế dự kiến</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
              {formatVnd(expense.expectedSubtotalVnd)}
            </div>
          </Card>
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">Thuế GTGT dự kiến</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
              {formatVnd(expense.expectedVatVnd)}
            </div>
          </Card>
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">Tổng thanh toán dự kiến</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald">
              {formatVnd(expense.expectedTotalVnd)}
            </div>
          </Card>
        </div>

        {/* Always-on Fraud Shield Banner */}
        {activeInvoice && activeInvoice.fraudFindings.length > 0 && (
          <div
            className="rounded-xl border border-rose/35 bg-rose-soft/75 p-4 text-xs"
            data-testid="fraud-shield-banner"
          >
            <div className="flex items-center gap-2 font-semibold text-rose">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>Fraud Shield phát hiện {activeInvoice.fraudFindings.length} cảnh báo rủi ro</span>
            </div>
            <ul className="mt-2.5 mb-0 list-none space-y-1.5 pl-0">
              {activeInvoice.fraudFindings.map((f, idx) => {
                const sev = FRAUD_SEVERITY_META[f.severity];
                return (
                  <li key={`${f.code}-${idx}`} className="flex flex-wrap items-start gap-2 text-foreground">
                    <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] ${sev.className}`}>
                      {sev.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">{f.titleVi}:</span>{' '}
                      <span className="text-muted-foreground">{f.detailVi}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Split Mainline Workspace: Document Preview + 8-Field Verification */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Left: Original Document Viewer */}
          <Card className="flex flex-col p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="m-0 text-sm font-semibold text-foreground">Chứng từ gốc</h2>
              </div>
              {activeInvoice && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="max-w-[200px] truncate">{activeInvoice.filename}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                    v{activeInvoice.version}
                  </span>
                  {fileUrl && (
                    <a
                      href={fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-foreground hover:underline"
                      title="Tải xuống chứng từ gốc"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {fileUrl && activeInvoice ? (
              activeInvoice.mimeType.includes('pdf') ? (
                <iframe
                  src={fileUrl}
                  title={activeInvoice.filename}
                  className="h-[460px] w-full rounded-lg border border-border bg-background"
                />
              ) : activeInvoice.mimeType.startsWith('image/') ? (
                <img
                  src={fileUrl}
                  alt={activeInvoice.filename}
                  className="max-h-[460px] w-full rounded-lg border border-border bg-muted/30 object-contain"
                />
              ) : (
                <div className="flex h-[320px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                  <FileText className="size-8 text-emerald" aria-hidden="true" />
                  <p className="m-0">
                    Hóa đơn điện tử XML ({activeInvoice.extractionProvider || 'nd123_xml'}).
                  </p>
                  <a
                    href={fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-muted"
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    Mở / tải tệp XML gốc
                  </a>
                </div>
              )
            ) : (
              <div className="rounded-lg border border-dashed border-border bg-muted/15">
                <EmptyState
                  title="Chưa có hóa đơn được tải lên"
                  description="Tải lên hóa đơn điện tử XML NĐ123, tệp PDF hoặc ảnh scan PNG/JPG để Vero tự động trích xuất 8 trường."
                  action={
                    !locked ? (
                      <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover">
                        <FileUp className="size-3.5" aria-hidden="true" />
                        <span>Chọn tệp hóa đơn</span>
                        <input
                          type="file"
                          accept=".xml,.pdf,.jpg,.jpeg,.png"
                          className="sr-only"
                          onChange={e => void handleUpload(e)}
                          disabled={uploading}
                        />
                      </label>
                    ) : undefined
                  }
                />
              </div>
            )}

            {invoices.length > 1 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-[11px] text-muted-foreground">
                <span>Phiên bản đã nộp:</span>
                {invoices.map(inv => (
                  <span
                    key={inv.id}
                    className={`rounded border px-1.5 py-0.5 font-mono ${
                      inv.id === activeInvoice?.id
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-muted/50 text-muted-foreground'
                    }`}
                  >
                    v{inv.version}
                  </span>
                ))}
              </div>
            )}
          </Card>

          {/* Right: 8 Extracted Fields + Mismatch + Workflow Actions */}
          <Card className="flex flex-col gap-4 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-sm font-semibold text-foreground">8 trường trích xuất &amp; Đối chiếu</h2>
              {activeInvoice && (
                <Badge
                  variant={
                    activeInvoice.matchStatus === 'matched'
                      ? 'success'
                      : activeInvoice.matchStatus === 'mismatch'
                        ? 'chestnut'
                        : 'secondary'
                  }
                >
                  {activeInvoice.matchStatus === 'matched' ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="size-3" aria-hidden="true" /> Khớp 8 trường
                    </span>
                  ) : activeInvoice.matchStatus === 'mismatch' ? (
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="size-3" aria-hidden="true" /> Lệch dữ liệu
                    </span>
                  ) : (
                    'Đang xử lý'
                  )}
                </Badge>
              )}
            </div>

            {activeInvoice && activeInvoice.mismatchReasons.length > 0 && (
              <div className="rounded-lg border border-amber/30 bg-amber-soft/75 p-3 text-xs">
                <div className="font-semibold text-amber">Lý do lệch dữ liệu:</div>
                <ul className="mt-1 mb-0 list-disc space-y-1 pl-5 text-foreground">
                  {activeInvoice.mismatchReasons.map((r, i) => (
                    <li key={`${r.code}-${i}`}>{r.messageVi}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {FIELD_LABELS.map(field => {
                const value = draft[field.key];
                return (
                  <label key={field.key} className="grid gap-1.5 text-[13px]">
                    <span className="font-medium text-muted-foreground">{field.label}</span>
                    <Input
                      type={field.isNumber ? 'number' : 'text'}
                      disabled={!isStaff || locked || processing || !activeInvoice}
                      value={String(value ?? '')}
                      className={field.isNumber ? 'font-mono tabular-nums' : undefined}
                      onChange={e => {
                        draftDirtyRef.current = true;
                        setDraft(prev => ({
                          ...prev,
                          [field.key]: field.isNumber
                            ? Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                            : e.target.value,
                        }));
                      }}
                    />
                  </label>
                );
              })}
            </div>

            {isStaff && activeInvoice && !locked && (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  loading={savingFields}
                  disabled={processing}
                  onClick={() => void handleSaveFields()}
                >
                  {savingFields ? 'Đang đối chiếu lại…' : 'Lưu chỉnh sửa & Đối chiếu lại'}
                </Button>
              </div>
            )}

            {/* Approval / Proposal Panel */}
            {isStaff && !locked && (
              <div className="mt-auto space-y-2.5 border-t border-border pt-4">
                <div>
                  <Input
                    placeholder="Ghi chú duyệt hoặc lý do từ chối (bắt buộc khi từ chối)"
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
                    <ActionMorphPill
                      size="sm"
                      status={proposing ? 'loading' : 'idle'}
                      disabled={processing}
                      idleLabel="Đề xuất phê duyệt"
                      loadingLabel="Đang gửi đề xuất…"
                      onClick={() => void handlePropose()}
                    />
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
                        Từ chối (yêu cầu nộp lại)
                      </Button>
                      <ActionMorphPill
                        size="sm"
                        status={deciding === 'approved' ? 'loading' : 'idle'}
                        disabled={processing || deciding !== null}
                        idleLabel="Phê duyệt chi phí"
                        loadingLabel="Đang phê duyệt…"
                        idleIcon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
                        onClick={() => void handleDecision('approved')}
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {expense.decisionReason && (
              <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-[13.5px]">
                <span className="font-semibold text-foreground">Ghi chú quyết định:</span>{' '}
                <span className="text-muted-foreground">{expense.decisionReason}</span>
              </div>
            )}
          </Card>
        </div>

        {/* Extraction Jobs & Retry */}
        {jobs.length > 0 && (
          <Card className="overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <h3 className="m-0 text-[15px] font-semibold text-foreground">Lịch sử tác vụ trích xuất OCR</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[12.5px] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Mã Job</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Lần thử</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Cập nhật</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Lỗi gần nhất</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {jobs.map(job => (
                    <tr key={job.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-foreground">{job.id.slice(0, 8)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <Badge
                          variant={
                            job.status === 'failed'
                              ? 'destructive'
                              : job.status === 'completed'
                                ? 'success'
                                : 'secondary'
                          }
                        >
                          {job.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums">
                        {job.attempts}/{job.maxAttempts}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-muted-foreground tabular-nums">
                        {formatDateTimeVi(job.updatedAt)}
                      </td>
                      <td className="px-4 py-2.5 text-rose">
                        <div className="max-w-[280px] truncate" title={job.lastError || undefined}>
                          {job.lastError || '—'}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        {isStaff && job.status === 'failed' && (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={retryingJobId === job.id}
                            onClick={() => void handleRetry(job.id)}
                          >
                            Thử lại
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </section>
  );
}
