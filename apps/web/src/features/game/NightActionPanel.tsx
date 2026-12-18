import { useState } from 'react';
import type {
  WerewolfActionType,
  WerewolfPhase,
  WerewolfPrivateViewerState,
  WerewolfSeatPublic,
} from '@pyneath/contracts';
import { Badge, Button, Input } from '../../shared/components/ui';

export function NightActionPanel({
  phase,
  seats,
  myPrivate,
  selectedTargetId,
  busy,
  onSubmitAction,
}: {
  phase: WerewolfPhase;
  seats: WerewolfSeatPublic[];
  myPrivate: WerewolfPrivateViewerState | null;
  selectedTargetId?: string | null;
  busy: boolean;
  onSubmitAction: (actionType: WerewolfActionType, targetSeatId: string | null, reason?: string) => void;
}) {
  const [selectedAction, setSelectedAction] = useState<WerewolfActionType | null>(null);
  const [voteReason, setVoteReason] = useState('');

  if (!myPrivate || !myPrivate.canActNow || myPrivate.pendingActionTypes.length === 0) {
    return null;
  }

  const activeType = selectedAction && myPrivate.pendingActionTypes.includes(selectedAction)
    ? selectedAction
    : myPrivate.pendingActionTypes[0];

  const aliveTargets = seats.filter(s => {
    if (!s.alive) return false;
    if (activeType === 'wolf_kill') return s.id !== myPrivate.seatId && !myPrivate.teammates.includes(s.id);
    if (activeType === 'seer_inspect' || activeType === 'witch_poison' || activeType === 'hunter_shoot' || activeType === 'day_vote') {
      return s.id !== myPrivate.seatId;
    }
    if (activeType === 'guard_protect') {
      return s.id !== myPrivate.guardLastProtectedSeatId;
    }
    return true;
  });

  const wolfVictimName = myPrivate.witchWolfVictimSeatId
    ? seats.find(s => s.id === myPrivate.witchWolfVictimSeatId)?.displayName
    : null;

  return (
    <section
      className="grid gap-3 rounded-[2px] border border-primary/40 bg-primary/[0.05] p-3.5"
      aria-label="Bảng hành động bí mật"
      data-testid="action-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs font-semibold text-foreground uppercase tracking-wide">
          {phase === 'night' ? 'Hành động Đêm của bạn' : phase === 'day_vote' ? 'Bỏ phiếu treo cổ' : 'Phát súng Thợ săn'}
        </strong>
        {myPrivate.pendingActionTypes.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {myPrivate.pendingActionTypes.map(act => (
              <Button
                key={act}
                type="button"
                size="sm"
                variant={activeType === act ? 'default' : 'outline'}
                onClick={() => setSelectedAction(act)}
              >
                {act === 'witch_heal' ? 'Bình Cứu' : act === 'witch_poison' ? 'Bình Độc' : 'Bỏ qua'}
              </Button>
            ))}
          </div>
        )}
      </div>

      {myPrivate.role === 'guard' && myPrivate.guardLastProtectedSeatId && (
        <p className="m-0 text-[11px] text-muted-foreground">
          Lưu ý luật Bảo vệ: không thể bảo vệ lại{' '}
          <strong>{seats.find(s => s.id === myPrivate.guardLastProtectedSeatId)?.displayName}</strong> 2 đêm liên tiếp.
        </p>
      )}

      {myPrivate.role === 'witch' && wolfVictimName && (
        <p className="m-0 text-xs text-foreground">
          Bầy Sói vừa chọn cắn: <Badge variant="destructive">{wolfVictimName}</Badge>
        </p>
      )}

      {activeType === 'day_vote' && (
        <Input
          value={voteReason}
          onChange={e => setVoteReason(e.target.value)}
          placeholder="Lý do bỏ phiếu (hiển thị trong Voting Graph)..."
          maxLength={200}
          className="h-8 text-xs"
        />
      )}

      {activeType === 'witch_heal' ? (
        <Button
          type="button"
          size="sm"
          disabled={busy || !myPrivate.witchWolfVictimSeatId}
          onClick={() => onSubmitAction('witch_heal', myPrivate.witchWolfVictimSeatId)}
        >
          Dùng bình cứu cho {wolfVictimName ?? 'nạn nhân'}
        </Button>
      ) : activeType === 'witch_skip' ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => onSubmitAction('witch_skip', null)}
        >
          Không dùng thuốc đêm nay
        </Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          {aliveTargets.map(target => {
            const highlighted = selectedTargetId === target.id;
            return (
              <Button
                key={target.id}
                type="button"
                size="sm"
                variant={highlighted ? 'default' : 'outline'}
                disabled={busy}
                data-testid={`action-target-${target.seatIndex}`}
                onClick={() =>
                  onSubmitAction(
                    activeType,
                    target.id,
                    activeType === 'day_vote' ? voteReason.trim() || undefined : undefined,
                  )
                }
              >
                {target.displayName}
              </Button>
            );
          })}
          {(activeType === 'day_vote' || activeType === 'hunter_shoot') && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onSubmitAction(activeType, null, 'Phiếu trắng')}
            >
              Bỏ phiếu trắng
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
