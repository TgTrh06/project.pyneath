import { useCallback, useEffect, useState } from 'react';
import type {
  DemoAccountDescriptor,
  DemoEvaluateResponse,
  DemoSampleDescriptor,
  DemoSandboxResponse,
} from '@verune/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  FileCode2,
  FileImage,
  FileText,
  FlaskConical,
  Loader2,
  LogIn,
  Play,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { expensesApi } from '../../shared/api/expenses';
import { login } from '../../shared/auth/auth';
import { VeruneLogo } from '../../shared/components/brand/BrandMark';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  ErrorMessage,
  Skeleton,
  SlowLoadingNotice,
  useSlowLoading,
} from '../../shared/components/ui';
import { formatVnd, FRAUD_SEVERITY_META, ROLE_LABELS } from '../../shared/lib/format';
import { ThemeToggle } from '../../shared/theme/ThemeSelect';

const CATEGORY_META: Record<
  DemoSampleDescriptor['category'],
  { label: string; variant: 'success' | 'chestnut' | 'destructive' }
> = {
  clean: { label: 'Khớp chuẩn', variant: 'success' },
  mismatch: { label: 'Lệch số tiền', variant: 'chestnut' },
  fraud: { label: 'Cảnh báo gian lận', variant: 'destructive' },
};

function SampleIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.includes('xml')) return <FileCode2 className="size-4 text-emerald" aria-hidden="true" />;
  if (mimeType.startsWith('image/')) return <FileImage className="size-4 text-amber" aria-hidden="true" />;
  return <FileText className="size-4 text-pending" aria-hidden="true" />;
}

function formatLabel(mimeType: string): string {
  if (mimeType.includes('xml')) return 'XML';
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('png')) return 'PNG';
  return 'FILE';
}

