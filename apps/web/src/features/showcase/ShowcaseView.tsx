import { useEffect, useState } from 'react';
import { Building2, Check, Copy, Download, FileArchive, ShieldCheck } from 'lucide-react';
import type { ShowcaseEvaluationOrgResponse } from '@pyneath/contracts';
import {
  createShowcaseEvaluationOrg,
  getShowcaseDownloadUrl,
  listShowcaseScenarios,
} from '../../shared/api/clients/showcase';
import { useResource } from '../../shared/api/useResource';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
  buttonVariants,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { BUNDLE_STATUS_META } from '../../shared/lib/format';

export function ShowcaseView({
  signedIn = false,
  defaultSignedInHash = '#accountant/queue',
  onNotice,
}: {
  signedIn?: boolean;
  defaultSignedInHash?: string;
  onNotice?: (text: string) => void;
}) {
  useEffect(() => { document.title = 'Bộ chứng từ mẫu — Verune'; }, []);
  const scenariosRes = useResource(listShowcaseScenarios);
  const [evalOrg, setEvalOrg] = useState<ShowcaseEvaluationOrgResponse | null>(null);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgError, setOrgError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCreateEvalOrg = async () => {
    if (creatingOrg) return;
    setCreatingOrg(true);
    setOrgError('');
    try {
      const created = await createShowcaseEvaluationOrg();
      setEvalOrg(created);
      onNotice?.('Đã khởi tạo Tổ chức Đánh giá độc lập với 3 vai trò.');
    } catch (err) {
      setOrgError(err instanceof Error ? err.message : 'Chưa thể khởi tạo tổ chức đánh giá.');
    } finally {
      setCreatingOrg(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(curr => (curr === key ? null : curr)), 1800);
    } catch {
      onNotice?.('Không thể sao chép tự động, vui lòng bôi đen để sao chép.');
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SiteHeader signedIn={signedIn} signedInHref={defaultSignedInHash} showTheme={true} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        {signedIn && <aside className="mb-5 rounded-lg border border-input bg-card p-4 text-sm">Bạn đang có phiên đăng nhập. Tạo tổ chức đánh giá không thay đổi phiên này; đăng xuất chủ động nếu muốn dùng tài khoản đánh giá.</aside>}
        <section className="mb-8 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="pending" dot>Không gian đánh giá độc lập</Badge>
                <span className="font-mono text-[11px] text-muted-foreground">6 kịch bản XML / PDF / Scan / ZIP</span>
              </div>
              <h1 className="m-0 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Bộ Chứng từ Mẫu &amp; Tổ chức Đánh giá
              </h1>
              <p className="m-0 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Tải trực tiếp các tệp hóa đơn điện tử NĐ123/TT78 (.xml), bản PDF vector, bản scan tiếng Việt có độ nhiễu OCR thực tế, chứng từ giả mạo BEC/MST và gói nén .zip để kiểm thử quy trình đối chiếu trên Verune.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                size="lg"
                disabled={creatingOrg}
                onClick={() => void handleCreateEvalOrg()}
                data-testid="init-eval-org-btn"
                className="h-10 font-semibold"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>{creatingOrg ? 'Đang khởi tạo…' : 'Khởi tạo Tổ chức Đánh giá'}</span>
              </Button>
              <a
                href="#login"
                className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-10')}
              >
                Đến trang Đăng nhập
              </a>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Dữ liệu mẫu và tiến độ đánh giá được giữ riêng. Đăng ký doanh nghiệp thật sẽ tạo không gian mới; không sao chép tài liệu hoặc thành viên mẫu.</p>
          {orgError && (
            <div className="mt-4">
              <ErrorMessage message={orgError} />
            </div>
          )}

          {evalOrg && (
            <div
              data-testid="eval-org-credentials"
              className="mt-6 grid gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/6 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Đã tạo tổ chức cô lập: {evalOrg.organizationName}</span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  MST: {evalOrg.taxCode}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {evalOrg.accounts.map(acct => {
                  const roleTitle =
                    acct.role === 'admin'
                      ? 'Admin (Toàn quyền)'
                      : acct.role === 'accountant'
                        ? 'Kế toán'
                        : 'Nhà cung cấp (Vendor)';
                  const emailKey = `${acct.role}-email`;
                  const passKey = `${acct.role}-pass`;
                  return (
                    <div
                      key={acct.role}
                      data-testid={`eval-account-${acct.role}`}
                      className="grid gap-2 rounded-lg border border-border bg-card p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-foreground">{roleTitle}</strong>
                        <Badge variant="outline">{acct.role}</Badge>
                      </div>
                      <div className="grid gap-1.5">
                        <div className="flex items-center justify-between gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5">
                          <span className="truncate font-mono text-[11px] text-foreground">{acct.email}</span>
                          <button
                            type="button"
                            aria-label="Sao chép email"
                            onClick={() => void copyText(emailKey, acct.email)}
                            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            {copiedKey === emailKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5">
                          <span className="truncate font-mono text-[11px] text-foreground">{acct.password}</span>
                          <button
                            type="button"
                            aria-label="Sao chép mật khẩu"
                            onClick={() => void copyText(passKey, acct.password)}
                            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            {copiedKey === passKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="showcase-scenarios-heading" className="grid gap-4">
          <h2 id="showcase-scenarios-heading" className="m-0 text-lg font-bold tracking-tight text-foreground">
            6 Kịch bản Chứng từ Thực tế
          </h2>

          <ErrorMessage message={scenariosRes.error} retry={scenariosRes.reload} />

          {scenariosRes.loading ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Đang tải danh sách 6 kịch bản chứng từ mẫu…
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {(scenariosRes.data?.scenarios ?? []).map(scenario => {
                const statusMeta = BUNDLE_STATUS_META[scenario.expectedStatus];
                return (
                  <Card
                    key={scenario.id}
                    data-testid={`scenario-card-${scenario.id}`}
                    className="flex flex-col rounded-xl"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-primary">{scenario.code}</span>
                        <Badge variant={statusMeta.variant} dot>{statusMeta.label}</Badge>
                      </div>
                      <CardTitle className="text-base">{scenario.titleVi}</CardTitle>
                      <CardDescription className="text-xs leading-relaxed">
                        {scenario.subtitleVi}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-1 flex-col gap-3">
                      <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                        {scenario.descriptionVi}
                      </p>

                      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground">
                        <strong className="font-semibold">Kết quả kỳ vọng: </strong>
                        <span className="text-muted-foreground">{scenario.expectedOutcomeVi}</span>
                      </div>

                      <div className="mt-auto grid gap-2 pt-2">
                        <span className="text-[11px] font-semibold text-muted-foreground">Tệp chứng từ tải xuống</span>
                        <div className="flex flex-wrap gap-2">
                          {scenario.files.map(file => {
                            const isZip = file.filename.endsWith('.zip');
                            return (
                              <a
                                key={file.filename}
                                href={getShowcaseDownloadUrl(scenario.id, file.filename)}
                                download={file.filename}
                                data-testid={`download-${scenario.id}-${file.filename}`}
                                className={cn(
                                  buttonVariants({ variant: isZip ? 'default' : 'outline', size: 'sm' }),
                                  'h-8 gap-1.5 font-mono text-[11px]',
                                )}
                              >
                                {isZip ? <FileArchive className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                                <span>{file.filename}</span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
