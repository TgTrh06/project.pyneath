import { useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { WerewolfActionType, WerewolfAiPersona, WerewolfRoomView } from '@pyneath/contracts';
import { PixelCornerTicks } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { ForestClearingCanvas } from './ForestClearingCanvas';
import { NightActionPanel } from './NightActionPanel';
import { PixelEmptyStump, PixelVillagerSprite } from './PixelVillagerSprite';
import { getSeatCoord } from './roundTableLayout';
import { TableVfxOverlay, type ActiveSkillVfx } from './TableVfxOverlay';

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

function truncateSpeech(text: string, maxLen = 58): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function RoundTableStage({
  view,
  mode,
  myAccountId,
  selectedTargetId = null,
  onSelectTarget,
  busy = false,
  aiThinking = false,
  recentVfx = null,
  phaseBannerKey = null,
  onSubmitAction,
  onCopyCode,
}: {
  view: WerewolfRoomView;
  mode: 'lobby' | 'active';
  myAccountId?: string;
  selectedTargetId?: string | null;
  onSelectTarget?: (seatId: string | null) => void;
  busy?: boolean;
  aiThinking?: boolean;
  recentVfx?: ActiveSkillVfx | null;
  phaseBannerKey?: string | null;
  onSubmitAction?: (actionType: WerewolfActionType, targetSeatId: string | null, reason?: string) => void;
  onCopyCode?: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const [roleCardExpanded, setRoleCardExpanded] = useState(false);

  const isNight = view.room.phase === 'night';
  const myPrivate = view.myPrivate;
  const totalSeats = mode === 'lobby'
    ? Math.max(5, view.room.maxPlayers)
    : Math.max(5, view.seats.length || view.room.maxPlayers);

  // Tally votes for current day
  const voteCounts = useMemo(
    () =>
      view.votes
        .filter(v => v.dayNumber === view.room.dayNumber && v.targetSeatId)
        .reduce<Record<string, number>>((acc, v) => {
          if (v.targetSeatId) acc[v.targetSeatId] = (acc[v.targetSeatId] ?? 0) + 1;
          return acc;
        }, {}),
    [view.votes, view.room.dayNumber],
  );

  // Latest speech bubble per seat from ACL-filtered visible messages (last 4 messages)
  const recentSpeechBySeat = useMemo(() => {
    const map = new Map<string, string>();
    const recent = view.messages
      .filter(m => m.senderSeatId && (m.channel === 'public' || (myPrivate?.role === 'werewolf' && m.channel === 'werewolf')))
      .slice(-3);
    for (const msg of recent) {
      if (msg.senderSeatId) {
        map.set(msg.senderSeatId, truncateSpeech(msg.content));
      }
    }
    return map;
  }, [view.messages, myPrivate?.role]);

  const martenPose = isNight ? 'focus' : view.room.status === 'finished' ? 'happy' : 'idle';
  const slots = mode === 'lobby'
    ? Array.from({ length: totalSeats }, (_, idx) => view.seats[idx] ?? null)
    : view.seats;

  return (
    <div
      className="relative flex min-h-[470px] w-full flex-col overflow-hidden rounded-[2px] border border-border bg-[#0e1b15] shadow-md sm:min-h-[540px] lg:min-h-[590px]"
      data-testid={mode === 'lobby' ? 'waiting-seat-ring' : 'village-clearing-stage'}
    >
      <PixelCornerTicks />

      {/* Layer 1: 60fps 2D Forest Clearing + Campfire Canvas */}
      <ForestClearingCanvas
        phase={view.room.phase}
        winner={view.room.winner}
        reducedMotion={Boolean(prefersReduced)}
      />

      {/* Layer 2: SVG Vote Beams, ACL-Safe Skill VFX & Phase Ribbon */}
      <TableVfxOverlay
        phase={view.room.phase}
        dayNumber={view.room.dayNumber}
        seats={view.seats}
        votes={view.votes}
        maxPlayers={totalSeats}
        recentVfx={recentVfx}
        phaseBannerKey={phaseBannerKey}
      />

      {/* Layer 3: Center Chồn Thông Game Master & Compact Narration Pill */}
      <div
        className="pointer-events-none absolute top-[50%] left-1/2 z-15 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 text-center"
      >
        <div className="relative flex items-center justify-center">
          {isNight && (
            <span
              className="pointer-events-none absolute -top-2 -right-2 h-4 w-4 rounded-full bg-amber-300/60 blur-[3px]"
              aria-hidden="true"
            />
          )}
          <MartenMascot size="sm" pose={martenPose} />
        </div>
        {view.gmNarration && (
          <div className="max-w-[205px] rounded-[2px] border border-[#3d6b52] bg-[#111e18]/92 px-2.5 py-1 text-[10.5px] font-medium leading-snug text-[#eef5f0] shadow-md sm:max-w-[240px]">
            {truncateSpeech(view.gmNarration, 82)}
          </div>
        )}
      </div>

      {/* Layer 4: 5-8 Seated Characters Around the Clearing */}
      <div className="relative z-25 flex-1">
        {slots.map((seat, idx) => {
          const seatIndex = seat ? seat.seatIndex : idx;
          const coord = getSeatCoord(seatIndex, totalSeats);

          if (!seat) {
            return (
              <div
                key={`empty-${idx}`}
                data-testid={`waiting-seat-${idx}`}
                style={{ left: `${coord.xPct}%`, top: `${coord.yPct}%`, zIndex: coord.zIndex }}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
              >
                <PixelEmptyStump seatNumber={idx + 1} />
                <span className="rounded-[2px] border border-[#355543] bg-[#111e18]/90 px-2 py-0.5 text-[10px] font-medium text-[#dbe8df]">
                  Ghế trống
                </span>
              </div>
            );
          }

          const isMe = mode === 'lobby'
            ? seat.accountId === myAccountId
            : myPrivate?.seatId === seat.id;
          const isHostSeat = seat.accountId === view.room.hostAccountId;
          const isWolfMate = Boolean(myPrivate?.teammates.includes(seat.id));
          const seerResult = myPrivate?.seerInspections.find(rec => rec.targetSeatId === seat.id);
          const votesOnSeat = voteCounts[seat.id] ?? 0;
          const isTargetable = Boolean(mode === 'active' && myPrivate?.canActNow && seat.alive && !isMe);
          const isSelectedTarget = selectedTargetId === seat.id;
          const speechText = recentSpeechBySeat.get(seat.id);
          const isSleeping =
            mode === 'active' &&
            seat.alive &&
            isNight &&
            !(isMe && myPrivate?.canActNow) &&
            !(myPrivate?.role === 'werewolf' && isWolfMate);

          return (
            <div
              key={seat.id}
              style={{ left: `${coord.xPct}%`, top: `${coord.yPct}%`, zIndex: coord.zIndex + (speechText ? 15 : 0) }}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            >
              {/* Floating Pixel Speech Bubble */}
              {speechText && seat.alive && (
                <div
                  className="pointer-events-none mb-1 max-w-[155px] rounded-[2px] border border-[#1d6b48] bg-[#ffffff] px-2 py-1 text-[10px] font-medium leading-tight text-[#09090b] shadow-md sm:max-w-[180px]"
                  data-testid={`speech-bubble-${seat.seatIndex}`}
                >
                  {speechText}
                </div>
              )}

              <button
                type="button"
                disabled={!isTargetable}
                onClick={() => {
                  if (!isTargetable || !onSelectTarget) return;
                  onSelectTarget(isSelectedTarget ? null : seat.id);
                }}
                data-testid={mode === 'lobby' ? `waiting-seat-${idx}` : `village-seat-card-${seat.seatIndex}`}
                className={cn(
                  'group flex flex-col items-center rounded-[2px] p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  isTargetable ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                <PixelVillagerSprite
                  seatIndex={seat.seatIndex}
                  alive={seat.alive}
                  sleeping={isSleeping}
                  speaking={Boolean(speechText)}
                  thinking={Boolean(aiThinking && seat.isAi && seat.alive)}
                  selected={isSelectedTarget || isTargetable}
                  isMe={isMe}
                  facingLeft={coord.facingLeft}
                  size={58}
                />

                {/* High-Contrast Pixel Nameplate */}
                <span
                  className={cn(
                    'mt-0.5 flex max-w-[138px] flex-col items-center gap-0.5 rounded-[2px] border px-2 py-1 text-center shadow-sm',
                    isSelectedTarget
                      ? 'border-[#1d6b48] bg-[#1d6b48] text-[#ffffff]'
                      : isMe
                        ? 'border-[#4fa173] bg-[#111e18] text-[#ffffff]'
                        : 'border-[#2d4a3a] bg-[#111e18]/95 text-[#eef5f0]',
                  )}
                >
                  <span className={cn('w-full truncate text-[11px] font-semibold', !seat.alive && 'line-through opacity-80')}>
                    {seat.displayName}
                    {!seat.alive && <span className="sr-only"> (Đã ngã)</span>}
                  </span>

                  <span className="flex flex-wrap items-center justify-center gap-1">
                    {isMe && (
                      <span className="rounded-[2px] bg-[#4fa173]/30 px-1 font-mono text-[9.5px] font-semibold text-[#bdf4c7]">
                        Bạn
                      </span>
                    )}
                    {mode === 'lobby' && isHostSeat && (
                      <span className="rounded-[2px] bg-amber-400/25 px-1 font-mono text-[9.5px] font-semibold text-amber-200">
                        Chủ phòng
                      </span>
                    )}
                    {seat.isAi && seat.aiPersona && (
                      <span
                        className="rounded-[2px] bg-white/12 px-1 font-mono text-[9.5px] text-[#dbe8df]"
                        data-testid={`seat-persona-${seat.seatIndex}`}
                      >
                        {PERSONA_LABEL[seat.aiPersona] ?? seat.aiPersona}
                      </span>
                    )}
                    {votesOnSeat > 0 && (
                      <span className="rounded-[2px] bg-[#dc2626] px-1 font-mono text-[9.5px] font-bold text-[#ffffff]">
                        {votesOnSeat} phiếu
                      </span>
                    )}
                    {seat.revealedRole && (
                      <span
                        className={cn(
                          'rounded-[2px] px-1 font-mono text-[9.5px] font-semibold',
                          seat.revealedRole === 'werewolf'
                            ? 'bg-[#dc2626] text-[#ffffff]'
                            : 'bg-[#287a52] text-[#ffffff]',
                        )}
                      >
                        {ROLE_LABEL[seat.revealedRole] ?? seat.revealedRole}
                      </span>
                    )}
                    {isWolfMate && !seat.revealedRole && (
                      <span className="rounded-[2px] bg-[#dc2626] px-1 font-mono text-[9.5px] font-bold text-[#ffffff]">
                        Sói
                      </span>
                    )}
                    {seerResult && (
                      <span
                        className={cn(
                          'rounded-[2px] px-1 font-mono text-[9.5px] font-semibold',
                          seerResult.isWerewolf ? 'bg-[#dc2626] text-[#ffffff]' : 'bg-[#287a52] text-[#ffffff]',
                        )}
                      >
                        Soi: {seerResult.isWerewolf ? 'SÓI!' : 'Dân'}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Layer 5: Diegetic Top-Left Room Code Pill + Bottom-Left Secret Role Tarot Card + Bottom RPG Action Dock */}
      {onCopyCode && (
        <div className="pointer-events-auto absolute top-2.5 left-2.5 z-30">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCopyCode}
            className="h-7 border-[#355543] bg-[#111e18]/92 px-2.5 font-mono text-[11px] font-semibold text-[#eef5f0] hover:bg-[#1a2f25]"
          >
            Mã: {view.room.code}
          </Button>
        </div>
      )}

      {mode === 'active' && myPrivate && (
        <div
          className="pointer-events-auto relative z-30 mx-2.5 mb-2.5 flex flex-wrap items-end justify-between gap-2.5"
        >
          {/* Diegetic Mini Secret Role Tarot Card (bottom-left) */}
          <div
            className="grid max-w-xs gap-1.5 rounded-[2px] border border-[#4fa173]/70 bg-[#111e18]/95 px-3 py-2 text-[#eef5f0] shadow-lg"
            data-testid="secret-role-card"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#a9c7b3]">
                Lá bài bí mật
              </span>
              <Badge variant={myPrivate.role === 'werewolf' ? 'destructive' : 'default'}>
                {ROLE_LABEL[myPrivate.role] ?? myPrivate.role}
              </Badge>
              {(myPrivate.teammates.length > 0 || myPrivate.seerInspections.length > 0 || myPrivate.role === 'witch') && (
                <button
                  type="button"
                  onClick={() => setRoleCardExpanded(prev => !prev)}
                  className="cursor-pointer rounded-[2px] border border-[#355543] px-1.5 py-0.5 font-mono text-[10px] text-[#9de0a8] hover:bg-[#1d3428]"
                >
                  {roleCardExpanded ? 'Thu gọn' : 'Chi tiết'}
                </button>
              )}
            </div>

            {myPrivate.teammates.length > 0 && (
              <p className="m-0 text-[11px] text-[#ffdce0]">
                Đồng đội Sói:{' '}
                <strong>
                  {myPrivate.teammates
                    .map(id => view.seats.find(s => s.id === id)?.displayName ?? id)
                    .join(', ')}
                </strong>
              </p>
            )}

            {(roleCardExpanded || myPrivate.seerInspections.length > 0) && myPrivate.seerInspections.length > 0 && (
              <ul className="m-0 grid gap-0.5 pl-4 text-[11px] text-[#eef5f0]">
                {myPrivate.seerInspections.map((item, idx) => (
                  <li key={idx}>
                    Đêm {item.day}: {item.targetName} —{' '}
                    <strong>{item.isWerewolf ? 'LÀ SÓI' : 'Dân làng'}</strong>
                  </li>
                ))}
              </ul>
            )}

            {myPrivate.role === 'witch' && (
              <p className="m-0 text-[11px] text-[#dbe8df]">
                Bình cứu: {myPrivate.witchHealAvailable ? 'Còn (1)' : 'Hết'} · Bình độc:{' '}
                {myPrivate.witchPoisonAvailable ? 'Còn (1)' : 'Hết'}
              </p>
            )}
          </div>

          {/* Floating RPG Action Dock when player can act */}
          {onSubmitAction && myPrivate.canActNow && (
            <div className="min-w-[260px] flex-1 max-w-xl rounded-[2px] bg-[#111e18]/95 text-[#eef5f0] shadow-xl">
              <NightActionPanel
                phase={view.room.phase}
                seats={view.seats}
                myPrivate={myPrivate}
                selectedTargetId={selectedTargetId}
                busy={busy}
                onSubmitAction={(actionType, targetSeatId, reason) => {
                  onSelectTarget?.(null);
                  onSubmitAction(actionType, targetSeatId, reason);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
