import { useState } from 'react';
import type { ShowcaseEvaluationOrgResponse } from '@pyneath/contracts';
import {
  createShowcaseEvaluationOrg,
  getShowcaseDownloadUrl,
  listShowcaseScenarios,
} from '../../shared/api/clients/showcase';
import { useResource } from '../../shared/api/useResource';
import {
  PixelCornerTicks,
  PixelGrassCtaAccent,
} from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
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
  defaultSignedInHash = '#accountant',
  onNotice,
}: {
  signedIn?: boolean;
  defaultSignedInHash?: string;
  onNotice?: (text: string) => void;
}) {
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
    <div className="ethereal-sky relative flex min-h-dvh flex-col bg-background text-foreground">
      <SiteHeader signedIn={signedIn} signedInHref={defaultSignedInHash} showTheme={true} />

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 pt-24 pb-16 sm:px-8">
        {/* Header Banner */}
        <section className="mb-8 grid gap-4 rounded-[2px] border border-border bg-card/90 p-6 backdrop-blur-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="success" dot>Bộ chứng từ đánh giá chuẩn</Badge>
                <span className="font-mono text-[11px] text-muted-foreground">6 kịch bản XML / PDF / Scan / ZIP</span>
              </div>
              <h1 className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Trải nghiệm Bộ Chứng từ Mẫu &amp; Tổ chức Đánh giá
              </h1>
              <p className="m-0 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Tải trực tiếp các tệp hóa đơn điện tử NĐ123/TT78 (.xml), bản PDF vector, bản scan tiếng Việt có độ nhiễu OCR thực tế, chứng từ giả mạo BEC/MST và gói nén .zip để kiểm thử quy trình đối chiếu trên Pyneath.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                size="lg"
                disabled={creatingOrg}
                onClick={() => void handleCreateEvalOrg()}
                data-testid="init-eval-org-btn"
                className="group relative h-10 overflow-visible rounded-[2px]"
              >
                <PixelGrassCtaAccent />
                <span className="relative z-10 inline-flex items-center gap-2">
                  <StaticIcon name="building" size={15} />
                  <span>{creatingOrg ? 'Đang khởi tạo…' : 'Khởi tạo Tổ chức Đánh giá'}</span>
                </span>
              </Button>
              <a
                href="#login"
                className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-10 rounded-[2px]')}
              >
                Đến trang Đăng nhập
              </a>
            </div>
          </div>

          {orgError && <ErrorMessage message={orgError} />}

          {/* Evaluation Org Credentials Panel */}
          {evalOrg && (
            <div
              data-testid="eval-org-credentials"
              className="relative mt-2 grid gap-3 rounded-[2px] border border-primary/40 bg-primary/[0.05] p-4"
            >
              <PixelCornerTicks />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-sm font-semibold text-foreground">
                    {evalOrg.organizationName}
                  </strong>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">
                    MST: {evalOrg.taxCode}
                  </span>
                </div>
                <Badge variant="default">Đã sẵn sàng PO / GRN / Watchlist mẫu</Badge>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {evalOrg.accounts.map(acc => (
                  <div
                    key={acc.email}
                    className="grid gap-2 rounded-[2px] border border-border bg-background/90 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant={acc.role === 'admin' ? 'default' : acc.role === 'accountant' ? 'success' : 'secondary'}>
                        {acc.role === 'admin' ? 'Admin (Checker)' : acc.role === 'accountant' ? 'Kế toán (Maker)' : 'Nhà cung cấp (Vendor)'}
                      </Badge>
                      <span className="truncate text-[11px] text-muted-foreground">{acc.fullName}</span>
                    </div>
                    <div className="grid gap-1 font-mono text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-foreground">{acc.email}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Sao chép email"
                          title="Sao chép email"
                          className="h-6 px-1.5 text-[10px]"
                          onClick={() => void copyText(`${acc.email}-email`, acc.email)}
                        >
                          <StaticIcon name={copiedKey === `${acc.email}-email` ? 'check' : 'copy'} size={11} />
                        </Button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-muted-foreground">{acc.password}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Sao chép mật khẩu"
                          title="Sao chép mật khẩu"
                          className="h-6 px-1.5 text-[10px]"
                          onClick={() => void copyText(`${acc.email}-pass`, acc.password)}
                        >
                          <StaticIcon name={copiedKey === `${acc.email}-pass` ? 'check' : 'copy'} size={11} />
                        </Button>
                      </div>
                    </div>
                    <a
                      href="#login"
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Đăng nhập vai trò {acc.role} →
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 6 Sample Scenarios */}
        <section aria-labelledby="showcase-scenarios-heading" className="grid gap-4">
          <h2 id="showcase-scenarios-heading" className="m-0 text-lg font-semibold text-foreground">
            6 Kịch bản Chứng từ Thực tế
          </h2>

          <ErrorMessage message={scenariosRes.error} retry={scenariosRes.reload} />

          {scenariosRes.loading ? (
            <p role="status" className="text-xs text-muted-foreground">
              Đang tải danh sách bộ chứng từ mẫu…
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(scenariosRes.data?.scenarios ?? []).map(scenario => {
                const statusMeta = BUNDLE_STATUS_META[scenario.expectedStatus];
                return (
                  <Card key={scenario.id} data-testid={`scenario-card-${scenario.id}`} className="relative">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">{scenario.code}</span>
                        <Badge variant={statusMeta.variant} dot>{statusMeta.label}</Badge>
                      </div>
                      <CardTitle className="text-base">{scenario.titleVi}</CardTitle>
                      <CardDescription>{scenario.subtitleVi}</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-xs">
                      <p className="m-0 leading-relaxed text-muted-foreground">{scenario.descriptionVi}</p>

                      {scenario.highlights.length > 0 && (
                        <ul className="m-0 grid list-none gap-1 p-0 text-[11px] text-foreground">
                          {scenario.highlights.map(item => (
                            <li key={item} className="flex items-start gap-1.5">
                              <StaticIcon name="check" size={12} className="mt-0.5 shrink-0 text-primary" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="rounded-[2px] border border-border/80 bg-muted/25 px-3 py-2 text-[11px]">
                        <strong className="text-foreground">Kết quả kỳ vọng: </strong>
                        <span className="text-muted-foreground">{scenario.expectedOutcomeVi}</span>
                      </div>

                      <div className="grid gap-1.5">
                        <span className="text-[11px] font-semibold text-foreground">Tệp chứng từ tải xuống:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {scenario.files.map(file => (
                            <a
                              key={file.filename}
                              href={getShowcaseDownloadUrl(scenario.id, file.filename)}
                              download={file.filename}
                              title={file.descriptionVi}
                              className={cn(
                                buttonVariants({ variant: 'outline', size: 'sm' }),
                                'h-7 gap-1.5 rounded-[2px] px-2.5 font-mono text-[11px]',
                              )}
                            >
                              <StaticIcon name="download" size={12} className="text-primary" />
                              <span>{file.filename}</span>
                            </a>
                          ))}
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
