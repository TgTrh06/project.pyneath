import { useState } from 'react';
import type { WerewolfRole, WerewolfRoomView } from '@pyneath/contracts';
import { PixelCornerTicks } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { PixelVillagerSprite } from './PixelVillagerSprite';

const ROLE_LABEL: Record<WerewolfRole, string> = {
  werewolf: 'Ma Sói',
  seer: 'Tiên Tri',
  guard: 'Bảo Vệ',
  witch: 'Phù Thủy',
  hunter: 'Thợ Săn',
  villager: 'Dân Làng',
};

export function VictoryOverlay({
  view,
  busy,
  onOpenInspector,
  onRematch,
  onBackLobby,
  onMinimize,
  onNotice,
}: {
  view: WerewolfRoomView;
  busy: boolean;
  onOpenInspector: () => void;
  onRematch: () => void;
  onBackLobby: () => void;
  onMinimize: () => void;
  onNotice?: (text: string) => void;
}) {
  const [copiedReplay, setCopiedReplay] = useState(false);
  const villageWon = view.room.winner === 'village';

  const handleCopyReplayLink = () => {
    if (typeof window === 'undefined') return;
    const link = `${window.location.origin}/#inspector/${view.room.id}`;
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      onNotice?.(`Link Replay: #inspector/${view.room.id}`);
      return;
    }
    Promise.resolve(clipboard.writeText(link))
      .then(() => {
        setCopiedReplay(true);
        onNotice?.('Đã sao chép link Replay.');
      })
      .catch(() => {
        onNotice?.(`Link Replay: #inspector/${view.room.id}`);
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-heading"
      data-testid="victory-overlay"
    >
      <div className="ethereal-glass-pixel relative grid max-h-[90dvh] w-full max-w-xl gap-4 overflow-y-auto rounded-[2px] border border-primary/50 bg-card p-5 sm:p-6 shadow-2xl">
        <PixelCornerTicks />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-3">
            <MartenMascot size="sm" pose="happy" />
            <div className="grid gap-0.5">
              <span className="font-mono text-[10.5px] font-semibold tracking-wider text-primary uppercase">
                Kết thúc sau {view.room.dayNumber} ngày · {view.room.code}
              </span>
              <h2 id="victory-heading" className="m-0 text-xl font-bold tracking-tight text-foreground">
                {villageWon ? 'Phe Dân Làng Chiến Thắng!' : 'Bầy Sói Thống Trị Rừng Thông!'}
              </h2>
            </div>
          </div>

          <Button type="button" size="sm" variant="ghost" onClick={onMinimize}>
            Xem lại khung chat
          </Button>
        </div>

        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
          Toàn bộ vai trò bí mật đã được lật mở. Bạn có thể mở <strong>God-View &amp; Voting Graph</strong> để đối chiếu suy luận nội tâm của các Bot AI hoặc tái đấu ngay với cùng đội hình.
        </p>

        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3">
          {view.seats.map(seat => {
            const role = seat.revealedRole;
            const isWolf = role === 'werewolf';
            return (
              <li
                key={seat.id}
                className={cn(
                  'flex items-center gap-2 rounded-[2px] border p-2 text-xs',
                  seat.alive ? 'border-border bg-background/85' : 'border-border/70 bg-muted/40',
                )}
              >
                <PixelVillagerSprite seatIndex={seat.seatIndex} alive={seat.alive} size={36} />
                <div className="min-w-0 grid gap-0.5">
                  <span className="truncate font-semibold text-foreground">{seat.displayName}</span>
                  <div className="flex flex-wrap items-center gap-1">
                    {role && (
                      <Badge variant={isWolf ? 'destructive' : 'secondary'} className="text-[10px]">
                        {ROLE_LABEL[role] ?? role}
                      </Badge>
                    )}
                    <span className="text-[10px] text-muted-foreground">
                      {seat.alive ? 'Sống' : 'Đã ngã'}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" onClick={onBackLobby}>
            Về Sảnh Làng
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyReplayLink}
            data-testid="copy-replay-link-btn"
          >
            {copiedReplay ? 'Đã chép link Replay' : 'Sao chép link Replay'}
          </Button>
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onRematch} data-testid="rematch-btn">
            {busy ? 'Đang dựng bàn…' : 'Chơi ván mới (Rematch)'}
          </Button>
          <Button type="button" size="sm" onClick={onOpenInspector} data-testid="victory-inspector-btn">
            Mở God-View &amp; Voting Graph
          </Button>
        </div>
      </div>
    </div>
  );
}
