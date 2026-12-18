import { useState } from 'react';
import type { WerewolfAiPersona, WerewolfGodView } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ReplayTimelinePanel } from './ReplayTimelinePanel';

const ROLE_LABEL: Record<string, string> = {
  werewolf: 'Ma Sói',
  seer: 'Tiên Tri',
  guard: 'Bảo Vệ',
  witch: 'Phù Thủy',
  hunter: 'Thợ Săn',
  villager: 'Dân Làng',
};

const PERSONA_LABEL: Record<WerewolfAiPersona, string> = {
  analytical: 'Phân tích',
  aggressive: 'Quyết liệt',
  cautious: 'Thận trọng',
  deceptive: 'Lươn lẹo',
  empathic: 'Đồng cảm',
};

export function GodViewPanel({
  godView,
  aclBlocked,
}: {
  godView: WerewolfGodView | null;
  aclBlocked: boolean;
}) {
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showAllMessages, setShowAllMessages] = useState(false);

  if (aclBlocked) {
    return (
      <section
        className="grid gap-2 rounded-[2px] border border-primary/40 bg-primary/[0.05] p-5"
        data-testid="god-view-acl-locked"
      >
        <div className="flex items-center gap-2 text-primary">
          <StaticIcon name="shield" size={18} />
          <h2 className="m-0 text-sm font-semibold">God-View đang được khóa bởi lá chắn ACL (403)</h2>
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
          Người chơi đang tham gia ghế trong ván đấu không thể xem vai trò ẩn hay suy nghĩ nội tâm của AI để chống gian lận. God-View sẽ tự động mở sau khi ván kết thúc (Post-Game Replay) hoặc dành riêng cho tài khoản Admin giám sát không ngồi ghế chơi.
        </p>
      </section>
    );
  }

  if (!godView) return null;

  const reasoningMessages = godView.messages.filter(m => m.privateThought || m.channel === 'werewolf');
  const displayedMessages = showAllMessages ? godView.messages : reasoningMessages;

  const handleJumpToGodMessage = (messageId: string) => {
    const inReasoning = reasoningMessages.some(m => m.id === messageId);
    if (!inReasoning) {
      setShowAllMessages(true);
    }
    setHighlightedMsgId(messageId);
    if (typeof document !== 'undefined' && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-god-message-id="${messageId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  };

  return (
    <section className="grid gap-5" data-testid="god-view-unlocked">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[2px] border border-border bg-card p-3.5">
          <p className="m-0 text-[11px] uppercase tracking-wider text-muted-foreground">Prompt Injection Đã Chặn</p>
          <p className="mt-1 mb-0 font-mono text-2xl font-bold text-primary">
            {godView.securityAudit.blockedInjectionCount}
          </p>
        </div>
        <div className="rounded-[2px] border border-border bg-card p-3.5">
          <p className="m-0 text-[11px] uppercase tracking-wider text-muted-foreground">Rò rỉ bí mật bị chặn</p>
          <p className="mt-1 mb-0 font-mono text-2xl font-bold text-primary">
            {godView.securityAudit.blockedLeakCount}
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 rounded-[2px] border border-border bg-card p-4">
        <h2 className="m-0 text-sm font-semibold text-foreground">
          God-View · Toàn bộ Vai trò, Persona &amp; Ma trận nghi ngờ (ToM)
        </h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {godView.seats.map(seat => (
            <div key={seat.id} className="grid gap-1.5 rounded-[2px] border border-border bg-background/70 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <strong className="truncate">{seat.displayName}</strong>
                <Badge variant={seat.secretRole === 'werewolf' ? 'destructive' : 'secondary'}>
                  {seat.secretRole ? ROLE_LABEL[seat.secretRole] ?? seat.secretRole : 'Lobby'}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span>
                  {seat.alive ? 'Còn sống' : 'Đã ngã'} · {seat.isAi ? seat.aiStrategy ?? 'AI' : 'Human'}
                </span>
                {seat.isAi && seat.aiPersona && (
                  <Badge variant="outline" className="text-[10px]" data-testid={`god-seat-persona-${seat.seatIndex}`}>
                    {PERSONA_LABEL[seat.aiPersona] ?? seat.aiPersona}
                  </Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <ReplayTimelinePanel godView={godView} onJumpToGodMessage={handleJumpToGodMessage} />

      <div className="grid gap-2.5 rounded-[2px] border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-sm font-semibold text-foreground">
            Đối chiếu Suy luận Nội tâm (Private Thought) vs Phát ngôn Công khai
          </h3>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={!showAllMessages ? 'default' : 'outline'}
              onClick={() => setShowAllMessages(false)}
              className="h-7 px-2 text-xs"
            >
              Suy luận AI &amp; Sói ({reasoningMessages.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={showAllMessages ? 'default' : 'outline'}
              onClick={() => setShowAllMessages(true)}
              className="h-7 px-2 text-xs"
            >
              Toàn bộ nhật ký ({godView.messages.length})
            </Button>
          </div>
        </div>
        {displayedMessages.length === 0 ? (
          <p className="m-0 text-xs text-muted-foreground">
            Chưa có suy luận AI hoặc tin Hang Sói nào được ghi lại trong ván này.
          </p>
        ) : (
          <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30" tabIndex={0} aria-label="Bảng đối chiếu suy luận AI">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3">Ghế / Kênh</th>
                  <th className="py-2 pr-3">Suy luận bí mật (Private Thought)</th>
                  <th className="py-2">Phát ngôn thực tế</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {displayedMessages.map(msg => {
                  const isHighlighted = highlightedMsgId === msg.id;
                  return (
                    <tr
                      key={msg.id}
                      data-god-message-id={msg.id}
                      className={cn('transition-colors', isHighlighted && 'bg-primary/10 ring-2 ring-primary')}
                    >
                      <td className="py-2 pr-3 align-top font-semibold whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{msg.senderName}</span>
                          <Badge variant="outline">{msg.channel}</Badge>
                          <span className="font-mono text-[10px] text-muted-foreground">N{msg.dayNumber}</span>
                        </div>
                      </td>
                      <td className="py-2 pr-3 align-top text-muted-foreground">
                        {msg.privateThought ?? (msg.channel === 'werewolf' ? 'Kênh mật phe Sói' : '—')}
                      </td>
                      <td className="py-2 align-top text-foreground">{msg.content}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
