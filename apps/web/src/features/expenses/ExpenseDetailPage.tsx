import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { ExpenseDetailResponse, InvoiceExtractedFields } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi, uploadExpenseInvoiceSmart } from '../../shared/api/expenses';
import { Badge, Button, Card, Input } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { formatDateTimeVi, formatVnd, FRAUD_SEVERITY_META } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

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
  const isAdmin = session.role === 'admin';
  const isStaff = isAdmin || session.role === 'accountant';
  const [detail, setDetail] = useState<ExpenseDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingFields, setSavingFields] = useState(false);
  const [decisionReason, setDecisionReason] = useState('');
  const draftDirtyRef = useRef(false);
  const [draft, setDraft] = useState<InvoiceExtractedFields>({
    invoiceNumber: '',
    invoiceSeries: '',
    issueDate: '',
    sellerTaxCode: '',
    buyerTaxCode: '',
    subtotalVnd: 0,
    vatAmountVnd: 0,
    totalVnd: 0,
  });

  useEffect(() => {
    draftDirtyRef.current = false;
  }, [expenseId]);

  const load = useCallback(
    async (forceResetDraft = false) => {
      try {
        const res = await expensesApi.getExpenseDetail(expenseId);
        setDetail(res);
        if (forceResetDraft || !draftDirtyRef.current) {
          const ext = res.activeInvoice?.extractedFields;
          const edt = res.activeInvoice?.editedFields;
          setDraft({
            invoiceNumber: edt?.invoiceNumber ?? ext?.invoiceNumber ?? '',
            invoiceSeries: edt?.invoiceSeries ?? ext?.invoiceSeries ?? '',
            issueDate: edt?.issueDate ?? ext?.issueDate ?? '',
            sellerTaxCode: edt?.sellerTaxCode ?? ext?.sellerTaxCode ?? '',
            buyerTaxCode: edt?.buyerTaxCode ?? ext?.buyerTaxCode ?? '',
            subtotalVnd: edt?.subtotalVnd ?? ext?.subtotalVnd ?? 0,
            vatAmountVnd: edt?.vatAmountVnd ?? ext?.vatAmountVnd ?? 0,
            totalVnd: edt?.totalVnd ?? ext?.totalVnd ?? 0,
          });
          if (forceResetDraft) draftDirtyRef.current = false;
        }
      } catch (err) {
        onNotice((err as Error).message || 'Không thể tải chi tiết chi phí.');
      } finally {
        setLoading(false);
      }
    },
    [expenseId, onNotice],
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  // Poll while extraction job is active
  useEffect(() => {
    if (!detail || detail.expense.status !== 'processing') return;
    const t = setInterval(() => void load(false), 1500);
    return () => clearInterval(t);
  }, [detail, load]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadExpenseInvoiceSmart(expenseId, file);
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
    try {
      await expensesApi.retryJob(expenseId, jobId);
      onNotice('Đã xếp hàng thử lại tác vụ trích xuất.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể thử lại tác vụ.');
    }
  };

  const handlePropose = async () => {
    try {
      await expensesApi.propose(expenseId);
      onNotice('Đã gửi đề xuất phê duyệt tới Quản trị viên.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đề xuất phê duyệt.');
    }
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    try {
      await expensesApi.decide(expenseId, { decision, reason: decisionReason.trim() });
      onNotice(
        decision === 'approved'
          ? 'Đã phê duyệt khoản chi phí và thông báo cho nhà cung cấp.'
          : 'Đã từ chối khoản chi phí và yêu cầu nộp lại hóa đơn.',
      );
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể ghi nhận quyết định.');
    }
  };

  if (loading) {
    return <div className="p-8 text-xs text-muted-foreground">Đang tải chi tiết chi phí…</div>;
  }

  if (!detail) {
    return (
      <div className="space-y-3 p-8 text-xs">
        <p className="m-0 text-muted-foreground">Không tìm thấy khoản chi phí.</p>
        <Button variant="outline" size="sm" onClick={() => onNavigate('expenses')}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Quay lại danh sách</span>
        </Button>
      </div>
    );
  }

  const { expense, activeInvoice, invoices, jobs } = detail;
  const locked = expense.status === 'approved';
  const processing = expense.status === 'processing';
  const statusMeta = EXPENSE_STATUS_META[expense.status];
  const fileUrl = activeInvoice ? expensesApi.invoiceFileUrl(expense.id, activeInvoice.id) : null;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="receipt"
        title={`${expense.code} · ${expense.title}`}
        badge={<Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onNavigate('expenses')}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Danh sách</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void load(true)}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Làm mới</span>
            </Button>
            {!locked && (
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover">
                <FileUp className="size-3.5" aria-hidden="true" />
                <span>
                  {uploading
                    ? 'Đang tải…'
                    : activeInvoice
                      ? `Tải bản mới (v${invoices.length + 1})`
                      : 'Tải hóa đơn'}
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

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
        {/* Expected amounts strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-3.5 text-xs">
            <div className="text-muted-foreground">Nhà cung cấp</div>
            <div className="mt-1 font-semibold text-foreground">{expense.vendorName || expense.vendorId}</div>
            {expense.vendorTaxCode && (
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">MST: {expense.vendorTaxCode}</div>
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
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-foreground">
              {formatVnd(expense.expectedTotalVnd)}
            </div>
          </Card>
        </div>

        {/* Always-on Fraud Shield Banner */}
        {activeInvoice && activeInvoice.fraudFindings.length > 0 && (
          <div
            className="rounded-xl border border-rose/35 bg-rose-soft/60 p-4 text-xs"
            data-testid="fraud-shield-banner"
          >
            <div className="flex items-center gap-2 font-semibold text-rose">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>Fraud Shield phát hiện {activeInvoice.fraudFindings.length} cảnh báo rủi ro</span>
            </div>
            <ul className="mt-2.5 mb-0 space-y-1.5 pl-0 list-none">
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
                  <FileText className="size-8 text-muted-foreground/70" aria-hidden="true" />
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
              <div className="flex h-[320px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                <FileUp className="size-7 text-muted-foreground/70" aria-hidden="true" />
                <p className="m-0">Chưa có hóa đơn nào được tải lên cho khoản chi này.</p>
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
              <div className="rounded-lg border border-amber/30 bg-amber-soft/70 p-3 text-xs">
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
                  <label key={field.key} className="grid gap-1 text-xs">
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
                  disabled={savingFields || processing}
                  onClick={() => void handleSaveFields()}
                >
                  {savingFields ? 'Đang đối chiếu lại…' : 'Lưu chỉnh sửa & Đối chiếu lại'}
                </Button>
              </div>
            )}

            {/* Approval / Proposal Panel */}
            {isStaff && !locked && (
              <div className="mt-auto space-y-2.5 border-t border-border pt-4">
                <Input
                  placeholder="Ghi chú duyệt hoặc lý do từ chối (gửi thông báo tới NCC)"
                  value={decisionReason}
                  onChange={e => setDecisionReason(e.target.value)}
                />
                <div className="flex flex-wrap justify-end gap-2">
                  {session.role === 'accountant' && (
                    <Button size="sm" onClick={() => void handlePropose()}>
                      Đề xuất phê duyệt
                    </Button>
                  )}
                  {isAdmin && (
                    <>
                      <Button size="sm" variant="destructive" onClick={() => void handleDecision('rejected')}>
                        Từ chối (yêu cầu nộp lại)
                      </Button>
                      <Button size="sm" onClick={() => void handleDecision('approved')}>
                        Phê duyệt chi phí
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}

            {expense.decisionReason && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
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
              <h3 className="m-0 text-sm font-semibold text-foreground">Lịch sử tác vụ trích xuất OCR</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Mã Job</th>
                    <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                    <th className="px-4 py-2.5 font-medium">Lần thử</th>
                    <th className="px-4 py-2.5 font-medium">Cập nhật</th>
                    <th className="px-4 py-2.5 font-medium">Lỗi gần nhất</th>
                    <th className="px-4 py-2.5 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {jobs.map(job => (
                    <tr key={job.id}>
                      <td className="px-4 py-2.5 font-mono text-foreground">{job.id.slice(0, 8)}</td>
                      <td className="px-4 py-2.5">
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
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {job.attempts}/{job.maxAttempts}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground tabular-nums">
                        {formatDateTimeVi(job.updatedAt)}
                      </td>
                      <td className="px-4 py-2.5 text-rose">{job.lastError || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        {isStaff && job.status === 'failed' && (
                          <Button size="sm" variant="outline" onClick={() => void handleRetry(job.id)}>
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
