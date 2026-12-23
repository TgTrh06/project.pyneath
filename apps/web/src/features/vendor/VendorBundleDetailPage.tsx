import { vendorStatusLabel } from '../../shared/lib/format';
import { useState } from 'react';
import { FileUp, Send } from 'lucide-react';
import type { ReconciliationBundleDetail, ReconciliationBundleSummary } from '@pyneath/contracts';
import { postClarificationMessage } from '../../shared/api/clients/reconciliation';
import { BundleDetailHeader } from '../../shared/components/documents/BundleDetailHeader';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { CLARIFICATION_STATUS_LABELS, formatDateTimeVi, ROLE_LABELS } from '../../shared/lib/format';

export function VendorBundleDetailPage({
  detail,
  loading,
  error,
  onBack,
  onResubmit,
  onRefresh,
  onNotice,
}: {
  detail: ReconciliationBundleDetail | null;
  loading: boolean;
  error: string;
  onBack: () => void;
  onResubmit: (bundle: ReconciliationBundleSummary) => void;
  onRefresh: () => void;
  onNotice: (text: string) => void;
}) {
  const [rightTab, setRightTab] = useState<'overview' | 'clarifications'>('overview');
  const [replyBodies, setReplyBodies] = useState<Record<string, string>>({});
  const [replyingThreadId, setReplyingThreadId] = useState<string | null>(null);

  if (loading && !detail) {
    return <p className="p-8 text-sm text-muted-foreground">Đang tải chi tiết bộ chứng từ…</p>;
  }

  if (!detail) {
    return (
      <div className="p-6">
        <ErrorMessage message={error || 'Không tìm thấy bộ chứng từ.'} retry={onRefresh} />
      </div>
    );
  }

  const sendReply = async (threadId: string) => {
    const body = (replyBodies[threadId] ?? '').trim();
    if (!body) return;
    setReplyingThreadId(threadId);
    try {
      await postClarificationMessage(threadId, { body });
      setReplyBodies(prev => ({ ...prev, [threadId]: '' }));
      onNotice('Đã gửi phản hồi giải trình tới Kế toán.');
      onRefresh();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Chưa thể gửi phản hồi.');
    } finally {
      setReplyingThreadId(null);
    }
  };

  const match = detail.matchResult;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <BundleDetailHeader
        bundleCode={detail.bundleCode}
        version={detail.version}
        status={detail.status}
        statusLabel={vendorStatusLabel(detail.status)}
        proposedBy={detail.proposedBy}
        riskLevel={detail.riskLevel}
        subtitle={`Số HĐ: ${detail.invoiceNumber ?? 'Chưa trích xuất'} · MST: ${detail.vendorTaxCode ?? '—'}`}
        backLabel="Hồ sơ đã nộp"
        onBack={onBack}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => onResubmit(detail)}
            data-testid="vendor-resubmit-btn"
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nộp lại phiên bản mới (v{detail.version + 1})</span>
          </Button>
        }
      />

      <div className="grid min-w-0 flex-1 items-start gap-5 p-4 sm:p-6 lg:grid-cols-2">
        {/* Left Sticky Document Viewer */}
        <div className="min-w-0 lg:sticky lg:top-[128px]">
          <XmlPdfPreviewer documents={detail.documents} />
        </div>

        {/* Right Tabbed Inspector */}
        <div className="grid min-w-0 gap-4">
          <div role="tablist" aria-label="Thông tin hồ sơ" className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/60 p-1">
            <button
              type="button"
              role="tab"
              data-testid="vendor-detail-tab-overview"
              aria-selected={rightTab === 'overview'}
              onClick={() => setRightTab('overview')}
              className={cn(
                'h-8 cursor-pointer rounded-md text-xs font-semibold transition-colors',
                rightTab === 'overview' ? 'bg-card text-foreground shadow-xs border border-border/70' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Tổng quan đối chiếu
            </button>
            <button
              type="button"
              role="tab"
              data-testid="vendor-detail-tab-clarifications"
              aria-selected={rightTab === 'clarifications'}
              onClick={() => setRightTab('clarifications')}
              className={cn(
                'h-8 cursor-pointer rounded-md text-xs font-semibold transition-colors',
                rightTab === 'clarifications' ? 'bg-card text-foreground shadow-xs border border-border/70' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Trao đổi giải trình ({detail.clarifications.length})
            </button>
          </div>

          {rightTab === 'overview' ? (
            <div className="grid gap-4">
              <Card className="rounded-xl">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Kết quả đối chiếu &amp; Cảnh báo</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 text-xs">
                  {detail.status === 'fraud_flagged' && <p role="status" className="rounded-lg border border-border bg-muted/35 p-3">Doanh nghiệp đang xác minh thông tin. Bạn sẽ nhận yêu cầu khi cần bổ sung chứng từ.</p>}
                  {match?.aiTriageSummary && (
                    <p className="m-0 rounded-lg border border-border bg-muted/35 p-3 leading-relaxed text-foreground">
                      {match.aiTriageSummary}
                    </p>
                  )}

                  {(match?.fraudFindings.length ?? 0) > 0 && (
                    <div className="grid gap-2">
                      {match!.fraudFindings.map((flag, i) => (
                        <div key={`${flag.code}-${i}`} className="rounded-lg border border-rose-500/35 bg-rose-500/8 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-rose-700 dark:text-rose-300">{flag.titleVi}</strong>
                            <Badge variant="destructive">{flag.code}</Badge>
                          </div>
                          <p className="m-0 mt-1 text-muted-foreground">{flag.detailVi}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {(match?.discrepancies.length ?? 0) > 0 && (
                    <div className="grid gap-2">
                      {match!.discrepancies.map((disc, i) => (
                        <div key={`${disc.code}-${i}`} className="rounded-lg border border-amber-500/35 bg-amber-500/8 p-3">
                          <strong className="text-amber-900 dark:text-amber-300">{disc.field}</strong>
                          <p className="m-0 mt-1 text-muted-foreground">{disc.messageVi}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {match && detail.status !== 'fraud_flagged' && ['matched', 'tolerance_pass'].includes(match.overallStatus) && match.fraudFindings.length === 0 && match.discrepancies.length === 0 && (
                    <p className="m-0 rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-3 font-medium text-emerald-800 dark:text-emerald-300">
                      Không phát hiện sai lệch hoặc dấu hiệu bất thường nào.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="grid gap-3">
              {detail.clarifications.length === 0 ? (
                <Card className="rounded-xl">
                  <CardContent className="p-6 text-center text-xs text-muted-foreground">
                    Chưa có yêu cầu giải trình nào từ Kế toán cho bộ chứng từ này.
                  </CardContent>
                </Card>
              ) : (
                detail.clarifications.map(thread => (
                  <Card key={thread.id} className="rounded-xl">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-sm">{thread.subject}</CardTitle>
                        <Badge variant={thread.status === 'resolved' ? 'success' : 'chestnut'}>
                          {CLARIFICATION_STATUS_LABELS[thread.status] ?? thread.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                      <div className="grid gap-2">
                        {thread.messages.map(msg => (
                          <div key={msg.id} className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <strong className="text-foreground">{ROLE_LABELS[msg.authorRole] ?? msg.authorRole}</strong>
                              <span className="font-mono text-[10.5px] text-muted-foreground">
                                {formatDateTimeVi(msg.createdAt)}
                              </span>
                            </div>
                            <p className="m-0 leading-relaxed text-foreground">{msg.body}</p>
                          </div>
                        ))}
                      </div>
                      <div className="grid gap-2">
                        <Textarea
                          rows={2}
                          value={replyBodies[thread.id] ?? ''}
                          onChange={e => setReplyBodies(prev => ({ ...prev, [thread.id]: e.target.value }))}
                          placeholder="Nhập giải trình hoặc đính chính từ Nhà cung cấp…"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={replyingThreadId === thread.id || !(replyBodies[thread.id] ?? '').trim()}
                          onClick={() => void sendReply(thread.id)}
                          className="w-fit"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{replyingThreadId === thread.id ? 'Đang gửi…' : 'Gửi phản hồi'}</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
