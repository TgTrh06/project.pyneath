import { useState, type FormEventHandler } from 'react';
import type {
  WerewolfAgentStrategy,
  WerewolfHouseRules,
  WerewolfRole,
  WerewolfRoomView,
} from '@pyneath/contracts';
import { PixelPineLogo } from '../../shared/components/botanical/PineGrassAccents';
import { Badge, Button, ErrorMessage, Input } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { MartenNarratorBanner } from './MartenNarratorBanner';
import { RoundTableStage } from './RoundTableStage';

const DEFAULT_HOUSE_RULES: WerewolfHouseRules = {
  revealRoleOnDeath: true,
  tieBreakRule: 'no_lynch',
  witchCanSelfHeal: true,
};

const ROLE_META: ReadonlyArray<{ id: WerewolfRole; label: string; team: 'wolf' | 'village'; hint: string }> = [
  { id: 'werewolf', label: 'Ma Sói', team: 'wolf', hint: 'Cắn 1 người mỗi đêm' },
  { id: 'seer', label: 'Tiên Tri', team: 'village', hint: 'Soi danh tính mỗi đêm' },
  { id: 'guard', label: 'Bảo Vệ', team: 'village', hint: 'Che chắn 1 người/đêm' },
  { id: 'witch', label: 'Phù Thủy', team: 'village', hint: '1 bình Cứu + 1 Độc' },
  { id: 'hunter', label: 'Thợ Săn', team: 'village', hint: 'Bắn kéo theo khi ngã' },
  { id: 'villager', label: 'Dân Làng', team: 'village', hint: 'Tranh luận & bỏ phiếu' },
];

function rebuildRoleSetWithChange(
  current: readonly WerewolfRole[],
  maxPlayers: number,
  targetRole: WerewolfRole,
  delta: 1 | -1,
): WerewolfRole[] | null {
  const counts: Record<WerewolfRole, number> = {
    werewolf: 0,
    seer: 0,
    guard: 0,
    witch: 0,
    hunter: 0,
    villager: 0,
  };
  for (const r of current) counts[r] += 1;

  if (targetRole === 'villager') return null;

  const nextVal = counts[targetRole] + delta;
  if (nextVal < 0) return null;
  if (targetRole === 'werewolf') {
    if (nextVal < 1 || nextVal >= maxPlayers - nextVal) return null;
  } else if (nextVal > 2) {
    return null;
  }

  counts[targetRole] = nextVal;
  const nonVillagerTotal =
    counts.werewolf + counts.seer + counts.guard + counts.witch + counts.hunter;
  const villagersNeeded = maxPlayers - nonVillagerTotal;
  if (villagersNeeded < 0) return null;
  counts.villager = villagersNeeded;

  const nextList: WerewolfRole[] = [];
  for (const meta of ROLE_META) {
    for (let i = 0; i < counts[meta.id]; i++) nextList.push(meta.id);
  }
  return nextList;
}

