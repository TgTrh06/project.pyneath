import type { BotElo, LearnerDashboard, PlayerColor } from '@pyneath/contracts';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Badge, Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const BOT_LEVELS: Array<{ elo: BotElo; title: string; desc: string }> = [
  { elo: 600, title: 'Khởi đầu · 600 Elo', desc: 'Phù hợp luyện nhìn quân không bị bảo vệ và chiếu hết cơ bản.' },
  { elo: 1000, title: 'Trung cấp · 1000 Elo', desc: 'Tập phản xạ với đòn chĩa, đòn giằng và kiểm soát trung tâm.' },
  { elo: 1400, title: 'Thử thách · 1400 Elo', desc: 'Tính biến sâu hơn, đòi hỏi an toàn Vua và giữ chắc cấu trúc tốt.' },
];

export function TodayTab({
  dashboard,
  busyAction,
  onStartRecommendedPuzzle,
  onStartBotGame,
  onOpenSession,
  onOpenPath,
}: {
  dashboard: LearnerDashboard;
  busyAction: boolean;
  onStartRecommendedPuzzle: (puzzleId: string) => void;
  onStartBotGame: (botElo: BotElo, color: PlayerColor) => void;
  onOpenSession: (sessionId: string) => void;
  onOpenPath: () => void;
}) {
  const { profile, todayCompleted, todayTarget, dueReviewCount, weakestSkill, recommendedPuzzle, recentSessions } =
    dashboard;
  const pct = Math.min(100, Math.round((todayCompleted / Math.max(1, todayTarget)) * 100));

  return (
    <div data-testid="learner-today-tab" className="grid min-w-0 gap-4">
      {/* Top Hero Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[2px] border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Chuỗi ngày luyện tập</span>
            <StaticIcon name="flame" size={14} className="text-chestnut" />
          </div>
          <p className="m-0 mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {profile.streak} ngày
          </p>
        </div>

        <div className="rounded-[2px] border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Mục tiêu hôm nay</span>
            <StaticIcon name="focus" size={14} className="text-primary" />
          </div>
          <p className="m-0 mt-1 font-mono text-2xl font-bold text-primary tabular-nums">
            {todayCompleted} / {todayTarget}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[1px] bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="rounded-[2px] border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Ước lượng sức cờ</span>
            <StaticIcon name="sparkle" size={14} className="text-primary" />
          </div>
          <p className="m-0 mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {profile.estimatedElo} Elo
          </p>
        </div>

        <div className="rounded-[2px] border border-border bg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Kỹ năng cần ôn tập</span>
            <StaticIcon name="dag" size={14} className="text-chestnut" />
          </div>
          <p className="m-0 mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
            {dueReviewCount} chủ đề
          </p>
        </div>
      </div>

      {/* Main 2-Column Action Area */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Recommended Next Puzzle & Weakest Skill */}
        <div className="grid content-start gap-3 rounded-[2px] border border-border bg-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <MartenMascot size="sm" pose="guiding" className="shrink-0" />
              <div className="grid gap-0.5">
                <span className="text-xs font-semibold text-primary">Đề xuất luyện tập hôm nay</span>
                <h2 className="m-0 text-base font-semibold text-foreground">
                  {recommendedPuzzle ? recommendedPuzzle.titleVi : 'Thế cờ chiến thuật tiếp theo'}
                </h2>
              </div>
            </div>
            {recommendedPuzzle && (
              <Badge variant="secondary" className="shrink-0">
                Chương {recommendedPuzzle.chapterNumber}
              </Badge>
            )}
          </div>

          {weakestSkill && (
            <div className="rounded-[2px] border border-border/80 bg-secondary/45 px-3 py-2.5 text-xs">
              <span className="block font-semibold text-foreground">
                Điểm nên củng cố: {weakestSkill.titleVi}
              </span>
              <span className="mt-0.5 block text-muted-foreground">{weakestSkill.descriptionVi}</span>
            </div>
          )}

          {recommendedPuzzle && (
            <p className="m-0 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {recommendedPuzzle.promptVi}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {recommendedPuzzle && (
              <Button
                type="button"
                size="sm"
                disabled={busyAction}
                data-testid="today-start-puzzle-btn"
                onClick={() => onStartRecommendedPuzzle(recommendedPuzzle.id)}
                className="h-9 gap-1.5 rounded-[2px] px-4 text-xs font-semibold"
              >
                <StaticIcon name="play" size={13} />
                <span>Giải thế cờ này trên Bàn cờ</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenPath}
              className="h-9 rounded-[2px] text-xs"
            >
              Xem lộ trình 4 chương
            </Button>
          </div>
        </div>

        {/* Play vs Bot Quick-Start */}
        <div className="grid content-start gap-3 rounded-[2px] border border-border bg-card p-4 sm:p-5">
          <div>
            <h2 className="m-0 text-base font-semibold text-foreground">Đấu tập cùng Máy</h2>
            <p className="m-0 mt-0.5 text-xs text-muted-foreground">
              Chơi ván thực chiến và nhận phản hồi chiến thuật ngay khi bạn đi nước sai lầm.
            </p>
          </div>

          <div className="grid gap-2">
            {BOT_LEVELS.map(bot => (
              <div
                key={bot.elo}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-border/85 bg-background/85 p-3"
              >
                <div className="min-w-0 flex-1">
                  <strong className="block text-xs font-semibold text-foreground">{bot.title}</strong>
                  <span className="block text-[11px] leading-snug text-muted-foreground">{bot.desc}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyAction}
                    data-testid={`play-bot-${bot.elo}-w`}
                    onClick={() => onStartBotGame(bot.elo, 'w')}
                    className="h-7 rounded-[2px] px-2.5 text-[11px] font-semibold"
                  >
                    Cầm Trắng
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyAction}
                    data-testid={`play-bot-${bot.elo}-b`}
                    onClick={() => onStartBotGame(bot.elo, 'b')}
                    className="h-7 rounded-[2px] px-2.5 text-[11px] font-semibold"
                  >
                    Cầm Đen
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Sessions */}
      {recentSessions.length > 0 && (
        <div className="grid gap-2.5 rounded-[2px] border border-border bg-card p-4">
          <h3 className="m-0 text-sm font-semibold text-foreground">Các ván cờ gần đây</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {recentSessions.slice(0, 6).map(sess => (
              <button
                key={sess.id}
                type="button"
                onClick={() => onOpenSession(sess.id)}
                className={cn(
                  'grid cursor-pointer gap-1 rounded-[2px] border border-border/85 bg-background/85 p-3 text-left transition-colors hover:border-primary/55 hover:bg-muted/30',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {sess.mode === 'practice_game'
                      ? `Đấu máy ${sess.botElo ?? 1000} Elo`
                      : sess.puzzle?.titleVi ?? 'Thế cờ tự chọn'}
                  </span>
                  <Badge variant={sess.status === 'solved' ? 'default' : 'secondary'} className="text-[10px]">
                    {sess.status === 'solved' ? 'Hoàn thành' : 'Đang luyện'}
                  </Badge>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {sess.turnCount} lượt trao đổi · {sess.pgnMoves.length} nước đi
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
