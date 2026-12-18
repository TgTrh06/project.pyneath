import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type {
  BotElo,
  ChessLanguage,
  ChessSessionView,
  ChessStreamStage,
  HintLevel,
  PlayerColor,
  SessionMode,
  StudentPuzzleView,
} from '@pyneath/contracts';
import { PixelChessBoard, type RefutationPreviewRequest } from '../../shared/components/chess/PixelChessBoard';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot, type MartenMascotPose } from '../../shared/components/marten/MartenMascot';
import { Badge, Button, Dialog, ErrorMessage, Input, Label, Textarea } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const STAGE_LABELS_VI: Record<ChessStreamStage, string> = {
  tactical_analyst: 'Đang soi thế cờ…',
  bkt_update: 'Đang cập nhật tiến độ…',
  pedagogical_planner: 'Đang chuẩn bị gợi ý…',
  guardrail_verifier: 'Đang hoàn tất câu trả lời…',
};

const HINT_BUTTONS: Array<{ level: HintLevel; label: string }> = [
  { level: 1, label: 'Gợi ý nhẹ' },
  { level: 2, label: 'Thu hẹp vùng' },
  { level: 3, label: 'Chỉ quân chủ lực' },
  { level: 4, label: 'Hướng dẫn sát nút' },
];

/**
 * Defensive student-facing sanitizer ensuring raw debug tags or algorithm codes never render in student UI.
 */
