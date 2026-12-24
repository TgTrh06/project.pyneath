import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { ExpenseDetailResponse, OjtExtractedFields } from '@verune/contracts';
import { AlertTriangle, CheckCircle2, FileUp, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi, uploadExpenseInvoiceSmart } from '../../shared/api/expenses';
import { Badge, Button, Input } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useFeatureFlags } from '../../shared/features/useFeatureFlags';
import { EXPENSE_STATUS_META } from './expenseStatus';

const FIELD_LABELS: Array<{ key: keyof OjtExtractedFields; label: string; isNumber?: boolean }> = [
  { key: 'invoiceNumber', label: 'Số hóa đơn' },
  { key: 'invoiceSeries', label: 'Ký hiệu hóa đơn' },
  { key: 'issueDate', label: 'Ngày lập hóa đơn' },
  { key: 'sellerTaxCode', label: 'MST bên bán' },
  { key: 'buyerTaxCode', label: 'MST bên mua' },
  { key: 'subtotalVnd', label: 'Tiền trước thuế (VND)', isNumber: true },
  { key: 'vatAmountVnd', label: 'Tiền thuế GTGT (VND)', isNumber: true },
  { key: 'totalVnd', label: 'Tổng tiền thanh toán (VND)', isNumber: true },
];

const formatVnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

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
  const { flags } = useFeatureFlags(true);
  const isAdmin = session.role === 'admin';
  const isStaff = isAdmin || session.role === 'accountant';
  const [detail, setDetail] = useState<ExpenseDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingFields, setSavingFields] = useState(false);
  const [decisionReason, setDecisionReason] = useState('');
  const draftDirtyRef = useRef(false);
  const [draft, setDraft] = useState<OjtExtractedFields>({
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

  const load = useCallback(async (forceResetDraft = false) => {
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
  }, [expenseId, onNotice]);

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
      onNotice(`Đã tải hóa đơn v${res.invoice.version}. Job trích xuất đang chạy bất đồng bộ.`);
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
          ? 'Đã lưu chỉnh sửa và đối chiếu lại: KHỚP 8 trường!'
          : 'Đã lưu chỉnh sửa. Vẫn còn điểm lệch dữ liệu.',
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
      onNotice('Đã xếp hàng thử lại job trích xuất.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể thử lại job.');
    }
  };

  const handlePropose = async () => {
    try {
      await expensesApi.propose(expenseId);
      onNotice('Đã đề xuất Admin phê duyệt khoản chi phí này.');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể đề xuất.');
    }
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    try {
      await expensesApi.decide(expenseId, { decision, reason: decisionReason.trim() });
      onNotice(
        decision === 'approved'
          ? 'Đã phê duyệt khoản chi phí và thông báo cho Vendor.'
          : 'Đã từ chối khoản chi phí và yêu cầu Vendor nộp lại hóa đơn.',
      );
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể ghi nhận quyết định.');
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-muted-foreground">Đang tải chi tiết chi phí...</div>;
  }
  if (!detail) {
    return (
      <div className="p-8 text-sm">
        <p className="text-muted-foreground">Không tìm thấy khoản chi phí.</p>
        <Button variant="outline" size="sm" onClick={() => onNavigate(session.role === 'vendor' ? 'vendor/expenses' : 'expenses')}>
          Quay lại danh sách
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
    <section className="flex flex-1 flex-col min-w-0">
      <WorkspaceHeader
        icon="receipt"
        title={`${expense.code} · ${expense.title}`}
        badge={<Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(true)}>
              <RefreshCw size={14} className="mr-1.5" />
              Làm mới
            </Button>
            {!locked && (
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90">
                <FileUp size={14} />
                {uploading ? 'Đang tải...' : activeInvoice ? `Tải bản mới (v${invoices.length + 1})` : 'Tải hóa đơn'}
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

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        <div className="grid gap-4 rounded-xl border border-border bg-card p-4 text-xs sm:grid-cols-4">
          <div>
            <div className="text-muted-foreground">Nhà cung cấp</div>
            <div className="mt-0.5 font-semibold">{expense.vendorName || expense.vendorId}</div>
            {expense.vendorTaxCode && <div className="font-mono text-muted-foreground">MST: {expense.vendorTaxCode}</div>}
          </div>
          <div>
            <div className="text-muted-foreground">Tiền trước thuế dự kiến</div>
            <div className="mt-0.5 font-mono text-sm font-semibold">{formatVnd(expense.expectedSubtotalVnd)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Thuế GTGT dự kiến</div>
            <div className="mt-0.5 font-mono text-sm font-semibold">{formatVnd(expense.expectedVatVnd)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Tổng dự kiến</div>
            <div className="mt-0.5 font-mono text-base font-bold text-primary">{formatVnd(expense.expectedTotalVnd)}</div>
          </div>
        </div>

        {/* Optional Fraud Shield banner */}
        {flags.fraudShield && activeInvoice && activeInvoice.fraudFindings.length > 0 && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-destructive">
              <ShieldAlert size={16} />
              Cảnh báo Fraud Shield ({activeInvoice.fraudFindings.length} phát hiện)
            </div>
            <ul className="mt-2 mb-0 list-disc space-y-1 pl-5">
              {activeInvoice.fraudFindings.map((f, idx) => (
                <li key={`${f.code}-${idx}`}>
                  <strong>{f.titleVi}</strong>: {f.detailVi}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Left: Original Document Preview */}
          <div className="flex flex-col rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="m-0 text-sm font-semibold">Chứng từ gốc</h2>
              {activeInvoice && (
                <span className="text-xs text-muted-foreground">
                  {activeInvoice.filename} (v{activeInvoice.version})
                </span>
              )}
            </div>
            {fileUrl && activeInvoice ? (
              activeInvoice.mimeType.includes('pdf') ? (
                <iframe src={fileUrl} title={activeInvoice.filename} className="h-[460px] w-full rounded-lg border border-border" />
              ) : activeInvoice.mimeType.startsWith('image/') ? (
                <img src={fileUrl} alt={activeInvoice.filename} className="max-h-[460px] w-full rounded-lg border border-border object-contain" />
              ) : (
                <div className="flex h-[300px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                  <p className="m-0">Tệp hóa đơn điện tử XML ({activeInvoice.extractionProvider || 'xml'}).</p>
                  <a href={fileUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary underline">
                    Mở / tải tệp gốc
                  </a>
                </div>
              )
            ) : (
              <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                Chưa có hóa đơn nào được tải lên.
              </div>
            )}
          </div>

          {/* Right: 8 OJT Extracted Fields + Mismatch Reasons + Actions */}
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-sm font-semibold">8 trường trích xuất &amp; Đối chiếu</h2>
              {activeInvoice && (
                <Badge variant={activeInvoice.matchStatus === 'matched' ? 'default' : activeInvoice.matchStatus === 'mismatch' ? 'destructive' : 'secondary'}>
                  {activeInvoice.matchStatus === 'matched' ? (
                    <span className="flex items-center gap-1"><CheckCircle2 size={12} /> Khớp</span>
                  ) : activeInvoice.matchStatus === 'mismatch' ? (
                    <span className="flex items-center gap-1"><AlertTriangle size={12} /> Lệch</span>
                  ) : 'Đang xử lý'}
                </Badge>
              )}
            </div>

            {activeInvoice && activeInvoice.mismatchReasons.length > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <div className="font-semibold text-amber-800 dark:text-amber-200">Lý do lệch dữ liệu:</div>
                <ul className="mt-1 mb-0 list-disc space-y-1 pl-5">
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
                <Button size="sm" variant="outline" disabled={savingFields || processing} onClick={() => void handleSaveFields()}>
                  {savingFields ? 'Đang đối chiếu lại...' : 'Lưu chỉnh sửa & Đối chiếu lại'}
                </Button>
              </div>
            )}

            {/* Approval / Proposal Panel */}
            {isStaff && !locked && (
              <div className="mt-auto space-y-2 border-t border-border pt-4">
                <Input
                  placeholder="Ghi chú duyệt hoặc lý do từ chối (gửi cho Vendor)"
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
                        Từ chối (yêu cầu v2)
                      </Button>
                      <Button size="sm" onClick={() => void handleDecision('approved')}>
                        Phê duyệt chi phí
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Extraction Jobs & Retry */}
        {jobs.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-4">
            <h3 className="m-0 mb-3 text-sm font-semibold">Lịch sử Job trích xuất (Async Queue + Retry)</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3">Job ID</th>
                    <th className="py-2 pr-3">Queue Ref</th>
                    <th className="py-2 pr-3">Trạng thái</th>
                    <th className="py-2 pr-3">Số lần thử</th>
                    <th className="py-2 pr-3">Lỗi gần nhất</th>
                    <th className="py-2 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {jobs.map(job => (
                    <tr key={job.id}>
                      <td className="py-2 pr-3 font-mono">{job.id.slice(0, 8)}</td>
                      <td className="py-2 pr-3 font-mono text-muted-foreground">{job.queueJobId || '—'}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={job.status === 'failed' ? 'destructive' : job.status === 'completed' ? 'default' : 'secondary'}>
                          {job.status}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3">
                        {job.attempts}/{job.maxAttempts}
                      </td>
                      <td className="py-2 pr-3 text-destructive">{job.lastError || '—'}</td>
                      <td className="py-2 text-right">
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
          </div>
        )}
      </div>
    </section>
  );
}
