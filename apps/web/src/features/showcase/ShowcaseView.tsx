import { useEffect, useState } from 'react';
import type {
  DemoAccountDescriptor,
  DemoEvaluateResponse,
  DemoSampleDescriptor,
} from '@verune/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileCode2,
  FileImage,
  FileText,
  FlaskConical,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { expensesApi } from '../../shared/api/expenses';
import { login } from '../../shared/auth/auth';
import { VeruneWordmark } from '../../shared/components/brand/BrandMark';
import { Badge, Button, Card, ErrorMessage } from '../../shared/components/ui';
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
  if (mimeType.includes('xml')) return <FileCode2 className="size-4 text-muted-foreground" aria-hidden="true" />;
  if (mimeType.startsWith('image/')) return <FileImage className="size-4 text-muted-foreground" aria-hidden="true" />;
  return <FileText className="size-4 text-muted-foreground" aria-hidden="true" />;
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
  const [accounts, setAccounts] = useState<DemoAccountDescriptor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningId, setRunningId] = useState<string | null>(null);
  const [result, setResult] = useState<DemoEvaluateResponse | null>(null);
  const [loggingInEmail, setLoggingInEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      expensesApi.listDemoSamples(),
      expensesApi.getDemoConfig().catch(() => ({ demoMode: false, accounts: [] })),
    ])
      .then(([sampleRes, cfgRes]) => {
        if (!active) return;
        setSamples(sampleRes.samples);
        setAccounts(cfgRes.demoMode ? cfgRes.accounts : []);
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách hóa đơn mẫu.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleEvaluate = async (sample: DemoSampleDescriptor) => {
    setRunningId(sample.id);
    setError('');
    try {
      const res = await expensesApi.evaluateDemoSample(sample.id);
      setResult(res);
      onNotice?.(`Đã chạy xong OCR & Fraud Shield cho mẫu ${sample.titleVi}.`);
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
    <div className="flex min-h-dvh flex-col bg-sidebar text-foreground">
      <header className="border-b border-border bg-background px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <VeruneWordmark className="h-5" />
            <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">
              <FlaskConical className="size-3.5" aria-hidden="true" />
              <span>Sandbox OCR &amp; Fraud Shield</span>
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

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
        <div className="space-y-1.5">
          <h1 className="m-0 text-2xl font-semibold tracking-tight text-foreground">
            Trải nghiệm trực tiếp OCR 8 trường &amp; Fraud Shield
          </h1>
          <p className="m-0 max-w-2xl text-sm text-muted-foreground">
            Chạy thử ngay trên 4 mẫu hóa đơn chuẩn Nghị định 123 (XML, PDF, ảnh scan PNG) hoặc tải xuống để tự tải lên trong workspace.
          </p>
        </div>

        {error && <ErrorMessage message={error} />}

        <div className="grid gap-4 md:grid-cols-2" data-testid="demo-samples-grid">
          {loading ? (
            <Card className="p-6 text-xs text-muted-foreground md:col-span-2">
              Đang tải danh sách mẫu hóa đơn…
            </Card>
          ) : (
            samples.map(sample => {
              const cat = CATEGORY_META[sample.category];
              const isRunning = runningId === sample.id;
              const isSelected = result?.sample.id === sample.id;
              return (
                <Card
                  key={sample.id}
                  className={isSelected ? 'border-foreground p-5 transition-colors' : 'p-5 transition-colors'}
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

                  <h2 className="mt-3 mb-1 text-sm font-semibold text-foreground">{sample.titleVi}</h2>
                  <p className="m-0 text-xs leading-relaxed text-muted-foreground">{sample.subtitleVi}</p>

                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-[11px] text-muted-foreground">
                    <span>MST bán: {sample.vendorTaxCode}</span>
                    <span>Tổng dự kiến: {formatVnd(sample.expectedTotalVnd)}</span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      loading={isRunning}
                      onClick={() => void handleEvaluate(sample)}
                      data-testid={`demo-run-${sample.id}`}
                    >
                      <Play className="size-3.5" aria-hidden="true" />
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

        {result && (
          <Card className="p-5" data-testid="demo-evaluation-result">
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
              <div className="mt-4 rounded-lg border border-rose/35 bg-rose-soft/60 p-3.5 text-xs">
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
              <div className="mt-4 rounded-lg border border-amber/30 bg-amber-soft/70 p-3.5 text-xs">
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
                ['Số hóa đơn', result.extractedFields.invoiceNumber || '—'],
                ['Ký hiệu', result.extractedFields.invoiceSeries || '—'],
                ['Ngày lập', result.extractedFields.issueDate || '—'],
                ['MST bên bán', result.extractedFields.sellerTaxCode || '—'],
                ['MST bên mua', result.extractedFields.buyerTaxCode || '—'],
                ['Tiền trước thuế', formatVnd(result.extractedFields.subtotalVnd)],
                ['Thuế GTGT', formatVnd(result.extractedFields.vatAmountVnd)],
                ['Tổng thanh toán', formatVnd(result.extractedFields.totalVnd)],
              ].map(([label, val]) => (
                <div key={label} className="rounded-lg border border-border bg-background p-3">
                  <dt className="text-[11px] text-muted-foreground">{label}</dt>
                  <dd className="m-0 mt-1 font-mono font-medium text-foreground tabular-nums">{val}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}

        {!signedIn && accounts.length > 0 && (
          <Card className="p-5">
            <div className="mb-3">
              <h2 className="m-0 text-sm font-semibold text-foreground">Đăng nhập nhanh vào Workspace Demo</h2>
              <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                Chọn vai trò để trải nghiệm đầy đủ quy trình tạo chi phí, nộp hóa đơn, phê duyệt và kiểm toán SHA-256.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {accounts.map(acc => (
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