export function sanitizeStudentMessage(text: string): string {
  return text
    .replace(/\[L[1-4]\]/gi, '')
    .replace(/\bCHESS-\d{2}\b/gi, '')
    .replace(/\b(BKT|ZPD|Guardrail|VIN-02)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function BoardTab({
  session,
  puzzles,
  sessions,
  language,
  streaming,
  streamingStages,
  streamingText,
  turnError,
  busyAction,
  autoReplayRefutation,
  refutationPreview,
  detourSuggestedSkillId,
  martenPose,
  onDismissTurnError,
  onPlayMove,
  onSendChat,
  onCancelStream,
  onSaveScratchpad,
  onStartPuzzle,
  onStartBotGame,
  onCreateCustomFen,
  onSelectSession,
  onStartDetour,
}: {
  session: ChessSessionView | null;
  puzzles: StudentPuzzleView[];
  sessions: ChessSessionView[];
  language: ChessLanguage;
  streaming: boolean;
  streamingStages: Partial<Record<ChessStreamStage, { status: 'running' | 'completed'; detail?: string }>>;
  streamingText: string;
  turnError: string;
  busyAction: boolean;
  autoReplayRefutation: boolean;
  refutationPreview: RefutationPreviewRequest | null;
  detourSuggestedSkillId: string | null;
  martenPose: MartenMascotPose;
  onDismissTurnError: () => void;
  onPlayMove: (move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n'; uci: string; san: string }) => void;
  onSendChat: (message: string, hintLevel?: HintLevel) => Promise<boolean>;
  onCancelStream: () => void;
  onSaveScratchpad: (text: string) => Promise<void>;
  onStartPuzzle: (puzzleId: string) => void;
  onStartBotGame: (botElo: BotElo, color: PlayerColor) => void;
  onCreateCustomFen: (fen: string) => Promise<void>;
  onSelectSession: (sessionId: string) => void;
  onStartDetour: (skillId: string) => void;
}) {
  const [chatInput, setChatInput] = useState('');
  const [scratchpad, setScratchpad] = useState(session?.scratchpadText ?? '');
  const [savingScratchpad, setSavingScratchpad] = useState(false);
  const [customFenOpen, setCustomFenOpen] = useState(false);
  const [customFenInput, setCustomFenInput] = useState('');
  const [customFenError, setCustomFenError] = useState('');
  const [botElo, setBotElo] = useState<BotElo>(session?.botElo ?? 1000);
  const [botColor, setBotColor] = useState<PlayerColor>(session?.playerColor ?? 'w');
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setScratchpad(session?.scratchpadText ?? '');
  }, [session?.id, session?.scratchpadText]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [session?.turns.length, streamingText]);

  const activeMode: SessionMode = session?.mode ?? 'puzzle';

  const latestMoveSquares = useMemo(() => {
    if (!session) return null;
    const lastWithMove = [...session.turns].reverse().find(t => t.moveUci && t.moveUci.length >= 4);
    if (!lastWithMove?.moveUci) return null;
    return {
      from: lastWithMove.moveUci.slice(0, 2),
      to: lastWithMove.moveUci.slice(2, 4),
    };
  }, [session]);

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = chatInput.trim();
    if (!msg || streaming || busyAction) return;
    setChatInput('');
    const ok = await onSendChat(msg);
    if (!ok) {
      setChatInput(msg);
    }
  };

  const handleCustomFenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customFenInput.trim();
    try {
      new Chess(trimmed);
    } catch {
      setCustomFenError('Mã FEN chưa hợp lệ. Hãy kiểm tra lại đầy đủ 6 trường của chuỗi FEN.');
      return;
    }
    setCustomFenError('');
    try {
      await onCreateCustomFen(trimmed);
      setCustomFenOpen(false);
      setCustomFenInput('');
    } catch (err) {
      setCustomFenError(err instanceof Error ? err.message : 'Không thể phân tích thế cờ FEN.');
    }
  };

  const runningStage = (Object.keys(streamingStages) as ChessStreamStage[]).find(
    k => streamingStages[k]?.status === 'running',
  );

  return (
    <div data-testid="learner-board-tab" className="grid min-w-0 gap-4">
      {/* Mode & Session Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[2px] border border-border bg-card px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chế độ luyện cờ">
          <button
            type="button"
            disabled={busyAction || streaming}
            onClick={() => {
              if (activeMode !== 'puzzle' && puzzles[0]) onStartPuzzle(puzzles[0].id);
            }}
            className={cn(
              'h-7 cursor-pointer rounded-[2px] border px-2.5 text-xs font-semibold transition-colors',
              activeMode === 'puzzle'
                ? 'border-primary bg-primary/14 text-primary'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            Thế cờ chiến thuật
          </button>

          <button
            type="button"
            disabled={busyAction || streaming}
            onClick={() => onStartBotGame(botElo, botColor)}
            className={cn(
              'h-7 cursor-pointer rounded-[2px] border px-2.5 text-xs font-semibold transition-colors',
              activeMode === 'practice_game'
                ? 'border-primary bg-primary/14 text-primary'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            Đấu với máy
          </button>

          <button
            type="button"
            disabled={busyAction || streaming}
            data-testid="open-custom-fen-btn"
            onClick={() => {
              setCustomFenError('');
              setCustomFenOpen(true);
            }}
            className={cn(
              'h-7 cursor-pointer rounded-[2px] border px-2.5 text-xs font-semibold transition-colors',
              activeMode === 'custom_fen'
                ? 'border-primary bg-primary/14 text-primary'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            Nhập FEN riêng
          </button>
        </div>

        {/* Context Selector: Puzzle picker or Bot Elo picker */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {activeMode === 'practice_game' ? (
            <>
              <select
                aria-label="Chọn sức cờ máy"
                value={botElo}
                onChange={e => {
                  const next = Number(e.target.value) as BotElo;
                  setBotElo(next);
                  onStartBotGame(next, botColor);
                }}
                className="h-7 rounded-[2px] border border-border bg-background px-2 text-xs"
              >
                <option value={600}>Máy 600 Elo</option>
                <option value={1000}>Máy 1000 Elo</option>
                <option value={1400}>Máy 1400 Elo</option>
              </select>
              <select
                aria-label="Chọn màu quân"
                value={botColor}
                onChange={e => {
                  const nextColor = e.target.value as PlayerColor;
                  setBotColor(nextColor);
                  onStartBotGame(botElo, nextColor);
                }}
                className="h-7 rounded-[2px] border border-border bg-background px-2 text-xs"
              >
                <option value="w">Cầm Trắng</option>
                <option value="b">Cầm Đen</option>
              </select>
            </>
          ) : (
            puzzles.length > 0 && (
              <select
                aria-label="Chọn thế cờ"
                value={session?.puzzle?.id ?? ''}
                onChange={e => {
                  if (e.target.value) onStartPuzzle(e.target.value);
                }}
                className="h-7 max-w-[240px] rounded-[2px] border border-border bg-background px-2 text-xs"
              >
                {puzzles.map(p => (
                  <option key={p.id} value={p.id}>
                    Chương {p.chapterNumber} · {language === 'en' ? p.titleEn : p.titleVi}
                  </option>
                ))}
              </select>
            )
          )}

          {sessions.length > 1 && (
            <select
              aria-label="Chuyển nhanh ván cờ gần đây"
              value={session?.id ?? ''}
              onChange={e => {
                if (e.target.value) onSelectSession(e.target.value);
              }}
              className="h-7 max-w-[180px] rounded-[2px] border border-border bg-background px-2 text-xs text-muted-foreground"
            >
              {sessions.slice(0, 10).map(s => (
                <option key={s.id} value={s.id}>
                  {s.mode === 'practice_game'
                    ? `Đấu máy ${s.botElo ?? 1000}`
                    : s.puzzle?.titleVi ?? 'Thế cờ'}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      {!session ? (
        <div className="grid justify-items-center gap-3 rounded-[2px] border border-border bg-card p-10 text-center">
          <p className="m-0 text-sm font-medium text-foreground">Chưa có ván cờ nào được mở.</p>
          {puzzles[0] && (
            <Button type="button" size="sm" onClick={() => onStartPuzzle(puzzles[0].id)}>
              Mở thế cờ đầu tiên
            </Button>
          )}
        </div>
      ) : (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
          {/* Left Column: 1:1 Pixel Chessboard + Move History + Scratchpad */}
          <div className="grid min-w-0 gap-3">
            <div className="rounded-[2px] border border-border bg-card p-3">
              <PixelChessBoard
                fen={session.currentFen}
                orientation={session.playerColor}
                interactive={!busyAction && !streaming && session.status !== 'solved'}
                annotations={session.latestAnnotations}
                lastMove={latestMoveSquares}
                refutationPreview={refutationPreview}
                autoPlayRefutation={autoReplayRefutation}
                onMove={onPlayMove}
              />
            </div>

            {/* Move History */}
            <div className="rounded-[2px] border border-border bg-card p-3 text-xs">
              <div className="flex items-center justify-between gap-2 pb-1.5">
                <strong className="text-foreground">Biên bản nước đi</strong>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {session.pgnMoves.length} nước
                </span>
              </div>
              {session.pgnMoves.length === 0 ? (
                <p className="m-0 text-[11px] text-muted-foreground">
                  Chạm vào quân cờ trên bàn để đi nước đầu tiên.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-foreground">
                  {session.pgnMoves.map((san, idx) => (
                    <span
                      key={`${san}-${idx}`}
                      className="rounded-[2px] border border-border/75 bg-background px-1.5 py-0.5"
                    >
                      {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                      {san}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Scratchpad */}
            <div className="grid gap-2 rounded-[2px] border border-border bg-card p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="chess-scratchpad" className="text-xs font-semibold">
                  Nháp tính biến riêng của bạn
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingScratchpad}
                  data-testid="save-scratchpad-btn"
                  onClick={() => {
                    setSavingScratchpad(true);
                    void onSaveScratchpad(scratchpad).finally(() => setSavingScratchpad(false));
                  }}
                  className="h-6 rounded-[2px] px-2 text-[11px]"
                >
                  {savingScratchpad ? 'Đang lưu…' : 'Lưu nháp'}
                </Button>
              </div>
              <Textarea
                id="chess-scratchpad"
                rows={2}
                value={scratchpad}
                onChange={e => setScratchpad(e.target.value)}
                placeholder="Ghi nhanh biến bạn đang tính (VD: Nếu 1.Ng5 Nh6 thì 2.Qh5…)…"
                className="rounded-[2px] text-xs"
              />
            </div>
          </div>

          {/* Right Column: Prompt + Natural Coaching Dialogue + Hints */}
          <div className="grid min-w-0 gap-3 rounded-[2px] border border-border bg-card p-3.5 sm:p-4">
            {/* Session Header */}
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/80 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MartenMascot size="xs" pose={martenPose} className="shrink-0" />
                <div className="min-w-0">
                  <h2 className="m-0 truncate text-sm font-semibold text-foreground sm:text-base">
                    {session.mode === 'practice_game'
                      ? `Ván đấu tập · Máy ${session.botElo ?? 1000} Elo`
                      : language === 'en'
                        ? session.puzzle?.titleEn ?? 'Chess Practice'
                        : session.puzzle?.titleVi ?? 'Luyện thế cờ'}
                  </h2>
                  <p className="m-0 text-[11px] text-muted-foreground">
                    {session.mode === 'practice_game'
                      ? `Bạn cầm quân ${session.playerColor === 'w' ? 'Trắng' : 'Đen'}`
                      : language === 'en'
                        ? session.puzzle?.skillTitleEn
                        : session.puzzle?.skillTitleVi}
                  </p>
                </div>
              </div>

              <Badge variant={session.status === 'solved' ? 'default' : 'secondary'}>
                {session.status === 'solved'
                  ? 'Đã hoàn thành!'
                  : session.playerColor === 'w'
                    ? 'Bên Trắng đi'
                    : 'Bên Đen đi'}
              </Badge>
            </div>

            {/* Puzzle Prompt */}
            {session.puzzle && (
              <div className="rounded-[2px] border border-border/80 bg-secondary/45 px-3 py-2.5 text-xs">
                <span className="mb-0.5 block font-semibold text-foreground">Mục tiêu thế cờ</span>
                <p className="m-0 leading-relaxed text-muted-foreground">
                  {language === 'en' ? session.puzzle.promptEn : session.puzzle.promptVi}
                </p>
              </div>
            )}

            {/* Natural Coaching Chat History */}
            <div
              tabIndex={0}
              role="log"
              aria-label="Trao đổi với huấn luyện viên cờ vua"
              className="grid max-h-[340px] min-h-[200px] content-start gap-2.5 overflow-y-auto rounded-[2px] border border-border/80 bg-background/60 p-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
            >
              {session.turns.length === 0 ? (
                <div className="rounded-[2px] border border-border/70 bg-card px-3 py-2.5 text-muted-foreground">
                  Hãy thử đi một nước trên bàn cờ hoặc hỏi huấn luyện viên nếu bạn đang phân vân phương án tấn công!
                </div>
              ) : (
                session.turns.map(turn => {
                  const isStudent = turn.role === 'student';
                  const cleanContent = isStudent ? turn.content : sanitizeStudentMessage(turn.content);
                  const cleanMisconception = turn.misconceptionTitle
                    ? sanitizeStudentMessage(turn.misconceptionTitle)
                    : null;

                  return (
                    <div
                      key={turn.id}
                      data-testid={isStudent ? 'student-turn-bubble' : 'coach-turn-bubble'}
                      className={cn(
                        'grid gap-1 rounded-[2px] border px-3 py-2',
                        isStudent
                          ? 'ml-auto max-w-[88%] border-primary/35 bg-primary/10 text-foreground'
                          : 'mr-auto max-w-[92%] border-border bg-card text-foreground shadow-2xs',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                        <span className="font-semibold text-primary">
                          {isStudent ? 'Bạn' : 'Chồn Thông · Huấn luyện viên'}
                        </span>
                        {turn.moveSan && (
                          <span className="rounded-[2px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                            {turn.moveSan}
                          </span>
                        )}
                        {!isStudent && cleanMisconception && (
                          <span className="rounded-[2px] border border-chestnut/35 bg-chestnut/10 px-1.5 py-0.5 text-[10px] font-medium text-chestnut">
                            {cleanMisconception}
                          </span>
                        )}
                      </div>
                      <p className="m-0 text-xs leading-relaxed text-foreground">{cleanContent}</p>
                    </div>
                  );
                })
              )}

              {streaming && (
                <div className="mr-auto grid max-w-[92%] gap-1 rounded-[2px] border border-primary/35 bg-card px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-primary">
                    <StaticIcon name="sparkle" size={11} />
                    <span>{runningStage ? STAGE_LABELS_VI[runningStage] : 'Huấn luyện viên đang suy nghĩ…'}</span>
                  </span>
                  {streamingText && (
                    <p className="m-0 text-xs leading-relaxed text-foreground">
                      {sanitizeStudentMessage(streamingText)}
                    </p>
                  )}
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {detourSuggestedSkillId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-chestnut/40 bg-chestnut/10 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">
                  Bạn có muốn ôn nhanh kỹ năng nền tảng trước khi giải tiếp thế cờ này?
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onStartDetour(detourSuggestedSkillId)}
                  className="h-7 rounded-[2px] text-[11px] font-semibold"
                >
                  Ôn nhanh kỹ năng nền →
                </Button>
              </div>
            )}

            {turnError && (
              <ErrorMessage message={turnError} retry={onDismissTurnError} />
            )}

            {/* Progressive Hint Buttons */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Xin gợi ý từng mức">
              {HINT_BUTTONS.map(btn => (
                <Button
                  key={btn.level}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={streaming || busyAction || session.status === 'solved'}
                  data-testid={`hint-btn-${btn.level}`}
                  onClick={() =>
                    void onSendChat(
                      btn.level === 1
                        ? 'Cho mình một gợi ý nhẹ về hướng nhìn trên bàn cờ.'
                        : btn.level === 2
                          ? 'Hãy khoanh vùng khu vực cần chú ý giúp mình.'
                          : btn.level === 3
                            ? 'Quân cờ nào của mình đang giữ vai trò chính ở thế cờ này?'
                            : 'Hướng dẫn mình từng bước sát hơn nhưng đừng nói đáp án.',
                      btn.level,
                    )
                  }
                  className="h-7 rounded-[2px] px-2.5 text-[11px]"
                >
                  {btn.label}
                </Button>
              ))}
            </div>

            {/* Chat Form */}
            <form onSubmit={handleChatSubmit} className="flex flex-wrap gap-2">
              <Input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                disabled={streaming || busyAction}
                placeholder="Hỏi huấn luyện viên về thế cờ hoặc nước đi bạn đang cân nhắc…"
                aria-label="Hỏi huấn luyện viên"
                data-testid="chess-chat-input"
                className="h-9 flex-1 rounded-[2px] text-xs"
              />
              {streaming ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onCancelStream}
                  className="h-9 rounded-[2px] px-3 text-xs"
                >
                  Dừng
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="sm"
                  disabled={!chatInput.trim() || busyAction}
                  data-testid="chess-chat-submit"
                  className="h-9 rounded-[2px] px-4 text-xs font-semibold"
                >
                  Gửi câu hỏi
                </Button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Custom FEN Dialog */}
      {customFenOpen && (
        <Dialog
          title="Phân tích thế cờ tự nhập (FEN)"
          description="Dán mã FEN hợp lệ bất kỳ để luyện tập và trao đổi với huấn luyện viên."
          onClose={() => setCustomFenOpen(false)}
        >
          <form onSubmit={handleCustomFenSubmit} className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="custom-fen-input">Chuỗi FEN</Label>
              <Input
                id="custom-fen-input"
                value={customFenInput}
                onChange={e => setCustomFenInput(e.target.value)}
                placeholder="VD: 6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"
                className="font-mono text-xs"
                required
              />
            </div>
            {customFenError && <ErrorMessage message={customFenError} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCustomFenOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={busyAction || !customFenInput.trim()}>
                {busyAction ? 'Đang mở…' : 'Phân tích thế cờ'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
