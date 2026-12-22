import { useEffect, useState, type FormEventHandler } from 'react';
import { Send, Sparkles } from 'lucide-react';
import type { ReconciliationBundleDetail } from '@pyneath/contracts';
import {
  createClarificationThread,
  postClarificationMessage,
} from '../../api/clients/reconciliation';
import { CLARIFICATION_STATUS_LABELS, formatDateTimeVi, ROLE_LABELS } from '../../lib/format';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Textarea,
} from '../ui';

export function BundleClarificationPanel({
  detail,
  onReloadDetail,
  onReloadList,
  onNotice,
}: {
  detail: ReconciliationBundleDetail;
  onReloadDetail: () => void;
  onReloadList: () => void;
  onNotice: (text: string) => void;
}) {
  const [clarSubject, setClarSubject] = useState('');
  const [clarBody, setClarBody] = useState('');
  const [clarLineId, setClarLineId] = useState('');
  const [sendingClar, setSendingClar] = useState(false);
  const [replyBodies, setReplyBodies] = useState<Record<string, string>>({});

  useEffect(() => {
    setClarSubject(
      detail.invoiceNumber
        ? `Yêu cầu làm rõ hóa đơn ${detail.invoiceNumber}`
        : `Yêu cầu làm rõ bộ ${detail.bundleCode}`,
    );
    setClarBody(detail.matchResult?.aiDraftClarification ?? '');
  }, [detail.id, detail.invoiceNumber, detail.bundleCode, detail.matchResult?.aiDraftClarification]);

  const handleSendClarification: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (sendingClar || !clarSubject.trim() || !clarBody.trim()) return;
    setSendingClar(true);
    try {
      await createClarificationThread(detail.id, {
        invoiceLineItemId: clarLineId || null,
        subject: clarSubject.trim(),
        body: clarBody.trim(),
        isAiDraft: Boolean(
          detail.matchResult?.aiDraftClarification &&
            clarBody.trim() === detail.matchResult.aiDraftClarification.trim(),
        ),
      });
      onReloadList();
      onReloadDetail();
      onNotice('Đã gửi yêu cầu làm rõ tới Nhà cung cấp.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể gửi yêu cầu làm rõ.');
    } finally {
      setSendingClar(false);
    }
  };

  return (
    <Card className="rounded-xl">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Phân loại AI &amp; Trao đổi làm rõ với NCC</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-xs">
        {detail.matchResult?.aiTriageSummary && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tóm tắt phân tích AI (LangGraph)</span>
            </div>
            <p className="m-0 leading-relaxed text-foreground">{detail.matchResult.aiTriageSummary}</p>
          </div>
        )}

        <form onSubmit={handleSendClarification} className="grid gap-2.5 rounded-lg border border-border bg-muted/20 p-3">
          <strong className="text-foreground">Gửi yêu cầu làm rõ mới</strong>
          {detail.lineItems.length > 0 && (
            <AppSelect
              ariaLabel="Chọn dòng hàng liên quan"
              value={clarLineId}
              onValueChange={setClarLineId}
              options={[
                { value: '', label: 'Áp dụng cho toàn bộ hóa đơn' },
                ...detail.lineItems.map(line => ({
                  value: line.id,
                  label: `Dòng #${line.lineNo}: ${line.description}`,
                })),
              ]}
            />
          )}
          <Input
            value={clarSubject}
            onChange={e => setClarSubject(e.target.value)}
            placeholder="Tiêu đề yêu cầu làm rõ"
            required
          />
          <Textarea
            rows={3}
            value={clarBody}
            onChange={e => setClarBody(e.target.value)}
            placeholder="Nội dung chi tiết gửi Nhà cung cấp…"
            required
          />
          <Button type="submit" size="sm" variant="outline" disabled={sendingClar} className="w-fit gap-1.5">
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sendingClar ? 'Đang gửi…' : 'Gửi yêu cầu làm rõ'}</span>
          </Button>
        </form>

        {detail.clarifications.map(thread => (
          <div key={thread.id} className="grid gap-2 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{thread.subject}</strong>
              <Badge variant={thread.status === 'resolved' ? 'success' : 'chestnut'}>
                {CLARIFICATION_STATUS_LABELS[thread.status] ?? thread.status}
              </Badge>
            </div>
            {thread.messages.map(msg => (
              <div key={msg.id} className="rounded-md bg-muted/40 px-3 py-2">
                <div className="flex justify-between gap-2 text-[10.5px] text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {ROLE_LABELS[msg.authorRole] ?? msg.authorRole}
                  </span>
                  <span className="font-mono">{formatDateTimeVi(msg.createdAt)}</span>
                </div>
                <p className="mt-0.5 mb-0 whitespace-pre-wrap text-foreground">{msg.body}</p>
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                value={replyBodies[thread.id] ?? ''}
                onChange={e => setReplyBodies(p => ({ ...p, [thread.id]: e.target.value }))}
                placeholder="Phản hồi thêm hoặc xác nhận xong…"
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const body = (replyBodies[thread.id] ?? '').trim();
                  if (!body) return;
                  void postClarificationMessage(thread.id, { body, resolve: true })
                    .then(() => {
                      setReplyBodies(p => ({ ...p, [thread.id]: '' }));
                      onNotice('Đã gửi phản hồi và đóng luồng làm rõ.');
                      onReloadDetail();
                    })
                    .catch(err => {
                      onNotice(err instanceof Error ? err.message : 'Chưa thể gửi phản hồi làm rõ.');
                    });
                }}
              >
                Đóng &amp; Gửi
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
