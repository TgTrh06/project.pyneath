import type { WerewolfPhase, WerewolfSeatPublic, WerewolfVoteEdge } from '@pyneath/contracts';
import { getSeatCoord } from './roundTableLayout';

export type SkillVfxKind =
  | 'wolf_claw'
  | 'guard_shield'
  | 'seer_beam'
  | 'witch_heal'
  | 'witch_poison'
  | 'hunter_shot';

export interface ActiveSkillVfx {
  key: string;
  kind: SkillVfxKind;
  fromSeatId?: string;
  targetSeatId: string;
}

const PHASE_RIBBON_TEXT: Partial<Record<WerewolfPhase, { title: string; subtitle: string }>> = {
  night: {
    title: 'MÀN ĐÊM BUÔNG XUỐNG',
    subtitle: 'Cả làng say giấc · Các vai trò đêm bí mật hành động',
  },
  day_discussion: {
    title: 'BÌNH MINH LÊN TRÊN RỪNG THÔNG',
    subtitle: 'Mở phiên tranh luận công khai & truy tìm dấu vết #msg',
  },
  day_vote: {
    title: 'PHIÊN BỎ PHIẾU TREO CỔ',
    subtitle: 'Bấm trực tiếp vào dân làng nghi vấn để gửi lá phiếu',
  },
  hunter_shot: {
    title: 'PHÁT SÚNG CUỐI CỦA THỢ SĂN',
    subtitle: 'Chọn một mục tiêu kéo theo trước khi rời rừng thông',
  },
};

export function TableVfxOverlay({
  phase,
  dayNumber,
  seats,
  votes,
  maxPlayers,
  recentVfx,
  phaseBannerKey,
}: {
  phase: WerewolfPhase;
  dayNumber: number;
  seats: WerewolfSeatPublic[];
  votes: WerewolfVoteEdge[];
  maxPlayers: number;
  recentVfx: ActiveSkillVfx | null;
  phaseBannerKey: string | null;
}) {
  const totalSeats = Math.max(5, seats.length || maxPlayers);
  const coordById = new Map(
    seats.map(s => [s.id, getSeatCoord(s.seatIndex, totalSeats)]),
  );

  // Show directed vote beams for current day during Day Vote or recent round
  const dayVotes =
    phase === 'day_vote'
      ? votes.filter(v => v.dayNumber === dayNumber && v.targetSeatId)
      : [];

  const targetCoord = recentVfx ? coordById.get(recentVfx.targetSeatId) : undefined;
  const fromCoord = recentVfx?.fromSeatId ? coordById.get(recentVfx.fromSeatId) : undefined;
  const ribbon = phaseBannerKey ? PHASE_RIBBON_TEXT[phase] : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
      <svg
        viewBox="0 0 1000 620"
        preserveAspectRatio="none"
        className="h-full w-full"
        data-testid="table-vfx-svg"
      >
        <defs>
          <marker id="vfx-vote-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <polygon points="0 0, 7 3, 0 6" fill="#dc2626" />
          </marker>
          <marker id="vfx-seer-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <polygon points="0 0, 7 3, 0 6" fill="#eab308" />
          </marker>
        </defs>

        {/* Live Vote Beams during day_vote */}
        {dayVotes.map(edge => {
          const from = coordById.get(edge.voterSeatId);
          const to = edge.targetSeatId ? coordById.get(edge.targetSeatId) : undefined;
          if (!from || !to) return null;
          const midX = (from.svgX + to.svgX) / 2;
          const midY = (from.svgY + to.svgY) / 2 - 38;
          return (
            <path
              key={edge.id}
              d={`M ${from.svgX} ${from.svgY} Q ${midX} ${midY} ${to.svgX} ${to.svgY}`}
              fill="none"
              stroke="#dc2626"
              strokeWidth="3"
              strokeDasharray="6 5"
              strokeOpacity="0.82"
              markerEnd="url(#vfx-vote-arrow)"
              data-testid={`vfx-vote-beam-${edge.voterSeatId}`}
            />
          );
        })}

        {/* ACL-Gated Skill VFX */}
        {recentVfx && targetCoord && (
          <g key={recentVfx.key} data-testid={`skill-vfx-${recentVfx.kind}`}>
            {recentVfx.kind === 'wolf_claw' && (
              <g transform={`translate(${targetCoord.svgX - 28} ${targetCoord.svgY - 28})`}>
                <path
                  d="M6 10 L48 48 M18 6 L54 40 M4 22 L40 54"
                  stroke="#ef4444"
                  strokeWidth="6"
                  strokeLinecap="square"
                  className="pixel-vfx-claw"
                />
              </g>
            )}

            {recentVfx.kind === 'guard_shield' && (
              <g transform={`translate(${targetCoord.svgX} ${targetCoord.svgY})`} className="pixel-vfx-shield">
                <circle cx="0" cy="0" r="46" fill="rgba(79, 161, 115, 0.2)" stroke="#4fa173" strokeWidth="5" strokeDasharray="10 6" />
              </g>
            )}

            {recentVfx.kind === 'seer_beam' && fromCoord && (
              <line
                x1={fromCoord.svgX}
                y1={fromCoord.svgY}
                x2={targetCoord.svgX}
                y2={targetCoord.svgY}
                stroke="#facc15"
                strokeWidth="4"
                strokeDasharray="10 6"
                markerEnd="url(#vfx-seer-arrow)"
                className="pixel-vfx-beam"
              />
            )}

            {(recentVfx.kind === 'witch_heal' || recentVfx.kind === 'witch_poison') && fromCoord && (
              <path
                d={`M ${fromCoord.svgX} ${fromCoord.svgY} Q ${(fromCoord.svgX + targetCoord.svgX) / 2} ${Math.min(fromCoord.svgY, targetCoord.svgY) - 90} ${targetCoord.svgX} ${targetCoord.svgY}`}
                fill="none"
                stroke={recentVfx.kind === 'witch_heal' ? '#22c55e' : '#a855f7'}
                strokeWidth="4.5"
                strokeDasharray="8 5"
                className="pixel-vfx-beam"
              />
            )}

            {recentVfx.kind === 'hunter_shot' && fromCoord && (
              <line
                x1={fromCoord.svgX}
                y1={fromCoord.svgY}
                x2={targetCoord.svgX}
                y2={targetCoord.svgY}
                stroke="#f97316"
                strokeWidth="5"
                className="pixel-vfx-beam"
              />
            )}
          </g>
        )}
      </svg>

      {/* Phase Transition Pixel Ribbon */}
      {ribbon && (
        <div
          key={phaseBannerKey}
          className="pixel-vfx-ribbon absolute top-4 left-1/2 z-30 w-[min(92%,460px)] -translate-x-1/2 rounded-[2px] border border-primary bg-[#111e18]/95 px-4 py-2 text-center text-[#eef5f0] shadow-xl"
          data-testid="phase-transition-ribbon"
        >
          <p className="m-0 font-mono text-xs font-bold tracking-wider uppercase text-[#9de0a8]">
            {ribbon.title} · N{dayNumber}
          </p>
          <p className="m-0 mt-0.5 text-[11px] text-[#dbe8df]">{ribbon.subtitle}</p>
        </div>
      )}
    </div>
  );
}

