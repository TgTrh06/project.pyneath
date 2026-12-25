import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { ExpenseRecord, InvoicePrecheckResponse } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileScan,
  FileUp,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi, uploadExpenseInvoiceSmart } from '../../shared/api/expenses';
import { invalidateViewCache } from '../../shared/api/viewCache';
import {
  ActionMorphPill,
  Badge,
  Button,
  Card,
  DueDateIndicator,
  EmptyState,
  ErrorMessage,
  Label,
  SlowLoadingNotice,
  useSlowLoading,
  type ActionMorphStatus,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { formatVnd } from '../../shared/lib/format';
import { VIEW_TRANSITION } from '../../shared/lib/motion';
import { getExpenseStatusMeta } from './expenseStatus';

export function VendorQuickSubmitPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { locale, bi } = useI18n();
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [precheckStatus, setPrecheckStatus] = useState<ActionMorphStatus>('idle');
  const [precheckResult, setPrecheckResult] = useState<InvoicePrecheckResponse | null>(null);
  const [submitStatus, setSubmitStatus] = useState<ActionMorphStatus>('idle');
  const slow = useSlowLoading(loading || precheckStatus === 'loading', 4000);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await expensesApi.listExpenses();
      const open = res.expenses.filter(e => e.status !== 'approved');
      setExpenses(open);
      if (open.length > 0) {
        setSelectedId(prev => (prev && open.some(e => e.id === prev) ? prev : open[0].id));
      }
    } catch (err) {
      setError((err as Error).message || 'Không thể tải danh sách khoản chi cần nộp.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedExpense = expenses.find(e => e.id === selectedId) ?? null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    e.target.value = '';
    setFile(picked);
    setPrecheckResult(null);
    setPrecheckStatus('idle');
  };

  const handlePrecheck = async () => {
    if (!selectedExpense || !file) return;
    setPrecheckStatus('loading');
    try {
      const res = await expensesApi.precheckInvoice(selectedExpense.id, file);
      setPrecheckResult(res);
      setPrecheckStatus(
        res.matchStatus === 'matched' && res.fraudFindings.length === 0 ? 'success' : 'error',
      );
      timersRef.current.push(window.setTimeout(() => setPrecheckStatus('idle'), 2200));
    } catch (err) {
      setPrecheckStatus('error');
      onNotice((err as Error).message || 'Không thể kiểm tra trước tệp hóa đơn này.');
      timersRef.current.push(window.setTimeout(() => setPrecheckStatus('idle'), 2000));
    }
  };

  const handleOfficialSubmit = async () => {
    if (!selectedExpense || !file) return;
    setSubmitStatus('loading');
    try {
      const uploaded = await uploadExpenseInvoiceSmart(selectedExpense.id, file);
      invalidateViewCache(cacheOwner);
      setSubmitStatus('success');
      onNotice(
        `Đã nộp chính thức hóa đơn v${uploaded.invoice.version} cho ${selectedExpense.code}. Kế toán đã nhận thông báo Quan trọng ngay lập tức.`,
      );
      timersRef.current.push(
        window.setTimeout(() => {
          onNavigate(`expenses/${selectedExpense.id}`);
        }, 750),
      );
    } catch (err) {
      setSubmitStatus('error');
      onNotice((err as Error).message || 'Nộp hóa đơn thất bại.');
      timersRef.current.push(window.setTimeout(() => setSubmitStatus('idle'), 2000));
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="upload"
        title={bi('Nộp nhanh & Kiểm tra trước NĐ123', 'Quick Submit & Decree 123 Pre-Check')}
        subtitle={bi(
          'Quét thử hóa đơn XML/PDF/Ảnh kiểm tra 8 trường & chữ ký số trước khi gửi chính thức tới Kế toán',
          'Pre-scan XML/PDF/Image invoices for 8 fields & digital signature before official submission',
        )}
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {!loading && expenses.length === 0 ? (
          <Card>
            <EmptyState
              title="Không có khoản chi nào đang mở để nộp hóa đơn"
              description="Tất cả khoản chi được giao cho bạn đều đã hoàn tất phê duyệt."
              action={
                <Button variant="outline" size="sm" onClick={() => onNavigate('vendor-statements')}>
                  <span>Xem lịch sử đối soát</span>
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[44%_minmax(0,1fr)]">
            {/* Left: Select Expense + Upload + Precheck/Submit */}
            <Card className="space-y-5 p-5">
              <div className="space-y-2">
                <Label htmlFor="vendor-submit-expense" className="text-[13.5px] font-semibold">
                  1. Chọn khoản chi cần nộp hóa đơn
                </Label>
                <select
                  id="vendor-submit-expense"
                  value={selectedId}
                  onChange={e => {
                    setSelectedId(e.target.value);
                    setPrecheckResult(null);
                  }}
                  className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none"
                >
                  {expenses.map(exp => (
                    <option key={exp.id} value={exp.id}>
                      {exp.code} · {exp.title} ({formatVnd(exp.expectedTotalVnd)})
                    </option>
                  ))}
                </select>

                {selectedExpense && (
                  <div className="rounded-xl border border-border bg-muted/45 p-3.5 text-[13px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-foreground">{selectedExpense.code}</span>
                      <Badge variant={getExpenseStatusMeta(selectedExpense.status, locale).variant}>
                        {getExpenseStatusMeta(selectedExpense.status, locale).label}
                      </Badge>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2 text-[12.5px] text-muted-foreground">
                      <div>
                        Trước thuế:{' '}
                        <strong className="font-mono text-foreground">
                          {formatVnd(selectedExpense.expectedSubtotalVnd)}
                        </strong>
                      </div>
                      <div>
                        Thuế GTGT:{' '}
                        <strong className="font-mono text-foreground">
                          {formatVnd(selectedExpense.expectedVatVnd)}
                        </strong>
                      </div>
                      <div>
                        Tổng tiền:{' '}
                        <strong className="font-mono text-foreground">
                          {formatVnd(selectedExpense.expectedTotalVnd)}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span>Hạn nộp:</span>
                        <DueDateIndicator
                          dueDate={selectedExpense.dueDate}
                          completed={selectedExpense.status === 'approved'}
                          emptyLabel="Chưa đặt"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-[13.5px] font-semibold">
                  2. Chọn tệp hóa đơn (XML NĐ123, PDF, JPG, PNG · tối đa 25MB)
                </Label>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-muted/30 px-4 py-7 text-center transition-colors hover:border-emerald/50 hover:bg-emerald-soft/20">
                  <FileUp className="size-7 text-emerald" aria-hidden="true" />
                  <div className="text-[14px] font-semibold text-foreground">
                    {file ? file.name : 'Nhấn để chọn tệp hóa đơn từ máy tính'}
                  </div>
                  <div className="text-[12.5px] text-muted-foreground">
                    {file
                      ? `${(file.size / 1024).toFixed(1)} KB · Sẵn sàng kiểm tra trước hoặc nộp chính thức`
                      : 'Khuyến nghị tệp XML NĐ123 có chữ ký số để đạt tỉ lệ khớp 100%'}
                  </div>
                  <input
                    type="file"
                    accept=".xml,.pdf,.jpg,.jpeg,.png"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <ActionMorphPill
                  size="md"
                  status={precheckStatus}
                  disabled={!selectedExpense || !file || submitStatus === 'loading'}
                  idleLabel="Kiểm tra trước NĐ123"
                  loadingLabel="Đang quét thử OCR…"
                  successLabel="Đạt chuẩn 100%!"
                  errorLabel="Phát hiện điểm lệch"
                  idleIcon={<FileScan className="size-4" aria-hidden="true" />}
                  onClick={() => void handlePrecheck()}
                />
                <ActionMorphPill
                  size="md"
                  status={submitStatus}
                  disabled={!selectedExpense || !file || precheckStatus === 'loading'}
                  idleLabel="Nộp chính thức ngay"
                  loadingLabel="Đang gửi hóa đơn…"
                  successLabel="Đã nộp thành công!"
                  idleIcon={<Send className="size-4" aria-hidden="true" />}
                  onClick={() => void handleOfficialSubmit()}
                  className="bg-emerald text-white hover:bg-emerald/90"
                />
              </div>
            </Card>

            {/* Right: Live Pre-flight Check Result */}
            <Card className="flex flex-col p-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4.5 text-emerald" aria-hidden="true" />
                  <h2 className="m-0 text-[16px] font-semibold text-foreground">
                    Kết quả kiểm tra nháp (Pre-flight Check)
                  </h2>
                </div>
                {precheckResult && (
                  <Badge variant="outline">{precheckResult.extractionProvider}</Badge>
                )}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {precheckResult ? (
                  <motion.div
                    key={precheckResult.filename}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={VIEW_TRANSITION}
                    className="space-y-4"
                  >
                    <div
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-[13.5px]',
                        precheckResult.matchStatus === 'matched' && precheckResult.fraudFindings.length === 0
                          ? 'border-emerald/35 bg-emerald-soft/45 text-emerald'
                          : 'border-amber/35 bg-amber-soft/55 text-amber',
                      )}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        {precheckResult.matchStatus === 'matched' && precheckResult.fraudFindings.length === 0 ? (
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="size-4" aria-hidden="true" />
                        )}
                        <span>
                          {precheckResult.matchStatus === 'matched' && precheckResult.fraudFindings.length === 0
                            ? 'Hóa đơn khớp hoàn toàn — sẵn sàng nộp chính thức!'
                            : 'Phát hiện điểm lệch hoặc cảnh báo — hãy kiểm tra kỹ trước khi nộp.'}
                        </span>
                      </span>
                      {precheckResult.hasDigitalSignature !== null && (
                        <Badge variant={precheckResult.hasDigitalSignature ? 'success' : 'destructive'}>
                          {precheckResult.hasDigitalSignature ? 'Có chữ ký số <DSCKS>' : 'Thiếu chữ ký số'}
                        </Badge>
                      )}
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {[
                        { label: 'Số hóa đơn', value: precheckResult.extractedFields.invoiceNumber || '—' },
                        { label: 'Ký hiệu hóa đơn', value: precheckResult.extractedFields.invoiceSeries || '—' },
                        { label: 'Ngày lập', value: precheckResult.extractedFields.issueDate || '—' },
                        { label: 'MST bên bán', value: precheckResult.extractedFields.sellerTaxCode || '—' },
                        { label: 'MST bên mua', value: precheckResult.extractedFields.buyerTaxCode || '—' },
                        { label: 'Tiền trước thuế', value: formatVnd(precheckResult.extractedFields.subtotalVnd) },
                        { label: 'Thuế GTGT', value: formatVnd(precheckResult.extractedFields.vatAmountVnd) },
                        { label: 'Tổng cộng', value: formatVnd(precheckResult.extractedFields.totalVnd) },
                      ].map(row => (
                        <div key={row.label} className="rounded-lg border border-border bg-muted/35 px-3 py-2">
                          <div className="text-[12px] text-muted-foreground">{row.label}</div>
                          <div className="mt-0.5 font-mono text-[13.5px] font-semibold text-foreground">
                            {row.value}
                          </div>
                        </div>
                      ))}
                    </div>

                    {precheckResult.mismatchReasons.length > 0 && (
                      <div className="rounded-xl border border-amber/30 bg-amber-soft/40 p-3.5 text-[13px]">
                        <div className="font-semibold text-amber">
                          Điểm lệch đối chiếu ({precheckResult.mismatchReasons.length})
                        </div>
                        <ul className="m-0 mt-1.5 list-disc space-y-1 pl-5 text-foreground">
                          {precheckResult.mismatchReasons.map((r, i) => (
                            <li key={`${r.code}-${i}`}>{r.messageVi}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {precheckResult.fraudFindings.length > 0 && (
                      <div className="rounded-xl border border-rose/30 bg-rose-soft/45 p-3.5 text-[13px]">
                        <div className="flex items-center gap-1.5 font-semibold text-rose">
                          <ShieldAlert className="size-4" aria-hidden="true" />
                          <span>Cảnh báo Fraud Shield ({precheckResult.fraudFindings.length})</span>
                        </div>
                        <ul className="m-0 mt-1.5 list-disc space-y-1 pl-5 text-foreground">
                          {precheckResult.fraudFindings.map((f, i) => (
                            <li key={`${f.code}-${i}`}>
                              <strong>{f.titleVi}:</strong> {f.detailVi}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="precheck-idle"
                    initial={prefersReducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="my-auto flex flex-col items-center justify-center gap-2.5 py-12 text-center"
                  >
                    <FileScan className="size-10 text-muted-foreground/50" aria-hidden="true" />
                    <p className="m-0 text-[15px] font-semibold text-foreground">
                      Chưa chạy kiểm tra nháp
                    </p>
                    <p className="m-0 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
                      Chức năng <strong>Kiểm tra trước NĐ123</strong> chạy thử OCR &amp; đối chiếu mà không lưu tệp, giúp bạn phát hiện sai MST, lệch tiền hoặc thiếu chữ ký số trước khi gửi cho Kế toán.
                    </p>
                    {selectedExpense && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigate(`expenses/${selectedExpense.id}`)}
                        className="mt-1"
                      >
                        <span>Mở chi tiết {selectedExpense.code}</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          </div>
        )}
      </div>
    </section>
  );
}