export function WaitingRoomView({
  view,
  myAccountId,
  isHostOrAdmin,
  socketConnected,
  busy,
  error,
  onStartGame,
  onUpdateConfig,
  onSendLobbyChat,
  onCopyInvite,
  onBackLobby,
  onRetryLoad,
}: {
  view: WerewolfRoomView;
  myAccountId: string;
  isHostOrAdmin: boolean;
  socketConnected: boolean;
  busy: boolean;
  error: string;
  onStartGame: () => void;
  onUpdateConfig: (patch: {
    maxPlayers?: number;
    roleSet?: WerewolfRole[];
    aiStrategy?: WerewolfAgentStrategy;
    houseRules?: Partial<WerewolfHouseRules>;
    fillAiSeats?: boolean;
  }) => void;
  onSendLobbyChat: (content: string) => void;
  onCopyInvite: (kind: 'code' | 'link') => void;
  onBackLobby: () => void;
  onRetryLoad: () => void;
}) {
  const [chatText, setChatText] = useState('');
  const [deckModalOpen, setDeckModalOpen] = useState(false);

  const handleChatSubmit: FormEventHandler<HTMLFormElement> = event => {
    event.preventDefault();
    if (!chatText.trim() || busy) return;
    onSendLobbyChat(chatText.trim());
    setChatText('');
  };

  const roleCounts = view.room.roleSet.reduce<Record<WerewolfRole, number>>(
    (acc, r) => {
      acc[r] = (acc[r] ?? 0) + 1;
      return acc;
    },
    { werewolf: 0, seer: 0, guard: 0, witch: 0, hunter: 0, villager: 0 },
  );
  const currentStrategy: WerewolfAgentStrategy =
    view.seats.find(s => s.isAi)?.aiStrategy ?? 'tom_multi_agent';
  const hasAiSeats = view.seats.some(s => s.isAi);
  const houseRules = view.room.houseRules ?? DEFAULT_HOUSE_RULES;

  return (
    <section className="flex min-h-dvh flex-1 flex-col bg-background" aria-labelledby="waiting-room-heading">
      {/* Compact Pixel Game Top HUD */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <PixelPineLogo className="h-5 w-5 shrink-0 text-primary" />
            <h1 id="waiting-room-heading" className="m-0 truncate text-sm font-semibold text-foreground sm:text-base">
              {view.room.title}
            </h1>
            <Badge variant="outline" className="font-mono text-[11px]">
              Phòng chờ · {view.room.code}
            </Badge>
            <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:inline-flex">
              <span
                className={cn('h-2 w-2 rounded-full', socketConnected ? 'bg-primary' : 'bg-muted-foreground/40')}
                aria-hidden="true"
              />
              {socketConnected ? 'Realtime' : 'Đang đồng bộ'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onCopyInvite('link')}
              data-testid="copy-invite-link-btn"
            >
              Sao chép link mời (#join/{view.room.code})
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onBackLobby}>
              Về Sảnh
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 gap-3 px-4 py-3 sm:px-6">
        <MartenNarratorBanner
          room={view.room}
          narration={view.gmNarration}
          socketConnected={socketConnected}
          onCopyCode={() => onCopyInvite('code')}
        />

        <ErrorMessage message={error} retry={onRetryLoad} />

        {/* 72% 2D Round-Table Stage + 28% Lobby Chat Side-Panel */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid content-start gap-3">
            <RoundTableStage
              view={view}
              mode="lobby"
              myAccountId={myAccountId}
              busy={busy}
              onCopyCode={() => onCopyInvite('code')}
            />

            {/* Diegetic Campfire Config & Start Bar */}
            <div
              className="grid gap-3 rounded-[2px] border border-border bg-card p-3.5"
              data-testid="role-configurator"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDeckModalOpen(prev => !prev)}
                    data-testid="toggle-deck-modal-btn"
                  >
                    {deckModalOpen ? 'Đóng bộ 6 Vai trò' : `Chỉnh 6 Vai trò (${view.room.maxPlayers} ghế)`}
                  </Button>
                  {isHostOrAdmin && (
                    <>
                      {view.seats.length < view.room.maxPlayers && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          data-testid="fill-ai-seats-btn"
                          onClick={() => onUpdateConfig({ fillAiSeats: true })}
                        >
                          Điền nhanh ghế AI
                        </Button>
                      )}
                      {hasAiSeats && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => onUpdateConfig({ fillAiSeats: false })}
                        >
                          Xóa bot AI
                        </Button>
                      )}
                    </>
                  )}
                </div>

                {isHostOrAdmin ? (
                  <Button
                    type="button"
                    size="default"
                    disabled={busy || view.seats.length < 5}
                    data-testid="start-game-btn"
                    onClick={onStartGame}
                  >
                    Bắt đầu Đêm 1 ({view.seats.length}/{view.room.maxPlayers})
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">Đang chờ Chủ phòng bắt đầu Đêm 1…</span>
                )}
              </div>

              {/* Compact Inline House Rules Row */}
              <div
                className="grid gap-2 border-t border-border/80 pt-3 sm:grid-cols-3"
                data-testid="house-rules-panel"
              >
                <div className="flex items-center justify-between gap-2 rounded-[2px] border border-border/80 bg-background/70 px-2.5 py-2">
                  <span className="text-xs font-medium text-foreground">Lật vai khi bị loại</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={houseRules.revealRoleOnDeath}
                    aria-label="Lật vai trò khi bị loại"
                    data-testid="house-rule-reveal-role"
                    disabled={busy || !isHostOrAdmin}
                    onClick={() =>
                      onUpdateConfig({ houseRules: { revealRoleOnDeath: !houseRules.revealRoleOnDeath } })
                    }
                    className={cn(
                      'relative inline-flex h-5 w-10 shrink-0 items-center rounded-[2px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                      isHostOrAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-65',
                      houseRules.revealRoleOnDeath ? 'border-primary bg-primary' : 'border-border bg-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-3.5 w-3.5 rounded-[1px] bg-background shadow-2xs transition-transform',
                        houseRules.revealRoleOnDeath ? 'translate-x-5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[2px] border border-border/80 bg-background/70 px-2.5 py-2">
                  <span className="text-xs font-medium text-foreground">Hòa phiếu ngẫu nhiên</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={houseRules.tieBreakRule === 'random_among_tied'}
                    aria-label="Xử hòa phiếu ngẫu nhiên"
                    data-testid="house-rule-tie-break"
                    disabled={busy || !isHostOrAdmin}
                    onClick={() =>
                      onUpdateConfig({
                        houseRules: {
                          tieBreakRule:
                            houseRules.tieBreakRule === 'random_among_tied' ? 'no_lynch' : 'random_among_tied',
                        },
                      })
                    }
                    className={cn(
                      'relative inline-flex h-5 w-10 shrink-0 items-center rounded-[2px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                      isHostOrAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-65',
                      houseRules.tieBreakRule === 'random_among_tied'
                        ? 'border-primary bg-primary'
                        : 'border-border bg-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-3.5 w-3.5 rounded-[1px] bg-background shadow-2xs transition-transform',
                        houseRules.tieBreakRule === 'random_among_tied' ? 'translate-x-5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[2px] border border-border/80 bg-background/70 px-2.5 py-2">
                  <span className="text-xs font-medium text-foreground">Phù Thủy tự cứu</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={houseRules.witchCanSelfHeal}
                    aria-label="Phù Thủy được tự cứu"
                    data-testid="house-rule-witch-self-heal"
                    disabled={busy || !isHostOrAdmin}
                    onClick={() =>
                      onUpdateConfig({ houseRules: { witchCanSelfHeal: !houseRules.witchCanSelfHeal } })
                    }
                    className={cn(
                      'relative inline-flex h-5 w-10 shrink-0 items-center rounded-[2px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                      isHostOrAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-65',
                      houseRules.witchCanSelfHeal ? 'border-primary bg-primary' : 'border-border bg-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-3.5 w-3.5 rounded-[1px] bg-background shadow-2xs transition-transform',
                        houseRules.witchCanSelfHeal ? 'translate-x-5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>
              </div>

              {/* Expandable 6-Role Deck & AI Strategy Configurator */}
              {deckModalOpen && (
                <div className="grid gap-3 border-t border-border pt-3">
                  {isHostOrAdmin && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1" role="group" aria-label="Số ghế tối đa">
                        {[5, 6, 7, 8].map(count => (
                          <Button
                            key={count}
                            type="button"
                            size="sm"
                            variant={view.room.maxPlayers === count ? 'default' : 'outline'}
                            disabled={busy || view.seats.filter(s => !s.isAi).length > count}
                            onClick={() => onUpdateConfig({ maxPlayers: count })}
                            className="h-7 px-2.5 text-xs"
                          >
                            {count} ghế
                          </Button>
                        ))}
                      </div>
                      <select
                        aria-label="Chiến lược AI"
                        value={currentStrategy}
                        disabled={busy}
                        onChange={e => onUpdateConfig({ aiStrategy: e.target.value as WerewolfAgentStrategy })}
                        className="h-7 rounded-[2px] border border-border bg-background px-2 text-[11px] text-foreground"
                      >
                        <option value="tom_multi_agent">AI: ToM Multi-Agent</option>
                        <option value="single_prompt">AI: Single Prompt</option>
                        <option value="rule_baseline">AI: Rule Baseline</option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {ROLE_META.map(meta => {
                      const count = roleCounts[meta.id] ?? 0;
                      const canAdd =
                        isHostOrAdmin &&
                        meta.id !== 'villager' &&
                        rebuildRoleSetWithChange(view.room.roleSet, view.room.maxPlayers, meta.id, 1) !== null;
                      const canRemove =
                        isHostOrAdmin &&
                        meta.id !== 'villager' &&
                        rebuildRoleSetWithChange(view.room.roleSet, view.room.maxPlayers, meta.id, -1) !== null;

                      return (
                        <div
                          key={meta.id}
                          className={cn(
                            'grid gap-1 rounded-[2px] border p-2 text-xs',
                            count > 0 ? 'border-border bg-background/80' : 'border-border/60 bg-muted/35',
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <strong className={meta.team === 'wolf' ? 'text-destructive' : 'text-foreground'}>
                              {meta.label}
                            </strong>
                            <Badge variant={meta.team === 'wolf' && count > 0 ? 'destructive' : 'secondary'} className="font-mono text-[10px]">
                              x{count}
                            </Badge>
                          </div>
                          <span className="text-[10.5px] text-muted-foreground">{meta.hint}</span>
                          {isHostOrAdmin && meta.id !== 'villager' && (
                            <div className="flex items-center gap-1 pt-0.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy || !canRemove}
                                className="h-6 px-2 text-xs"
                                aria-label={`Giảm ${meta.label}`}
                                onClick={() => {
                                  const next = rebuildRoleSetWithChange(view.room.roleSet, view.room.maxPlayers, meta.id, -1);
                                  if (next) onUpdateConfig({ roleSet: next });
                                }}
                              >
                                -
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy || !canAdd}
                                className="h-6 px-2 text-xs"
                                aria-label={`Tăng ${meta.label}`}
                                onClick={() => {
                                  const next = rebuildRoleSetWithChange(view.room.roleSet, view.room.maxPlayers, meta.id, 1);
                                  if (next) onUpdateConfig({ roleSet: next });
                                }}
                              >
                                +
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Compact Waiting Room Chat Side-Panel */}
          <div className="flex min-h-[380px] flex-col rounded-[2px] border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <strong className="text-xs font-semibold uppercase tracking-wide text-foreground">
                Chat Phòng Chờ
              </strong>
              <span className="font-mono text-[11px] text-muted-foreground">#{view.room.code}</span>
            </div>

            <div
              className="flex-1 space-y-2 overflow-y-auto p-3 max-h-[540px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              data-testid="chat-feed"
              tabIndex={0}
              aria-label="Lịch sử chat phòng chờ"
            >
              {view.messages.map(msg => (
                <div
                  key={msg.id}
                  data-message-id={msg.id}
                  className={cn(
                    'grid gap-0.5 rounded-[2px] border px-3 py-2 text-xs',
                    msg.channel === 'system' ? 'border-primary/30 bg-primary/[0.04]' : 'border-border bg-background/80',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <strong className="text-foreground">{msg.senderName}</strong>
                    <span className="font-mono">{msg.id.slice(-6)}</span>
                  </div>
                  <p className="m-0 leading-relaxed text-foreground">{msg.content}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleChatSubmit} className="flex items-center gap-2 border-t border-border p-3">
              <Input
                value={chatText}
                onChange={e => setChatText(e.target.value)}
                placeholder="Nhắn với mọi người trước khi Đêm 1 bắt đầu…"
                maxLength={800}
                disabled={busy}
                data-testid="chat-input"
              />
              <Button type="submit" size="sm" disabled={busy || !chatText.trim()} data-testid="chat-send-btn">
                Gửi
              </Button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