export function ShowcaseView({
  signedIn,
  defaultSignedInHash = '#overview',
  onNotice,
  onSignedIn,
  onNavigate,
}: {
  signedIn: boolean;
  defaultSignedInHash?: string;
  onNotice?: (text: string) => void;
  onSignedIn?: () => void;
  onNavigate?: (hash: string) => void;
}) {
  const [samples, setSamples] = useState<DemoSampleDescriptor[]>([]);
  const [presetAccounts, setPresetAccounts] = useState<DemoAccountDescriptor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Isolated sandbox provisioning
  const [sandbox, setSandbox] = useState<DemoSandboxResponse | null>(null);
  const [creatingSandbox, setCreatingSandbox] = useState(false);
  const [sandboxError, setSandboxError] = useState('');
  const [loggingInEmail, setLoggingInEmail] = useState<string | null>(null);

  // Sample OCR & Fraud evaluation
  const [runningId, setRunningId] = useState<string | null>(null);
  const [result, setResult] = useState<DemoEvaluateResponse | null>(null);

  const slowInitial = useSlowLoading(loading, 4000);
  const slowSandbox = useSlowLoading(creatingSandbox, 4000);
  const slowEval = useSlowLoading(runningId !== null, 4000);

  const loadSamples = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sampleRes, cfgRes] = await Promise.all([
        expensesApi.listDemoSamples(),
        expensesApi.getDemoConfig().catch(() => ({ demoMode: false, accounts: [] })),
      ]);
      setSamples(sampleRes.samples);
      setPresetAccounts(cfgRes.demoMode ? cfgRes.accounts : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách hóa đơn mẫu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Sandbox OCR & Tài khoản Demo · Verune';
    void loadSamples();
  }, [loadSamples]);

  const handleCreateSandbox = async () => {
    if (creatingSandbox) return;
    setCreatingSandbox(true);
    setSandboxError('');
    try {
      const created = await expensesApi.createDemoSandbox();
      setSandbox(created);
      onNotice?.(`Đã tạo không gian ${created.organizationName} kèm 3 tài khoản và dữ liệu mẫu.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chưa thể khởi tạo không gian demo lúc này.';
      setSandboxError(msg);
      onNotice?.(msg);
    } finally {
      setCreatingSandbox(false);
    }
  };

  const handleEvaluate = async (sample: DemoSampleDescriptor) => {
    setRunningId(sample.id);
    setError('');
    try {
      const res = await expensesApi.evaluateDemoSample(sample.id);
      setResult(res);
      onNotice?.(`Đã trích xuất & quét Fraud Shield xong cho ${sample.titleVi}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đánh giá mẫu hóa đơn.';
      setError(msg);
      onNotice?.(msg);
    } finally {
      setRunningId(null);
    }
  };

  const handleQuickLogin = async (acc: DemoAccountDescriptor) => {
    setLoggingInEmail(acc.email);
    try {
      await login({ email: acc.email, password: acc.password });
      onSignedIn?.();
      onNavigate?.(acc.role === 'vendor' ? 'expenses' : 'overview');
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Đăng nhập nhanh thất bại.');
    } finally {
      setLoggingInEmail(null);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-xs sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="#login"
              onClick={e => {
                e.preventDefault();
                onNavigate?.(signedIn ? defaultSignedInHash.replace(/^#/, '') : 'login');
              }}
              className="inline-flex items-center text-foreground no-underline"
            >
              <VeruneLogo
                iconClassName="size-6 rounded-md"
                wordmarkClassName="h-3.5 w-auto text-foreground"
              />
            </a>
            <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">
              <FlaskConical className="size-3.5 text-emerald" aria-hidden="true" />
              <span>Sandbox OCR &amp; Tài khoản Demo</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              size="sm"
              variant={signedIn ? 'default' : 'outline'}
              onClick={() => onNavigate?.(signedIn ? defaultSignedInHash.replace(/^#/, '') : 'login')}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>{signedIn ? 'Quay lại ứng dụng' : 'Đăng nhập doanh nghiệp'}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-7 sm:px-8">
        {/* Sandbox Account Creation Hero Card */}
        <Card className="overflow-hidden border-border">
          <div className="bg-sidebar px-5 py-6 text-sidebar-foreground sm:px-7">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div className="max-w-2xl space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar-hover/80 px-2.5 py-0.5 font-mono text-[11px] text-brass">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  <span>Không gian trải nghiệm độc lập</span>
                </span>
                <h1 className="m-0 text-xl font-semibold tracking-tight text-sidebar-foreground sm:text-2xl">
                  Tạo tài khoản Demo &amp; Thử nghiệm OCR 8 trường
                </h1>
                <p className="m-0 text-xs leading-relaxed text-sidebar-muted sm:text-[13px]">
                  Khởi tạo ngay một doanh nghiệp mẫu cô lập gồm 3 vai trò (Quản trị viên, Kế toán, Nhà cung cấp), 2 đối tác, danh sách Watchlist MST rủi ro và 3 khoản chi phí sẵn sàng kiểm thử — hoàn toàn tách biệt với dữ liệu sản xuất.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  size="lg"
                  loading={creatingSandbox}
                  onClick={() => void handleCreateSandbox()}
                  data-testid="create-demo-sandbox-btn"
                  className="bg-[#f8f7f2] text-[#102f28] hover:bg-[#e9efeb]"
                >
                  {!creatingSandbox && <Building2 className="size-4" aria-hidden="true" />}
                  <span>
                    {creatingSandbox
                      ? 'Đang khởi tạo tài khoản…'
                      : sandbox
                        ? 'Tạo bộ tài khoản demo mới'
                        : 'Tạo không gian & tài khoản demo'}
                  </span>
                </Button>
              </div>
            </div>
          </div>

          {(sandboxError || slowSandbox || sandbox) && (
            <div className="space-y-4 bg-card p-5 sm:px-7">
              <SlowLoadingNotice
                visible={slowSandbox}
                message="Đang khởi tạo doanh nghiệp mẫu và mã hóa mật khẩu an toàn, vui lòng đợi thêm giây lát…"
              />

              {sandboxError && <ErrorMessage message={sandboxError} retry={() => void handleCreateSandbox()} />}

              {sandbox && (
                <div className="page-enter space-y-4" data-testid="demo-sandbox-credentials">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
                      <span>Đã khởi tạo: {sandbox.organizationName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                      <span>MST: {sandbox.taxCode}</span>
                      <span>·</span>
                      <span>
                        {sandbox.seededVendorsCount} NCC · {sandbox.seededExpensesCount} khoản chi mẫu
                      </span>
                    </div>
                  </div>

                  {signedIn && (
                    <p className="m-0 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                      Bạn đang đăng nhập phiên khác. Nhấn <strong>Đăng nhập ngay</strong> sẽ chuyển sang tài khoản demo bạn chọn.
                    </p>
                  )}

                  <div className="grid gap-3 md:grid-cols-3">
                    {sandbox.accounts.map(acc => {
                      const isSigning = loggingInEmail === acc.email;
                      return (
                        <div
                          key={acc.email}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                {ROLE_LABELS[acc.role] ?? acc.labelVi}
                              </span>
                              <Badge variant={acc.role === 'admin' ? 'default' : 'secondary'}>
                                {acc.role}
                              </Badge>
                            </div>

                            <div className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5">
                                <span className="truncate font-mono text-[11px] text-foreground">{acc.email}</span>
                                <CopyButton value={acc.email} label="Sao chép email" compact />
                              </div>
                              <div className="flex items-center justify-between gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5">
                                <span className="truncate font-mono text-[11px] text-muted-foreground">{acc.password}</span>
                                <CopyButton value={acc.password} label="Sao chép mật khẩu" compact />
                              </div>
                            </div>
                          </div>

                          <Button
                            size="sm"
                            className="w-full"
                            loading={isSigning}
                            disabled={loggingInEmail !== null && !isSigning}
                            onClick={() => void handleQuickLogin(acc)}
                            data-testid={`sandbox-login-${acc.role}`}
                          >
                            {!isSigning && <LogIn className="size-3.5" aria-hidden="true" />}
                            <span>{isSigning ? 'Đang đăng nhập…' : 'Đăng nhập ngay'}</span>
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Section 2: 4 Live Sample Invoices */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="m-0 text-base font-semibold tracking-tight text-foreground">
              Chạy thử trực tiếp OCR 8 trường &amp; Fraud Shield trên 4 hóa đơn mẫu
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Chạy phân tích trực tiếp không cần đăng nhập hoặc tải tệp mẫu về để tự nộp trong luồng Nhà cung cấp.
            </p>
          </div>

          <SlowLoadingNotice
            visible={slowInitial}
            onRetry={() => void loadSamples()}
            message="Đang tải bộ hóa đơn mẫu từ dịch vụ OCR, vui lòng đợi thêm giây lát…"
          />

          <SlowLoadingNotice
            visible={slowEval}
            message="Dịch vụ Python OCR đang trích xuất 8 trường và quét Fraud Shield, vui lòng chờ thêm vài giây…"
          />

          {error && <ErrorMessage message={error} retry={() => void loadSamples()} />}

          <div className="grid gap-4 md:grid-cols-2" data-testid="demo-samples-grid">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <Card key={idx} className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-5 w-24 rounded-md" />
                  </div>
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-9 w-full rounded-lg" />
                  <div className="flex gap-2 pt-1">
                    <Skeleton className="h-8 w-44 rounded-lg" />
                    <Skeleton className="h-8 w-28 rounded-lg" />
                  </div>
                </Card>
              ))
            ) : samples.length === 0 ? (
              <Card className="md:col-span-2">
                <EmptyState
                  title="Chưa tải được bộ hóa đơn mẫu"
                  description="Dịch vụ trích xuất hiện chưa phản hồi danh sách chứng từ mẫu. Bạn có thể nhấn thử lại."
                  action={
                    <Button size="sm" variant="outline" onClick={() => void loadSamples()}>
                      Tải lại mẫu hóa đơn
                    </Button>
                  }
                />
              </Card>
            ) : (
              samples.map(sample => {
                const cat = CATEGORY_META[sample.category];
                const isRunning = runningId === sample.id;
                const isSelected = result?.sample.id === sample.id;
                return (
                  <Card
                    key={sample.id}
                    className={
                      isSelected
                        ? 'border-emerald p-5 ring-1 ring-emerald/25 transition-colors'
                        : 'p-5 transition-colors hover:border-foreground/25'
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SampleIcon mimeType={sample.mimeType} />
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {formatLabel(sample.mimeType)} · {sample.filename}
                        </span>
                      </div>
                      <Badge variant={cat.variant}>{cat.label}</Badge>
                    </div>

                    <h3 className="mt-3 mb-1 text-sm font-semibold text-foreground">{sample.titleVi}</h3>
                    <p className="m-0 text-xs leading-relaxed text-muted-foreground">{sample.subtitleVi}</p>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-[11px] text-muted-foreground">
                      <span>MST bán: {sample.vendorTaxCode}</span>
                      <span>Tổng dự kiến: {formatVnd(sample.expectedTotalVnd)}</span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        loading={isRunning}
                        disabled={runningId !== null && !isRunning}
                        onClick={() => void handleEvaluate(sample)}
                        data-testid={`demo-run-${sample.id}`}
                      >
                        {!isRunning && <Play className="size-3.5" aria-hidden="true" />}
                        <span>{isRunning ? 'Đang chạy OCR…' : 'Chạy thử OCR & Fraud Shield'}</span>
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <a href={expensesApi.downloadDemoSampleUrl(sample.id)} download={sample.filename}>
                          <Download className="size-3.5" aria-hidden="true" />
                          <span>Tải tệp mẫu</span>
                        </a>
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        {/* Live Evaluation Progress Placeholder */}
        {runningId && (
          <Card className="page-enter flex items-center gap-3 border-emerald/35 bg-emerald-soft/40 p-4 text-xs">
            <Loader2 className="size-4 shrink-0 animate-spin text-emerald" aria-hidden="true" />
            <span>
              Đang trích xuất 8 trường hóa đơn và chạy bộ kiểm tra gian lận Fraud Shield cho mẫu{' '}
              <strong className="font-mono">{runningId}</strong>…
            </span>
          </Card>
        )}

        {/* Live Evaluation Output */}
        {result && (
          <Card className="page-enter p-5" data-testid="demo-evaluation-result">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="m-0 text-sm font-semibold text-foreground">
                  Kết quả trích xuất: {result.sample.titleVi}
                </h2>
                <p className="m-0 mt-0.5 font-mono text-[11px] text-muted-foreground">
                  Provider: {result.extractionProvider} · Chênh lệch tổng tiền: {formatVnd(result.deltaTotalVnd)}
                </p>
              </div>
              <Badge variant={result.matchStatus === 'matched' ? 'success' : 'chestnut'}>
                {result.matchStatus === 'matched' ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="size-3" aria-hidden="true" /> Khớp 8 trường
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <AlertTriangle className="size-3" aria-hidden="true" /> Lệch dữ liệu
                  </span>
                )}
              </Badge>
            </div>

            {result.fraudFindings.length > 0 && (
              <div className="mt-4 rounded-lg border border-rose/35 bg-rose-soft/70 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-rose">
                  <ShieldAlert className="size-4" aria-hidden="true" />
                  <span>Cảnh báo Fraud Shield ({result.fraudFindings.length})</span>
                </div>
                <ul className="mt-2 mb-0 list-none space-y-1.5 pl-0">
                  {result.fraudFindings.map((f, idx) => {
                    const sev = FRAUD_SEVERITY_META[f.severity];
                    return (
                      <li key={`${f.code}-${idx}`} className="flex flex-wrap items-start gap-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] ${sev.className}`}>
                          {sev.label}
                        </span>
                        <span>
                          <strong>{f.titleVi}:</strong> {f.detailVi}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {result.mismatchReasons.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber/30 bg-amber-soft/75 p-3.5 text-xs">
                <div className="font-semibold text-amber">Điểm lệch phát hiện:</div>
                <ul className="mt-1 mb-0 list-disc space-y-1 pl-5">
                  {result.mismatchReasons.map((r, i) => (
                    <li key={`${r.code}-${i}`}>{r.messageVi}</li>
                  ))}
                </ul>
              </div>
            )}

            <dl className="mt-4 mb-0 grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Số hóa đơn', val: result.extractedFields.invoiceNumber || '—', copy: result.extractedFields.invoiceNumber },
                { label: 'Ký hiệu', val: result.extractedFields.invoiceSeries || '—' },
                { label: 'Ngày lập', val: result.extractedFields.issueDate || '—' },
                { label: 'MST bên bán', val: result.extractedFields.sellerTaxCode || '—', copy: result.extractedFields.sellerTaxCode },
                { label: 'MST bên mua', val: result.extractedFields.buyerTaxCode || '—' },
                { label: 'Tiền trước thuế', val: formatVnd(result.extractedFields.subtotalVnd) },
                { label: 'Thuế GTGT', val: formatVnd(result.extractedFields.vatAmountVnd) },
                { label: 'Tổng thanh toán', val: formatVnd(result.extractedFields.totalVnd) },
              ].map(field => (
                <div key={field.label} className="rounded-lg border border-border bg-background p-3">
                  <div className="flex items-center justify-between gap-1">
                    <dt className="text-[11px] text-muted-foreground">{field.label}</dt>
                    {field.copy && <CopyButton value={field.copy} label={`Sao chép ${field.label}`} compact />}
                  </div>
                  <dd className="m-0 mt-1 font-mono font-medium text-foreground tabular-nums">{field.val}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}

        {/* Preset local demo quick-login cards if DEMO_MODE=true and no sandbox created yet */}
        {!signedIn && !sandbox && presetAccounts.length > 0 && (
          <Card className="p-5">
            <div className="mb-3">
              <h2 className="m-0 text-sm font-semibold text-foreground">Tài khoản Demo dựng sẵn trên máy chủ cục bộ</h2>
              <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                Hoặc nhấn nút <strong>Tạo không gian &amp; tài khoản demo</strong> ở trên để khởi tạo dữ liệu mới hoàn toàn.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {presetAccounts.map(acc => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loggingInEmail !== null}
                  onClick={() => void handleQuickLogin(acc)}
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-background p-3.5 text-left text-xs transition-colors hover:bg-muted/70 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">{ROLE_LABELS[acc.role] ?? acc.labelVi}</div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{acc.email}</div>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              ))}
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
