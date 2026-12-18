import { useState } from 'react';
import type { BoardAnnotations } from '@pyneath/contracts';
import { PixelCornerTicks } from '../../shared/components/botanical/PineGrassAccents';
import { PixelChessBoard } from '../../shared/components/chess/PixelChessBoard';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot, type MartenMascotPose } from '../../shared/components/marten/MartenMascot';
import { cn } from '../../shared/lib/cn';

interface ChessCoachingMoment {
  id: 'double_attack' | 'blunder_warning' | 'find_checkmate';
  tabLabel: string;
  badge: string;
  martenPose: MartenMascotPose;
  fen: string;
  playerMoveLabel: string;
  coachMessage: string;
  footerLabel: string;
  footerDetail: string;
  annotations: BoardAnnotations;
}

const MOMENTS: readonly ChessCoachingMoment[] = [
  {
    id: 'double_attack',
    tabLabel: 'Bỏ lỡ đòn đôi',
    badge: 'Chiến thuật · Đòn tấn công đôi',
    martenPose: 'guiding',
    fen: 'r2qkb1r/ppp2ppp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQkq - 0 7',
    playerMoveLabel: 'Bạn vừa đi nước phát triển thông thường thay vì nhìn trục tấn công.',
    coachMessage:
      'Khoan đã! Trước khi đổi quân, hãy quan sát xem Hậu và Tượng Trắng đang cùng nhắm vào ô yếu nào gần Vua Đen? Có một nước vừa đe dọa Vua vừa bắt thêm quân khác đấy.',
    footerLabel: 'Gợi mở hướng nhìn chiến thuật',
    footerDetail: 'Đánh dấu vùng trọng tâm trên bàn cờ — không đọc trước nước đi',
    annotations: {
      warningSquares: ['f7'],
      highlightZones: ['c4', 'f3'],
      attackArrows: [{ from: 'c4', to: 'f7', tone: 'focus' }],
      candidatePieceSquare: null,
      refutationMoveUci: null,
      refutationSan: null,
    },
  },
  {
    id: 'blunder_warning',
    tabLabel: 'Cảnh báo nước đi sai',
    badge: 'Cảnh báo · Treo quân',
    martenPose: 'guardrail',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    playerMoveLabel: 'Thử đi Ng5 hoặc để lộ quân không được bảo vệ ở trung tâm.',
    coachMessage:
      'Hãy chú ý: nếu đưa quân lên quá sớm khi chưa có quân yểm trợ, đối thủ có thể phản đòn ngay và giành lợi thế. Bạn thử kiểm tra lại ô e5 và các ô kiểm soát của Tốt Đen xem sao!',
    footerLabel: 'Phản đòn trực quan trên bàn cờ',
    footerDetail: 'Chiếu nhanh đòn đáp trả của đối thủ rồi trả lại thế cờ để bạn thử lại',
    annotations: {
      warningSquares: ['e4', 'f3'],
      highlightZones: ['e5', 'c6'],
      attackArrows: [{ from: 'c6', to: 'e5', tone: 'danger' }],
      candidatePieceSquare: null,
      refutationMoveUci: 'd7d5',
      refutationSan: 'd5',
    },
  },
  {
    id: 'find_checkmate',
    tabLabel: 'Tự tìm nước chiếu hết',
    badge: 'Chiếu hết · Hàng cuối',
    martenPose: 'happy',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    playerMoveLabel: 'Trắng đi trước — Vua Đen đang bị kẹt sau hàng Tốt.',
    coachMessage:
      'Hãy để ý ba con Tốt ở g7, h7, f7 đang vô tình chắn hết đường thoát của Vua Đen! Quân nào của bạn có thể kiểm soát toàn bộ hàng ngang số 8?',
    footerLabel: 'Gợi ý chọn quân chủ lực',
    footerDetail: 'Làm sáng quân cần tính toán để bạn tự chốt nước quyết định',
    annotations: {
      warningSquares: ['g8'],
      highlightZones: ['f7', 'g7', 'h7'],
      attackArrows: [],
      candidatePieceSquare: 'd1',
      refutationMoveUci: null,
      refutationSan: null,
    },
  },
];

export function ChessHeroPreview() {
  const [activeId, setActiveId] = useState<ChessCoachingMoment['id']>('double_attack');
  const [customNote, setCustomNote] = useState<string | null>(null);
  const moment = MOMENTS.find(m => m.id === activeId) ?? MOMENTS[0];

  return (
    <div
      data-testid="chess-hero-preview"
      className="ethereal-glass-pixel relative grid min-w-0 gap-3 rounded-[2px] p-3.5 sm:p-4"
    >
      <PixelCornerTicks />

      {/* Header + 3 Coaching Moment Tabs */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex shrink-0 flex-col items-center">
            <MartenMascot size="xs" pose={moment.martenPose} />
          </div>
          <div className="min-w-0">
            <p className="m-0 truncate text-xs font-semibold text-foreground">
              Huấn luyện viên Cờ Vua Trực tiếp
            </p>
            <p className="m-0 truncate text-[11px] font-medium text-primary">
              {moment.badge}
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-1 rounded-[2px] border border-border bg-muted/60 p-0.5"
          role="tablist"
          aria-label="Ba tình huống huấn luyện cờ vua"
        >
          {MOMENTS.map(item => {
            const active = item.id === moment.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`hero-moment-${item.id}`}
                onClick={() => {
                  setActiveId(item.id);
                  setCustomNote(null);
                }}
                className={cn(
                  'cursor-pointer rounded-[2px] px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                  active
                    ? 'border border-border/80 bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive 16-bit Pixel Chess Board + Coach Card */}
      <div className="relative z-10 grid items-center gap-3 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-[260px]">
          <PixelChessBoard
            fen={moment.fen}
            annotations={moment.annotations}
            compact={true}
            showFlipButton={false}
            autoPlayRefutation={false}
            ariaLabel={`Bàn cờ minh họa: ${moment.tabLabel}`}
            onMove={move => {
              setCustomNote(`Bạn vừa thử nước ${move.san}. Hãy vào tài khoản để luyện tiếp cùng huấn luyện viên!`);
            }}
          />
        </div>

        <div className="grid min-w-0 gap-2.5 text-xs">
          <div className="rounded-[2px] border border-border/80 bg-secondary/55 px-3 py-2 text-foreground">
            <span className="mb-0.5 block text-[10.5px] font-semibold text-muted-foreground">
              Tình huống trên bàn cờ
            </span>
            <p className="m-0 text-[12px] leading-relaxed font-medium text-foreground">
              {customNote ?? moment.playerMoveLabel}
            </p>
          </div>

          <div className="rounded-[2px] border border-border bg-card px-3 py-2.5 text-foreground shadow-2xs">
            <span className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary">
              <StaticIcon name="sparkle" size={11} />
              <span>Chồn Thông · Huấn luyện viên</span>
            </span>
            <p className="m-0 text-[12px] leading-relaxed text-foreground">
              {moment.coachMessage}
            </p>
          </div>
        </div>
      </div>

      {/* Footer note */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-border/80 bg-background/85 px-3 py-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
          <StaticIcon name="check" size={12} />
          <span>{moment.footerLabel}</span>
        </span>
        <span className="text-muted-foreground">{moment.footerDetail}</span>
      </div>
    </div>
  );
}
