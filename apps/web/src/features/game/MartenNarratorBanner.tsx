import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Badge, Button } from '../../shared/components/ui';
import type { WerewolfRoomSummary } from '@pyneath/contracts';

const PHASE_BADGE: Record<string, string> = {
  lobby: 'Sảnh chờ',
  night: 'Màn Đêm',
  day_discussion: 'Ngày · Thảo luận',
  day_vote: 'Ngày · Bỏ phiếu',
  hunter_shot: 'Thợ săn bắn cuối',
  finished: 'Ván đã kết thúc',
};

export function MartenNarratorBanner({
  room,
  narration,
  socketConnected,
  onCopyCode,
}: {
  room: WerewolfRoomSummary;
  narration: string | null;
  socketConnected: boolean;
  onCopyCode: () => void;
}) {
  const isNight = room.phase === 'night';
  const pose = isNight ? 'focus' : room.status === 'finished' ? 'happy' : 'idle';

  return (
    <section
      className="grid items-center gap-3 rounded-[2px] border border-border bg-card/90 p-3.5 sm:grid-cols-[auto_1fr_auto]"
      aria-label="Quản trò Chồn Thông"
      data-testid="gm-narrator-banner"
    >
      <MartenMascot size="sm" pose={pose} />
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isNight ? 'default' : 'secondary'}>
            {PHASE_BADGE[room.phase] ?? room.phase} · Ngày {room.dayNumber}
          </Badge>
          <span
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
            title="Trạng thái Socket.IO Realtime"
          >
            <span
              className={`h-2 w-2 rounded-full ${socketConnected ? 'bg-primary' : 'bg-muted-foreground/40'}`}
              aria-hidden="true"
            />
            {socketConnected ? 'Realtime Live' : 'HTTP Sync'}
          </span>
          {room.winner && (
            <Badge variant="default">
              Thắng: {room.winner === 'village' ? 'Phe Dân Làng' : 'Bầy Sói'}
            </Badge>
          )}
        </div>
        <p className="m-0 text-xs leading-relaxed text-foreground sm:text-sm" data-testid="gm-narration-text">
          {narration || 'Chồn Thông đang quan sát tán rừng...'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCopyCode} title="Sao chép mã bàn">
          Mã: <span className="ml-1 font-mono font-bold">{room.code}</span>
        </Button>
      </div>
    </section>
  );
}
