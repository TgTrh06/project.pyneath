import type { WerewolfThreadCluster } from '@pyneath/contracts';
import { Badge } from '../../shared/components/ui';

const CATEGORY_LABEL: Record<string, string> = {
  accusation: 'Nghi vấn',
  defense: 'Biện hộ',
  claim: 'Nhận vai',
  vote_shift: 'Đổi phiếu',
  strategy: 'Chiến thuật',
  narration: 'Dẫn chuyện',
};

export function ThreadDisentanglementPanel({
  threads,
  onJumpToMessage,
}: {
  threads: WerewolfThreadCluster[];
  onJumpToMessage: (messageId: string) => void;
}) {
  return (
    <aside
      className="grid content-start gap-3 rounded-[2px] border border-border bg-card p-3.5"
      aria-label="Phân luồng thảo luận và trích dẫn chứng cứ"
      data-testid="thread-disentanglement-panel"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <h2 className="m-0 text-xs font-semibold uppercase tracking-wide text-foreground">
          Thread Disentanglement (LangGraph GM)
        </h2>
        <Badge variant="outline" className="text-[10px]">
          {threads.length} luồng
        </Badge>
      </div>

      {threads.length === 0 ? (
        <p className="m-0 text-xs text-muted-foreground">
          Chưa có cụm tranh luận công khai nào trong ngày. Gửi tin nhắn hoặc cho AI thảo luận để Chồn Thông trích xuất chứng cứ.
        </p>
      ) : (
        <div className="grid gap-2.5">
          {threads.map(cluster => (
            <article
              key={cluster.threadId}
              className="grid gap-1.5 rounded-[2px] border border-border/80 bg-background/70 p-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <strong className="text-xs font-semibold text-foreground">{cluster.topic}</strong>
                <Badge variant="secondary" className="text-[10px]">
                  {CATEGORY_LABEL[cluster.category] ?? cluster.category}
                </Badge>
              </div>
              <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{cluster.summary}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] font-medium text-muted-foreground">Trích dẫn gốc:</span>
                {cluster.citedMessageIds.map((msgId, idx) => (
                  <button
                    key={msgId}
                    type="button"
                    data-testid={`cite-jump-${msgId}`}
                    onClick={() => onJumpToMessage(msgId)}
                    className="cursor-pointer rounded-[2px] border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary hover:bg-primary/20"
                  >
                    #{idx + 1} · {msgId.slice(-6)}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </aside>
  );
}
